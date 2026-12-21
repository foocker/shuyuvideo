"""Build platform-specific copy and still images without transcoding the movie."""
import json
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps

import production as cover
from workspace import font_path, font_record

SIZES = {'bilibili': {'cover': (1920, 1080)},
         'tencent': {'landscape': (1440, 1080), 'portrait': (1080, 1440)},
         'xiaohongshu': {'cover': (1080, 1440)}}
FIELDS = {'bilibili': {'tid'}, 'tencent': {'short_title', 'collection'}, 'xiaohongshu': set()}
COMMON = {'title', 'description', 'tags', 'time', 'covers'}


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def overrides(source):
    path = source / 'publish/distribution.json'
    data = read(path) if path.is_file() else {}
    if not isinstance(data, dict) or set(data) - {'ai', *SIZES}:
        raise ValueError(f'未知分发配置，请检查 {path}')
    if type(data.get('ai', True)) is not bool:
        raise ValueError('ai 必须为布尔值')
    for name in SIZES:
        spec = data.get(name, {})
        if not isinstance(spec, dict) or set(spec) - COMMON - FIELDS[name]:
            raise ValueError(f'{name} 存在不支持的设置，请检查 {path}')
    return data


def length(text):
    """Count UTF-16 units as the platform forms do."""
    return len(text.encode('utf-16-le')) // 2


def clip(text, limit):
    """Respect UTF-16 counters and keep sentence boundaries when possible."""
    if length(text) <= limit:
        return text
    prefix = text.encode('utf-16-le')[:2 * (limit - 1)].decode('utf-16-le', errors='ignore')
    sentence = max(prefix.rfind(c) for c in '。！？')
    if sentence > len(prefix) // 2:
        return prefix[:sentence + 1]
    return prefix.rstrip(' ，、。；：') + '…'


def short_title(text):
    cleaned = ''.join(c for c in text if c.isalnum() or c in '《》“”:+?%°')
    return (cleaned if len(cleaned) >= 7 else '数语带你看' + cleaned + '的故事')[:15]


def sources(source):
    """Use the film's cover and opening narration for missing copy."""
    spec = read(source / 'cover.json')
    title = spec['title'].strip()
    text = ''
    narration = source / 'narration.json'
    if narration.is_file():
        lines = read(narration).get('lines', [])
        text = ''.join(row.get('text', '').strip() for row in lines[:3] if isinstance(row, dict))
    if not text:
        text = f'数语数学动画《{title}》'
    hook = ''.join(t['text'].replace('\n', '') for t in spec.get('texts', []))
    return title, text.strip(), hook


def edition(name, settings, copy, ai):
    title, description, hook = copy
    intro = description.split('\n\n')[0]
    if name == 'tencent':
        description = clip(intro, 240)
    elif name == 'xiaohongshu':
        description = clip(description.split('\n\n00:')[0], 680)
        if 7 <= length(hook) <= 19 and hook != title and not hook.endswith('…'):
            title = hook + ('？' if title.endswith('？') and hook[-1] not in '。！？?!' else '')
        elif length(title) > 20:
            parts = re.split('[｜|：]', title)
            title = next((part for part in parts if 6 <= length(part) <= 20), clip(title, 20))
    title = settings.get('title', title)
    description = settings.get('description', description)
    if not isinstance(title, str) or not title.strip() or '\n' in title or '\r' in title:
        raise ValueError(f'{name} 标题无效')
    if not isinstance(description, str) or not description.strip():
        raise ValueError(f'{name} 文案不能为空')
    # The Bili CLI has no structured creation-declaration selector.
    if ai and name == 'bilibili' and '本视频含 AI 生成内容。' not in description:
        description = description.rstrip() + '\n\n本视频含 AI 生成内容。'
    limits = {'bilibili': (80, 2000), 'tencent': (80, 800), 'xiaohongshu': (20, 900)}
    if length(title) > limits[name][0] or length(description) > limits[name][1]:
        raise ValueError(f'{name} 标题或文案过长')
    chosen = settings['tags']
    if not settings.get('custom_tags'):
        keywords = [w for w in ('几何', '对称', '群论', '代数', '拓扑', '方程', '概率', '微积分', '数学史')
                    if w in title + intro]
        chosen = list(dict.fromkeys([*chosen, *keywords]))[:{'bilibili': 10, 'tencent': 4, 'xiaohongshu': 7}[name]]
    if (not isinstance(chosen, list) or not 1 <= len(chosen) <= 10
            or any(not isinstance(t, str) or not t.strip() or t != t.strip()
                   or re.search(r'[,，#\r\n]', t) for t in chosen)
            or len(set(t.casefold() for t in chosen)) != len(chosen)):
        raise ValueError(f'{name} 需要 1 到 10 个独立且不重复的标签')
    result = dict(title=title, description=description, tags=chosen, ai=ai)
    if name == 'bilibili':
        if type(settings.get('tid')) is not int or settings['tid'] <= 0:
            raise ValueError('B 站需要有效分区 ID')
        result['tid'] = settings['tid']
    if name == 'tencent':
        short = settings.get('short_title', short_title(title))
        if not isinstance(short, str) or len(short) < 7 or short_title(short) != short:
            raise ValueError('视频号短标题须为 7 到 15 字，避免平台过滤标点')
        result['short_title'] = short
        collection = settings.get('collection')
        if collection is not None and (not isinstance(collection, str) or not collection.strip()):
            raise ValueError('视频号合集须为已有合集名称')
        result['collection'] = collection
    return result


def resize_whole(image, size):
    """Keep all pixels of a finished composition, including its outer text."""
    scaled = ImageOps.contain(image, size, Image.Resampling.LANCZOS)
    if scaled.size == size:
        return scaled
    canvas = Image.new('RGB', size)
    x, y = (size[0] - scaled.width) // 2, (size[1] - scaled.height) // 2
    canvas.paste(scaled, (x, y))
    width, height = scaled.size
    # Reflect short margins of a landscape cover. For large gaps, extend its border colour.
    if (width == size[0] and y and y <= height // 5
            and all(sum(hi-lo for lo, hi in scaled.crop((0, row, width, row+1)).getextrema()) > 90
                    for row in (0, height-1))):
        reflected = ImageOps.flip(scaled)
        canvas.paste(reflected, (0, y-height))
        canvas.paste(reflected, (0, y+height))
        return canvas
    for pad, box, dest in [
        (y, (0, 0, width, 1), (0, 0)),
        (size[1]-height-y, (0, height-1, width, height), (0, height+y)),
        (x, (0, 0, 1, height), (0, 0)),
        (size[0]-width-x, (width-1, 0, width, height), (width+x, 0))
    ]:
        if pad:
            strip = scaled.crop(box)
            canvas.paste(strip.resize((width, pad) if strip.height == 1 else (pad, height)), dest)
    return canvas


def portrait(source, spec, original, size, top_text):
    # With separate artwork, move the subject and typeset the original hook again.
    layers = spec.get('texts', [])
    if not layers or not spec.get('image') or len(layers) > 4:
        return resize_whole(original, size)
    width, height = size
    with Image.open(cover.local_file(source, spec['image'])) as file:
        raw = ImageOps.exif_transpose(file).convert('RGBA')
    art = Image.new('RGB', raw.size, spec.get('background', '#F4F2EC'))
    art.paste(raw, mask=raw.getchannel('A'))
    center = sum(t['box'][0] + t['box'][2] / 2 for t in layers) / len(layers) / original.width
    # The original hook generally occupies one side of a landscape illustration.
    anchor = 1 if center < .4 else 0 if center > .6 else .5
    picture = ImageOps.fit(art, (width, 920), method=Image.Resampling.LANCZOS, centering=(anchor, .5))
    edge = 0 if top_text else picture.height - 1
    bg = picture.crop((0, edge, width, edge + 1)).resize((1, 1)).getpixel((0, 0))
    if center < .4 or center > .6:
        bg = art.getpixel((0 if center < .4 else art.width-1, art.height//2))
    canvas = Image.new('RGB', size, bg)
    gradient = Image.linear_gradient('L').resize((width, 128))
    mask = Image.new('L', picture.size, 255)
    mask.paste(gradient if top_text else ImageOps.flip(gradient), (0, 0 if top_text else 792))
    canvas.paste(picture, (0, 520 if top_text else 0), mask)
    draw = ImageDraw.Draw(canvas)
    lines = []
    for item in layers:
        alias = item.get('font', 'sans-bold')
        font = ImageFont.truetype(str(font_path(alias)), 145, index=font_record(alias).get('faceIndex', 0))
        bounds = draw.multiline_textbbox((0, 0), item['text'], font=font, align='center')
        lines.append((item, font, bounds))
    scale = min(1.25, 934 / max(max(b[2]-b[0], 1) for _, _, b in lines),
                (470-24*(len(lines)-1)) / max(1, sum(b[3]-b[1] for _, _, b in lines)))
    block = sum(b[3]-b[1] for _, _, b in lines) * scale + 24*(len(lines)-1)
    y = int((548 - block)/2) + (0 if top_text else height-548)
    for item, font, _ in lines:
        font = font.font_variant(size=max(1, int(145*scale)))
        x0, y0, x1, y1 = draw.multiline_textbbox((0, 0), item['text'], font=font, align='center')
        ink = cover.color(item.get('color', '#183D37'))
        if abs(sum(ink[:3]) - sum(bg)) < 230:
            ink = '#162A2A' if sum(bg) > 384 else '#FFFCF5'
        draw.multiline_text(((width-x1+x0)/2-x0, y-y0), item['text'], font=font, fill=ink, align='center')
        y += y1-y0 + 24
    return canvas


def artwork(name, media, target, custom):
    if not isinstance(custom, dict) or set(custom) - set(SIZES[name]):
        raise ValueError(f'{name} 封面类型错误')
    target.mkdir(parents=True, exist_ok=True)
    source = media['source']
    spec = read(source / 'cover.json')
    files = {}
    with Image.open(media['cover']) as file:
        original = file.convert('RGB')
    for kind, size in SIZES[name].items():
        if kind in custom:
            with Image.open(cover.local_file(source, custom[kind])) as file:
                image = ImageOps.exif_transpose(file).convert('RGB')
            if image.width * size[1] != image.height * size[0]:
                raise ValueError(f'{name} 的 {kind} 封面比例应为 {size[0]}×{size[1]}')
            image = image.resize(size, Image.Resampling.LANCZOS)
        elif size[0] < size[1]:
            image = portrait(source, spec, original, size, name == 'xiaohongshu')
        else:
            image = resize_whole(original, size)
        path = target / f'{kind}.jpg'
        cover.encode_jpeg(image, path)
        files[kind] = {'path': str(path), 'sha256': cover.digest(path)}
    return files
