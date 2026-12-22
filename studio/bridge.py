"""Small, explicit desktop operations against the existing ShuYu workspace."""
from datetime import datetime
import hashlib
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / d) for d in ('scripts', 'writing')]
import film_clock
import manuscript
from start import start_film
from workspace import config, inside, projects, output_dir, project_lock

DOCS = {'ideas': 'IDEAS.md', 'brief': 'BRIEF.md', 'script': 'SCRIPT.md',
        'direction': 'DIRECTION.md', 'review': 'STUDIO-REVIEW.md'}
ID = re.compile(r'[a-z0-9][a-z0-9_-]{0,79}')
MEDIA = {'.jpg', '.jpeg', '.png', '.webp', '.mp4', '.mp3', '.wav', '.ogg', '.m4a'}


def local(base, relative):
    path = base / relative
    if path.is_symlink() or not path.resolve().is_relative_to(base.resolve()):
        raise ValueError('文件不在作品目录内')
    return path


def read(path, fallback=''):
    return path.read_text(encoding='utf-8-sig') if path.is_file() else fallback


def data(path, default=None):
    return json.loads(read(path)) if path.is_file() else default


def media(base, path):
    if path and path.suffix.lower() in MEDIA and path.is_file() and path.resolve().is_relative_to(base.resolve()):
        return path.resolve().as_uri()
    return None


def registry():
    for key, entry in projects().items():
        if not ID.fullmatch(key) or not entry['source'].startswith('films/'):
            continue
        src = inside(entry['source'])
        if src.is_dir() and src.is_relative_to(ROOT / 'films'):
            yield key, src, entry


def film(key):
    for name, src, entry in registry():
        if name == key:
            return src, entry, output_dir(name)
    raise ValueError('未找到本地作品，请刷新作品列表')


def movie_paths(key, entry, out):
    movie = local(out / 'renders', entry.get('video', key + '.mp4'))
    return movie, movie.with_name(movie.stem + '-cover.jpg')


def listing():
    rows = []
    for key, src, entry in registry():
        out = output_dir(key)
        movie, cover = movie_paths(key, entry, out)
        brief = read(local(src, 'BRIEF.md'))
        intro = read(local(src, 'SCRIPT.md'))[:400]
        title = re.search(r'^#\s+(.+)$', intro + '\n' + brief, re.M)
        name = title[1].strip() if title else key
        try:
            name = data(out / 'delivery.json', {}).get('title') or name
        except (ValueError, AttributeError):
            pass
        name = re.sub(r'^(口播稿|制作简报|项目简报)\s*[：:·-]\s*', '', name)
        files = [src, movie, *(src / n for n in DOCS.values())]
        rows.append(dict(id=key, title=name, cover=media(out, cover), ready=bool(media(out, movie)),
                         mode='story-animation' if re.search(r'^mode:\s*story-animation', brief, re.M) else 'explainer',
                         modified=max(p.stat().st_mtime for p in files if p.exists())))
    return sorted(rows, key=lambda row: -row['modified'])


def doc_path(src, kind):
    name = DOCS[kind]
    if kind == 'script':
        state = manuscript.state_for(src)
        if state:
            name = state['script']
        elif (src / 'narration.json').exists():
            # Never edit a legacy builder's generated display copy.
            return local(src, name), True
        elif not (src / name).exists() and 'story-animation' in read(src / 'BRIEF.md'):
            raise ValueError('无旁白作品请编辑导演稿')
    return local(src, name), False


def document(src, out, kind):
    path, locked = doc_path(src, kind)
    raw = path.read_bytes() if path.is_file() else b''
    content = raw.decode('utf-8-sig').replace('\r\n', '\n')
    if locked and not content:
        content = '\n\n'.join(line['text'] for line in data(src / 'narration.json')['lines'])
    history = local(out, 'studio/history/' + kind)
    return dict(name=path.name, text=content, locked=locked, hash=hashlib.sha256(raw).hexdigest(),
                versions=sorted((p.stem for p in history.glob('*.md')), reverse=True))


def save(src, out, req):
    kind, text = req['kind'], req['text']
    if not isinstance(text, str) or len(text) > 1_000_000:
        raise ValueError('文档过长')
    path, locked = doc_path(src, kind)
    if locked:
        raise ValueError('旧稿请先导入')
    old = document(src, out, kind)
    if req['hash'] != old['hash'] or req['name'] != old['name']:
        raise ValueError('文件已在其他地方修改。请复制当前草稿并重新加载后合并。')
    if old['text'] != text:
        if path.exists():
            stamp = datetime.now().strftime('%Y%m%d-%H%M%S-%f')
            backup = local(out, f'studio/history/{kind}/{stamp}.md')
            backup.parent.mkdir(parents=True, exist_ok=True)
            with backup.open('xb') as target:
                target.write(path.read_bytes())
        manuscript.atomic_write(path, text)
    return document(src, out, kind)


def assets():
    folder = inside('sound/library')
    catalog = data(folder / 'index.json', {})
    results = []
    for key, category in [('music', '音乐'), ('soundEffects', '音效')]:
        for row in catalog.get(key, []):
            url = media(folder, folder / row.get('path', ''))
            if url:
                results.append(dict(id=row['id'], title=row['title'], url=url, category=category,
                                    license=row.get('license', ''), author=row.get('author', ''),
                                    style=row.get('style') or row.get('category') or '', use=row.get('use', '')))
    return results


def visuals(src):
    items = []
    base = local(src, 'assets')
    for path in sorted(base.rglob('*')):
        if path.suffix.lower() not in {'.jpg', '.jpeg', '.png', '.webp', '.mp4'}:
            continue
        url = media(base, path)
        if url:
            items.append({'title': path.relative_to(base).as_posix(), 'url': url,
                          'category': '视频' if path.suffix.lower() == '.mp4' else '图片'})
    return items


def open_film(key, src, entry, out):
    movie, cover = movie_paths(key, entry, out)
    clock, warning = None, ''
    try:
        clock = film_clock.resolve(out if entry.get('build') else src)
    except (ValueError, TypeError, OSError, KeyError) as exc:
        warning = str(exc)
    docs = {}
    for kind in DOCS:
        if kind == 'script' and not (src / 'SCRIPT.md').exists() and not (src / '.writing.json').exists():
            if not data(src / 'narration.json', {}).get('lines'):
                continue
        docs[kind] = document(src, out, kind)
    variants = []
    for label, folder in [('片段', 'studio/clips'), ('样片', 'reports/drafts'), ('历史成片', 'renders/versions')]:
        base = local(out, folder)
        for item in base.rglob('*.mp4'):
            url = media(out, item)
            if url:
                variants.append(dict(label=label, name=str(item.relative_to(base)), url=url, time=item.stat().st_mtime))
    ledger = inside(config()['outputRoot']) / 'distribution/history.json'
    posts = [{k: row.get(k) for k in ('platform', 'state', 'schedule', 'started')}
             for row in data(ledger, []) if row.get('project') == key]
    return dict(id=key, docs=docs, clock=clock, warning=warning, video=media(out, movie),
                cover=media(out, cover), versions=sorted(variants, key=lambda r: -r['time']),
                delivered=(out / 'delivery.json').is_file(), composed=(src / 'index.html').is_file(), posts=posts[::-1],
                chat=data(local(out, 'studio/chat.json'), []),
                metrics=data(local(out, 'studio/metrics.json'), {}))


def interval(req, duration):
    a, b = round(float(req['start']), 3), round(float(req['end']), 3)
    if not (math.isfinite(b) and 0 <= a < b <= duration + .05 and b - a >= .1):
        raise ValueError('请选择有效片段，最短 0.1 秒')
    return a, b


def clip(out, movie, req):
    if not media(out, movie):
        raise ValueError('尚无成片')
    probe = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                                     '-of', 'csv=p=0', str(movie)])
    a, b = interval(req, float(probe))
    folder = local(out, 'studio/clips')
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f'{a:g}-{b:g}s-{uuid4().hex[:6]}.mp4'
    cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-ss', str(a), '-i', str(movie), '-t', str(b-a),
           '-map', '0:v:0', '-map', '0:a:0?', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast',
           '-c:a', 'aac', '-movflags', '+faststart', '-n', str(target)]
    result = subprocess.run(cmd, capture_output=True)
    if result.returncode:
        target.unlink(missing_ok=True)
        raise ValueError(result.stderr.decode('utf-8', 'replace')[-800:])
    return {'url': media(out, target), 'name': target.name, 'label': '片段'}


def cli(*args):
    result = subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'scripts/shuyu.py'), *args],
                            cwd=ROOT, capture_output=True, encoding='utf-8', errors='replace')
    if result.returncode:
        raise ValueError((result.stderr or result.stdout)[-1300:])
    return result.stdout.strip()


def run(req):
    op = req['op']
    if op == 'list':
        return listing()
    if op == 'assets':
        return assets()
    key = req['id']
    if op == 'create':
        if not ID.fullmatch(key):
            raise ValueError('请使用小写字母、数字、短横线或下划线作为作品编号')
        return start_film(key, req['mode'], title=req['title'])
    src, entry, out = film(key)
    if op == 'visuals':
        return visuals(src)
    if op == 'render':
        if not (src / 'index.html').is_file():
            raise ValueError('请先完成影片合成文件 index.html')
        cli('render', key)
        return {'ok': True}
    if op == 'open':
        return open_film(key, src, entry, out)
    if op == 'folder':
        return str(out if req.get('output') and out.is_dir() else src)
    if op == 'draft':
        a, b = interval(req, film_clock.resolve(out if entry.get('build') else src)['duration'])
        result = cli('draft', key, '--range', f'{a}:{b}')
        path = Path(result.splitlines()[-1])
        if not media(out, path):
            raise ValueError('未找到渲染结果')
        return dict(url=media(out, path), name=path.name, label='样片')
    if op in ('preview', 'publish'):
        result = json.loads(cli('publish', 'auto' if op == 'publish' else 'preview', key))
        if op == 'preview':
            file = local(out, 'publish/distribution/preview/index.html')
            if not file.is_file():
                raise ValueError('未找到分发预览')
            return str(file)
        return {'ok': result['ok']}
    with project_lock(out):
        if op == 'clip':
            return clip(out, movie_paths(key, entry, out)[0], req)
        if op == 'save':
            return save(src, out, req)
        if op == 'revision':
            kind, version = req['kind'], req['version']
            if kind not in DOCS or not re.fullmatch(r'\d{8}-\d{6}-\d{6}', version):
                raise ValueError('无效版本')
            return local(out, f'studio/history/{kind}/{version}.md').read_text(encoding='utf-8-sig')
        if op == 'import':
            manuscript.import_script(src, 'SCRIPT.writing.md', title=key)
            return document(src, out, 'script')
        if op == 'export':
            doc = document(src, out, 'script')
            if doc['locked'] or doc['hash'] != req['hash']:
                raise ValueError('请先重新加载并核对稿件')
            return manuscript.export_script(src, plain=not manuscript.state_for(src))
        if op in ('chat', 'metrics'):
            content = json.dumps(req['value'], ensure_ascii=False, allow_nan=False)
            if len(content) > 1_000_000:
                raise ValueError('记录过长')
            manuscript.atomic_write(local(out, f'studio/{op}.json'), content)
            return True
    raise ValueError('不支持的操作')


if __name__ == '__main__':
    try:
        print(json.dumps(run(json.load(sys.stdin)), ensure_ascii=False, allow_nan=False))
    except Exception as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
