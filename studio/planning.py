"""Read-only conversion from ShuYu's production clocks, scripts and direction tables."""

from __future__ import annotations

import hashlib
import json
import re

import manuscript
from film_clock import speech_overlaps


def digest(value):
    return hashlib.sha256(
        json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()
    ).hexdigest()


def card(link, title, duration, *, at=None, quote='', visual='', goal='', sound='', cues=None, movie=False):
    return dict(
        id='s-' + digest(link)[:16],
        link=link,
        title=title[:100],
        duration=round(duration, 3),
        at=at,
        quote=quote,
        visual=visual,
        goal=goal,
        sound=sound,
        cues=cues or [],
        media='film' if movie and at is not None else 'card',
        music='',
        gain=0.12,
        inPoint=0,
        crop=None,
        pick='',
        keepAudio=bool(movie and at is not None),
    )


def title_of(text, fallback):
    return re.split(r'[。！？\n]', text.strip())[0][:24] or fallback


def headings(text):
    """Editing labels in ordinary ## 标题 {#id} manuscripts never enter the speech."""
    result = {}
    for line in text.splitlines():
        if m := manuscript.SECTION.fullmatch(line):
            title = line[3 : line.rfind('{#')].strip()
            if title:
                result[m[1]] = title[:100]
    return result


def cue_ids(value):
    """Allow a group of explicit speech IDs, never infer matches from prose or row order."""
    tokens = [t.strip().strip(chr(96) + ' {}#') for t in re.split(r'[/、,，\s]+', value) if t.strip()]
    return tokens if all(manuscript.ID.fullmatch(t) for t in tokens) else []


def manuscript_lines(doc):
    if not doc or not doc['text'].strip():
        return []
    text = doc['text']
    try:
        config = (
            manuscript.parse(text)
            if text.startswith('<!-- shuyu-script/v1 -->')
            else manuscript.parse_plain(text, {})
        )
        return [(line['id'], line['text']) for line in config['lines']]
    except (ValueError, TypeError, KeyError):
        # A work-in-progress can be planned before it is valid TTS input.
        if text.startswith('<!-- shuyu-script/v1 -->'):
            return []
        return [
            (f'p{i:03d}', s.strip())
            for i, s in enumerate(re.split(r'\n\s*\n', re.sub(r'^#+[^\n]*$', '', text, flags=re.M)), 1)
            if s.strip()
        ]


def estimate(text):
    """Planning only. Never used as a voice or subtitle clock."""
    return min(120, max(2.0, round(len(re.sub(r'\s', '', text)) / 4.5, 1)))


def director_rows(text, movie):
    result, header = [], []
    for line in text.splitlines():
        if not line.strip().startswith('|'):
            header = []
            continue
        cols = [x.strip().replace(r'\|', '|') for x in re.split(r'(?<!\\)\|', line.strip().strip('|'))]
        if not header:
            header = cols
            continue
        if len(cols) < 2 or not re.search(r'[A-Za-z0-9\u4e00-\u9fff]', ''.join(cols)) or cols[0] == '待填写':
            continue
        timecode = r'((?:\d+:){0,2}\d+(?:\.\d+)?)'

        def cell(pattern, default=''):
            return next((v for h, v in zip(header, cols) if re.search(pattern, h, re.I) and v), default)

        ids = cue_ids(cell(r'段落|口播(?:编号|ID)|^ID$|^cue'))
        window = cell('时间|时段|起止', '' if ids else cols[0])
        match = re.search(timecode + r'\s*(?:秒|s)?\s*[-–—~至→]\s*' + timecode, window)
        timing = (
            [
                sum(float(part) * 60**i for i, part in enumerate(reversed(value.split(':'))))
                for value in match.groups()
            ]
            if match
            else []
        )
        at, duration = (timing[0], timing[1] - timing[0]) if timing and timing[1] > timing[0] else (None, 5)
        if at is None and not ids and not any(re.search(r'镜头|动作|观众|主体|时间|变化', h) for h in header):
            continue
        goal = cell('观众|目标|难点|阻碍|^观察任务$|目的')
        visual = cell('动作|行动|画面|变化|构图', '' if goal else cols[1])
        sound = ' · '.join(
            dict.fromkeys(
                v for h, v in zip(header, cols) if v and re.search('声音|音效|音乐|节奏|停顿|衔接', h)
            )
        )
        if not (visual or goal):
            continue
        i = len(result) + 1
        link = 'direction:' + ('/'.join(ids) if ids else str(i))
        if any(row['link'] == link for row in result):
            link += ':' + str(i)
        result.append(
            card(
                link,
                cell('标题|镜头名', title_of(goal or visual, f'镜头 {i}')),
                duration,
                at=at,
                visual=visual,
                goal=goal,
                sound=sound,
                cues=ids,
                movie=movie,
            )
        )
    return result


def enrich(shots, rows, names):
    """A grouped director note can describe several takes and one shot can span several cues."""
    matched = False
    for shot in shots:
        keys = shot['cues']
        if len(keys) == 1 and keys[0] in names and not shot['link'].startswith('scene:'):
            shot['title'] = names[keys[0]]
        notes = [row for row in rows if row['at'] is None and set(keys).intersection(row['cues'])]
        if not notes:
            continue
        matched = True
        for field in ('visual', 'goal', 'sound'):
            text = '\n'.join(dict.fromkeys(r[field] for r in notes if r[field]))
            if text and not shot[field]:
                shot[field] = text
    return matched


def seed(docs, clock, movie):
    """Keep frame/word time authoritative; use editable text for review and flag changed narration."""
    doc = docs.get('script')
    direction = docs.get('direction', {}).get('text', '')
    rows = director_rows(direction, movie)
    lines = manuscript_lines(doc)
    names = headings(doc['text']) if doc else {}
    words = dict(lines) if doc and not doc['locked'] else {}
    result, source = [], '手工规划'
    scenes = clock.get('shots', []) if clock else []
    voice = clock['tracks']['voice'] if clock else []
    # A single HTML composition named "main" is not a meaningful cut list.
    if len(scenes) > 1 or (scenes and not (rows or len(voice) > 1 or len(lines) > 1)):
        source = '合成时间轴'
        for i, shot in enumerate(scenes):
            a = shot['start']
            # A dissolve belongs to both shots. Do not repeat its audio in the review cut.
            b = min(shot['end'], scenes[i + 1]['start']) if i + 1 < len(scenes) else shot['end']
            if b - a < 0.1:
                b = shot['end']
            cues = [v for v in voice if speech_overlaps(v, a, b)]
            quote = ''.join(words.get(v.get('id'), v.get('text', '')) for v in cues)
            subject = shot.get('subject', '')
            action = shot.get('action', '')
            title = subject if subject and subject != shot['id'] else title_of(quote or action, shot['id'])
            matching = next((r for r in rows if r['at'] is not None and abs(r['at'] - a) < 0.08), None)
            if matching and not quote and (not subject or subject == shot['id']):
                title = matching['title']
            result.append(
                card(
                    'scene:' + shot['id'],
                    title,
                    # Quantize shared endpoints to avoid cumulative millisecond drift.
                    round(b, 3) - round(a, 3),
                    at=round(a, 3),
                    quote=quote,
                    visual=matching['visual'] if matching else action,
                    goal=matching['goal'] if matching else '',
                    sound=matching['sound'] if matching else '',
                    cues=[v['id'] for v in cues if v.get('id')],
                    movie=movie,
                )
            )
    elif rows and (
        not (voice or lines)
        or all(row['at'] is not None for row in rows)
        or (not voice and not any(set(row['cues']).intersection(words) for row in rows))
    ):
        source, result = '导演稿分镜表', rows
        for row in result:
            if row['at'] is not None and voice:
                group = [v for v in voice if speech_overlaps(v, row['at'], row['at'] + row['duration'])]
                row['cues'] = [v['id'] for v in group if v.get('id')]
                row['quote'] = ''.join(words.get(v.get('id'), v.get('text', '')) for v in group)
            else:
                row['quote'] = ''.join(words.get(key, '') for key in row['cues'])
    elif voice:
        source = '实测口播时间'
        timed = {}
        for i, v in enumerate(voice):
            key = v.get('id') or str(i)
            quote = words.get(key, v.get('text', ''))
            a = v['start'] if i else 0
            b = voice[i + 1]['start'] if i + 1 < len(voice) else clock['duration']
            if b - a >= 0.1:
                timed[key] = card(
                    'voice:' + key,
                    title_of(quote, key),
                    round(b, 3) - round(a, 3),
                    at=round(a, 3),
                    quote=quote,
                    cues=[key],
                    movie=movie,
                )
        if words and not movie:
            # A new line must not disappear behind yesterday's recording. A changed line
            # cannot use the previous recording as if it were measured for the new words.
            spoken = {v.get('id'): v.get('text') for v in voice}
            for key, quote in lines:
                if key in timed and spoken.get(key) == quote:
                    result.append(timed[key])
                else:
                    source = '实测口播与估时'
                    result.append(
                        card('line:' + key, title_of(quote, key), estimate(quote), quote=quote, cues=[key])
                    )
        else:
            result = list(timed.values())
    elif lines:
        source = '口播段落 · 估时'
        result = [
            card('line:' + key, title_of(text, key), estimate(text), quote=text, cues=[key])
            for key, text in lines
        ]
    if result and source != '导演稿分镜表' and enrich(result, rows, names):
        source += ' + 导演稿'
    if not result:
        content = docs.get('ideas', {}).get('text', '').strip()
        if content:
            source = '选题段落 · 估时'
            result = [
                card(f'idea:{i}', title_of(text, str(i)), 5, goal=text.strip())
                for i, text in enumerate(re.split(r'\n\s*\n', content), 1)
                if text.strip()
            ]
    # Keep the signature stable under file timestamp changes. The current input documents
    # are part of the comparison even if a new line has no old voice timing yet.
    basis = digest([result, doc and doc['hash'], direction, source])
    return {'basis': basis, 'shots': result, 'marks': []}, source
