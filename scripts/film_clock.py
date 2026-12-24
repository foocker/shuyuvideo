"""Resolve picture, narration, captions, guide and sound on the root composition clock."""
from html.parser import HTMLParser
import json
import math
from pathlib import Path
from validation.render_check import composition
from validation.validate import timeline as validate_timeline


class MissingClock(ValueError):
    """A rough shot may exist before the project has a composition clock."""


class Layers(HTMLParser):
    def __init__(self):
        super().__init__()
        self.starts = {}
        self.picture = []

    def handle_starttag(self, tag, pairs):
        a = dict(pairs)
        if tag == 'audio' and (a.get('src') or '').endswith('final-mix.wav'):
            self.starts['mix'] = float(a.get('data-start', 0))
        if not a.get('data-composition-src'):
            return
        name = a.get('data-composition-id') or Path(a['data-composition-src']).stem
        start = float(a.get('data-start', 0))
        if name in ('guide', 'captions') or a.get('data-track-kind') == 'captions':
            self.starts['captions' if a.get('data-track-kind') == 'captions' else name] = start
        elif a.get('data-duration'):
            self.picture.append({'id': name, 'start': start, 'duration': float(a['data-duration'])})


def read(folder, name, default):
    path = folder / (name + '.json')
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.is_file() else default


def number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f'Invalid time: {value}')
    return value


def voice_span(row):
    """Use aligned speech for editorial links, retaining the full media interval for mixing."""
    start, end = row['start'], row['end']
    if 'spokenStart' in row and 'spokenEnd' in row:
        return row['spokenStart'], row['spokenEnd']
    words = row.get('words')
    if isinstance(words, list) and words:
        try:
            a, b = number(words[0]['start']), number(words[-1]['end'])
            if start <= a < b <= end:
                return a, b
        except (TypeError, ValueError, KeyError):
            pass  # Legacy clocks may lack usable word boundaries.
    return start, end


def speech_overlaps(row, start, end):
    a, b = voice_span(row)
    return a < end - 1e-6 and b > start + 1e-6


def resolve(folder):
    layers = Layers()
    if (folder / 'index.html').is_file():
        layers.feed((folder / 'index.html').read_text(encoding='utf-8'))
    _, fps, duration = composition(folder)
    plan = read(folder, 'timeline', None)
    voice = read(folder, 'voice-timings', {})
    if plan is not None:
        # IDs are checked here for timing only. Asset provenance has its own validator.
        errors, _ = validate_timeline(plan)
        errors = [error for error in errors if not error.endswith('supply --assets to verify referenced asset IDs')]
        if errors:
            raise ValueError('timeline.json: ' + ' / '.join(errors))
        source = 'timeline.json'
        fps = plan['fps']
        total = plan['durationFrames'] / fps
        if duration and abs(total - duration) > max(.04, 1/fps):
            raise ValueError('Timeline length differs from root composition')
        duration = duration or total
        shots = [dict(id=r['id'], start=r['startFrame']/fps, end=r['endFrame']/fps,
                      subject=r['subject'], action=r['action']) for r in plan['shots']]
    else:
        source, rows = 'index.html', layers.picture
        for name in ('scene-timings', 'shots'):
            data = read(folder, name, [])
            if data:
                source, rows = name + '.json', data
                break
        shots = []
        for row in rows:
            start = number(row['start'])
            end = number(row['end']) if 'end' in row else start + number(row['duration'])
            shots.append(dict(id=row['id'], start=start, end=end, subject=row.get('title', row['id'])))
        duration = duration or voice.get('duration') or max((s['end'] for s in shots), default=0)
        if not shots and duration:
            shots = [dict(id='main', start=0, end=duration)]
    if not shots or number(duration) <= 0:
        raise MissingClock('Missing shot timings and composition duration')
    shots.sort(key=lambda r: r['start'])
    ids = set()
    for i, shot in enumerate(shots, 1):
        if not (0 <= shot['start'] < shot['end'] <= duration + .04) or shot['id'] in ids:
            raise ValueError(f"Duplicate or out-of-bounds shot: {shot['id']}")
        ids.add(shot['id'])
        shot.update(index=i, end=min(duration, shot['end']))
    offset = layers.starts.get('mix', 0)
    tracks = {}
    def track(name, rows, shift, start, end=None):
        events = []
        for row in rows:
            t = number(start(row)) + shift
            e = number(end(row)) + shift if end else t
            if not math.isfinite(t) or e < t:
                raise ValueError(f'Invalid {name} event interval')
            event = {**{k: row[k] for k in ('id','text','action','sfx','on') if k in row},
                     'start': round(t, 6), 'end': round(e, 6)}
            if name == 'voice' and row.get('words'):
                first, last = voice_span(row)
                event.update(spokenStart=round(first + shift, 6), spokenEnd=round(last + shift, 6))
            events.append(event)
        tracks[name] = events
    anchors = read(folder, 'anchors.resolved', {})
    def cue_time(row):
        if 'anchor' not in row:
            return row['time']
        if row['anchor'] not in anchors:
            raise ValueError(f"Unresolved sound anchor: {row['anchor']}")
        return anchors[row['anchor']] + row.get('offset', 0)
    captions = read(folder, 'captions', [])
    # Some early films store caption intervals as [start, end, text].
    for index, row in enumerate(captions):
        if isinstance(row, list):
            if len(row) != 3 or not isinstance(row[2], str):
                raise ValueError(f'Invalid caption tuple at index {index}')
            captions[index] = dict(start=row[0], end=row[1], text=row[2])
    for name, rows, shift in [('voice', voice.get('lines', []), offset),
                               ('captions', captions, layers.starts.get('captions', offset))]:
        track(name, rows, shift, lambda r:r['start'], lambda r:r['end'])
    track('guide', read(folder, 'guide-cues', []), layers.starts.get('guide', offset), lambda r:r['at'])
    track('sound', read(folder, 'sound-cues', []), offset, cue_time)
    for shot in shots:
        shot['events'] = {name: [i for i,e in enumerate(rows)
                                 if (speech_overlaps(e, shot['start'], shot['end']) if name == 'voice'
                                     else e['start'] < shot['end'] and
                                     (e['end'] > shot['start'] or e['start'] >= shot['start']))]
                          for name, rows in tracks.items()}
    return dict(schema='shuyu-clock/v1', source=source, duration=duration, fps=fps, mixOffset=offset,
                shots=shots, tracks=tracks)


def select(clock, scene, padding=0):
    if number(padding) < 0:
        raise ValueError('Padding must be nonnegative')
    match = next((row for row in clock['shots'] if row['id'] == scene), None)
    if match is None and scene.isdecimal() and 1 <= int(scene) <= len(clock['shots']):
        match = clock['shots'][int(scene)-1]
    if match is None:
        raise ValueError(f'Unknown scene {scene}. Run shuyu timeline <project> to list scenes')
    return max(0, match['start'] - padding), min(clock['duration'], match['end'] + padding)
