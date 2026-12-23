"""Render non-destructive local storyboard previews, deliberately separate from release files."""

from __future__ import annotations

import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

WIDTH, HEIGHT, FPS, SAMPLE_RATE = 960, 540, 24, 48000


def run(command, work=None):
    r = subprocess.run(command, cwd=work, capture_output=True, encoding='utf-8', errors='replace')
    if r.returncode:
        raise ValueError((r.stderr or '媒体读取失败')[-780:])
    return r.stdout


def probe(path):
    r = json.loads(
        run(
            [
                'ffprobe',
                '-v',
                'error',
                '-show_entries',
                'format=duration:stream=codec_type,width,height,nb_frames,duration,start_time',
                '-of',
                'json',
                str(path),
            ]
        )
    )
    streams = r['streams']
    video = next((s for s in streams if s['codec_type'] == 'video'), {})
    audio = next((s for s in streams if s['codec_type'] == 'audio'), {})
    return {
        'width': video.get('width', 0),
        'height': video.get('height', 0),
        'seconds': float(r.get('format', {}).get('duration', 0) or 0),
        'frames': int(video.get('nb_frames', 0) or 0),
        'audio': bool(audio),
        'videoStart': float(video.get('start_time', 0)),
        'audioStart': float(audio.get('start_time', 0)),
        'audioSeconds': float(audio.get('duration', 0)),
    }


def slate(shot, path):
    from PIL import Image, ImageFont, ImageDraw

    fonts = [
        Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Fonts/msyh.ttc',
        Path('/System/Library/Fonts/PingFang.ttc'),
        Path('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'),
    ]
    face = next((f for f in fonts if f.is_file()), None)
    if not face:
        raise ValueError('分镜字卡需要微软雅黑、苹方或 Noto Sans CJK 字体')
    img = Image.new('RGB', (WIDTH, HEIGHT), '#F4F2EC')
    draw = ImageDraw.Draw(img)
    draw.rectangle((55, 39, 61, 66), fill='#267858')

    def label(text, top, size, color, lines, left=77, width=815):
        font = ImageFont.truetype(str(face), size)
        row, rows = '', []
        for c in text.replace('\n', ' ')[:1000]:
            if draw.textlength(row + c, font=font) > width:
                cut = len(row)
                if c in '，。？！、；：…）》」】”’%,.!?' or row.endswith(('（', '《', '“', '「', '【')):
                    cut -= 1
                rows.append(row[:cut])
                row = row[cut:]
                if len(rows) >= lines:
                    rows[-1] = rows[-1][:-1] + '…'
                    row = ''
                    break
            row += c
        if row:
            rows.append(row)
        for i, string in enumerate(rows):
            draw.text((left, top + i * (size + 9)), string, fill=color, font=font)

    label('数语  /  分镜草稿', 36, 21, '#267858', 1)
    label(f'{shot["duration"]:.2f} 秒', 36, 21, '#53645B', 1, 773, 145)
    label(shot['title'], 83, 38, '#192C27', 1)
    label(shot['visual'] or shot['goal'] or '待设计画面', 156, 28, '#35463B', 3)
    draw.rounded_rectangle((54, 286, 906, 429), radius=13, fill='#E4EBE2')
    label('口播' if shot['quote'] else '观察目标', 298, 17, '#267858', 1)
    label(shot['quote'] or shot['goal'] or '无口播', 327, 22, '#243B33', 3)
    label(shot['sound'] or '临时字卡 · 仅供审片', 453, 19, '#53645B', 2)
    img.save(path)


def base():
    return ['ffmpeg', '-loglevel', 'error', '-nostdin', '-n']


def window(shot):
    """Round absolute boundaries once. Adjacent cards share a cut even after hundreds of shots."""
    at = shot['at'] or 0
    first = round(at * FPS)
    last = round((at + shot['duration']) * FPS)
    return first / FPS, last - first


def encode(shot, movie, offset, visual, music, target, voice=()):
    """Output CFR video and 48k stereo for every take, including silent mockups."""
    start_at, frames = window(shot)
    length = frames / FPS
    source_at = start_at + offset
    with tempfile.TemporaryDirectory(dir=target.parent) as work:
        cmd = base()
        if shot['media'] == 'card':
            visual = Path(work) / 'card.png'
            slate(shot, visual)
        still = visual.suffix.lower() in {'.png', '.jpg', '.jpeg', '.webp'}
        if still:
            cmd += ['-loop', '1', '-framerate', str(FPS)]
        else:
            start = source_at if shot['media'] == 'film' else shot['inPoint']
            if start >= probe(visual)['seconds'] - 0.015:
                raise ValueError('入点超出视频时长，请调整镜头或素材起点')
            cmd += ['-ss', str(start)]
        cmd += ['-i', str(visual)]
        # Use frame-relative crop expressions to honor rotation and EXIF transforms.
        area = shot.get('crop')
        crop = ''
        if area:
            crop = (
                f'crop=trunc(iw*{area["w"]}/2)*2:trunc(ih*{area["h"]}/2)*2:'
                f'trunc(iw*{area["x"]}/2)*2:trunc(ih*{area["y"]}/2)*2,'
            )
        vf = (
            f'[0:v]{crop}scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease:force_divisible_by=2,'
            f'pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=0x161A18,setsar=1,fps={FPS},'
            f'tpad=stop_mode=clone:stop_duration={length},trim=end_frame={frames},setpts=PTS-STARTPTS[v]'
        )
        filters, inputs, parts = [vf], 1, []

        def audio(index, gain, edit=''):
            tag = f'[a{len(parts)}]'
            filters.append(
                f'[{index}:a:0]aresample={SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,'
                f'{edit}apad,atrim=end_sample={frames * (SAMPLE_RATE // FPS)},asetpts=PTS-STARTPTS,volume={gain}{tag}'
            )
            parts.append(tag)

        if shot['keepAudio'] and movie and shot['at'] is not None:
            if not probe(movie)['audio']:
                raise ValueError('原片没有音轨，请取消保留混音或改选逐句配音')
            if shot['media'] == 'film':
                audio(0, 1)
            else:
                cmd += ['-ss', str(source_at), '-i', str(movie)]
                audio(inputs, 1)
                inputs += 1
        for line in voice:
            # Measure offsets in PCM samples so a word split across shots loses no syllables.
            delay = round((line['start'] - start_at) * SAMPLE_RATE)
            size = round((line['end'] - line['start']) * SAMPLE_RATE)
            cmd += ['-i', str(line['path'])]
            audio(
                inputs,
                1,
                f'atrim=start_sample={max(0, -delay)}:end_sample={size},'
                f'asetpts=PTS-STARTPTS,adelay={max(0, delay)}S:all=1,',
            )
            inputs += 1
        if music:
            cmd += ['-i', str(music)]
            audio(inputs, shot['gain'])
        if not parts:
            cmd += ['-f', 'lavfi', '-i', f'anullsrc=r={SAMPLE_RATE}:cl=stereo']
            audio(inputs, 1)
        if len(parts) > 1:
            filters.append(
                ''.join(parts)
                + f'amix=inputs={len(parts)}:normalize=0,alimiter=limit=.95:level=0:latency=1[a]'
            )
        else:
            filters.append(parts[0] + 'anull[a]')
        cmd += [
            '-filter_complex',
            ';'.join(filters),
            '-map',
            '[v]',
            '-map',
            '[a]',
            '-c:v',
            'libx264',
            '-threads',
            '4',
            '-preset',
            'veryfast',
            '-crf',
            '19',
            '-pix_fmt',
            'yuv420p',
            '-c:a',
            'aac',
            '-ar',
            str(SAMPLE_RATE),
            '-b:a',
            '160k',
            '-t',
            str(length),
            '-movflags',
            '+faststart',
            str(target),
        ]
        run(cmd)
    verify(target, frames)
    return length


def verify(path, frames):
    info = probe(path)
    if (
        not info['audio']
        or (info['width'], info['height']) != (WIDTH, HEIGHT)
        or info['frames'] != frames
        or not math.isfinite(info['seconds'])
        or max(abs(info['videoStart']), abs(info['audioStart'])) > 0.002
        or abs(info['audioSeconds'] - frames / FPS) > 0.025
        or abs(info['seconds'] - frames / FPS) > 0.01
    ):
        raise ValueError('样片校验未通过，请检查画面帧数、声音与时长')


def assemble(takes, target):
    # Copy the uniform H.264 stream. Decode each AAC track separately to remove padding
    # at every cut, then encode the complete sound once.
    frames = sum(item[1] for item in takes)
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        folder = Path(temp)
        text = []
        with (folder / 'mix.pcm').open('wb') as mix:
            for index, (path, count) in enumerate(takes):
                link = folder / f'clip-{index}.mp4'
                try:
                    os.link(path, link)
                except OSError:
                    import shutil

                    shutil.copyfile(path, link)
                text.extend([f'file {link.name}', f'duration {count / FPS:.9f}'])
                audio = subprocess.run(
                    [
                        'ffmpeg',
                        '-v',
                        'error',
                        '-nostdin',
                        '-i',
                        link.name,
                        '-vn',
                        '-ar',
                        str(SAMPLE_RATE),
                        '-ac',
                        '2',
                        '-f',
                        's16le',
                        'pipe:1',
                    ],
                    cwd=folder,
                    capture_output=True,
                    check=True,
                ).stdout
                size = count * (SAMPLE_RATE // FPS) * 4
                mix.write(audio[:size].ljust(size, b'\x00'))
        (folder / 'cuts.txt').write_text('\n'.join(text) + '\n', encoding='ascii')
        # The concat demuxer can offset the very first frame by the discarded
        # AAC priming packet. Shift both video timestamps by the same amount.
        run(
            base()
            + [
                '-f',
                'concat',
                '-safe',
                '1',
                '-i',
                'cuts.txt',
                '-f',
                's16le',
                '-ar',
                str(SAMPLE_RATE),
                '-ac',
                '2',
                '-i',
                'mix.pcm',
                '-map',
                '0:v:0',
                '-map',
                '1:a:0',
                '-c:v',
                'copy',
                '-c:a',
                'aac',
                '-bsf:v',
                'setts=pts=PTS-STARTPTS:dts=DTS-STARTPTS',
                '-b:a',
                '160k',
                '-movflags',
                '+faststart',
                str(target),
            ],
            folder,
        )
    verify(target, frames)
    return frames / FPS
