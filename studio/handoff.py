"""Compute a human-readable, versioned local shot sheet from the actual board."""

from __future__ import annotations

import re
from datetime import datetime
from uuid import uuid4

import manuscript


def clock(seconds):
    ms = round(seconds * 1000)
    return f'{ms // 60000:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}'


def plain(value):
    # Keep edits as inert text when opened by a local Markdown previewer.
    return re.sub(r'([\[\]<>\\|])', r'\\\1', str(value)).replace('\n', ' ')


def sheet(key, board):
    plan = board.plan
    outline = board.outline
    caption = outline.get('title') or key
    groups = outline['groups']
    status = board.status()
    total = sum(shot['duration'] for shot in plan['shots'])
    notes = sum(not m['done'] for m in plan['marks'])
    target = outline.get('target')
    rows = [
        f'# {plain(caption)} · 分镜制作单',
        '',
        f'当前顺序共 {len(plan["shots"])} 镜，时长 {clock(total)}，未解决批注 {notes} 条。',
    ]
    if target:
        rows += [
            f'正文目标 {target[0]}–{target[1]} 秒，'
            + ('已在范围内。' if target[0] <= total <= target[1] else '需要调整。')
        ]
    if outline.get('book'):
        rows += [f'本地依据 `story/{plain(outline["book"])}` → `{plain(outline["chapter"])}`。']
    if not board.rev:
        rows.append('使用当前稿件生成的分镜。尚未保存独立版本。')
    if plan['basis'] != board.seed['basis']:
        rows.append('文稿或配音已变化，请先核对当前分镜与新稿的差异。')
    for warning in (outline.get('warning'), board.warning):
        if warning:
            rows += ['', '**' + plain(warning) + '**']
    rows += ['', '分镜时间按当前顺序累计。原始口播时间用于定位录音。转写差异仅供回听核对。']
    if board.movie:
        rows += [
            f'原片定位按成片时间计算，含 {board.offset:g} 秒片头。'
            '审片状态只记录独立试制版本的选用情况。'
        ]
    at = 0
    last = None
    assets = {m['id']: m['title'] for m in status['assets']}
    assets.update(card='分镜字卡', film='原片')
    voice = {v['id']: v for v in board.tracks}
    covered = set()
    for i, s in enumerate(plan['shots'], 1):
        matched = [g for g in groups if set(s['cues']).intersection(g['cues'])]
        for g in matched:
            if g == last:
                continue
            last = g
            rows += ['', '## ' + plain(g['title']), '', plain(g['claim'])]
            if g.get('formula'):
                rows += [
                    '',
                    '$$' + g['formula'] + '$$',
                    '',
                    f'依据 {plain(g["ref"])}，原稿第 {g["start"]}–{g["end"]} 行。',
                    '',
                    '核对要点　' + plain(g['check']),
                ]
        end = at + s['duration']
        rows += ['', f'### {i:02d}　{plain(s["title"])}　{clock(at)} – {clock(end)}', '']
        at = end
        if board.movie and s['at'] is not None and (s['media'] == 'film' or s['keepAudio']):
            start = s['at'] + board.offset
            stop = start + s['duration']
            flag = '（超出原片，请核对）' if stop > board.seconds + .12 else ''
            rows.append(f'- 原片定位　{clock(start)} – {clock(stop)}{flag}')
        for name, field in [('口播', 'quote'), ('目标', 'goal'), ('画面', 'visual'), ('衔接', 'sound')]:
            if s[field]:
                rows.append('- ' + name + '　' + plain(s[field]))
        for cue in s['cues']:
            covered.add(cue)
            line = voice.get(cue)
            if line:
                rows.append(f'- 录音　{plain(cue)}　{clock(line["start"])} – {clock(line["end"])}')
        sound = '原片混音' if s['keepAudio'] else '逐句配音' if s['useVoice'] else '静音'
        if s['music']:
            sound += ' + ' + assets.get(s['music'], '缺少配乐')
        rows.append(f'- 素材　{plain(assets.get(s["media"], "缺少画面"))} · {plain(sound)}')
        takes = [t for t in status['takes'] if t['shot'] == s['id']]
        state = (
            '已采用 ' + s['pick']
            if board.take_for(s)
            else ('待审片' if any(t['current'] for t in takes) else '需重做' if takes else '待试制')
        )
        rows.append('- 审片　' + state)
        for note in plan['marks']:
            if note['shot'] == s['id'] and not note['done']:
                rows.append(f'- 待改　{clock(note["at"])}　' + plain(note['text']))
    missed = sorted(set(voice) - covered)
    if missed:
        rows += ['', '## 未关联的录音', '', '、'.join(map(plain, missed))]
    return '\n'.join(rows) + '\n'


def export(key, board, folder):
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / ('shots-' + datetime.now().strftime('%Y%m%d-%H%M%S-%f') + '-' + uuid4().hex[:8] + '.md')
    manuscript.atomic_write(path, sheet(key, board))
    return str(path)
