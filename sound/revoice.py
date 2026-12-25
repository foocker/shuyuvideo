"""Produce a full-length narrator variant without re-rendering the accepted picture.

The chosen API role is synthesized for every line, its rate is fitted to the
existing line slot so pacing, captions and animation stay identical, and the
new narration is mixed with the same cues and bed and swapped onto a copy of
the accepted video stream. A direct A/B comparison needs no retiming.

Usage: shuyu revoice <project> [--role ROLE] [--max-adjust N]
"""
import argparse
import asyncio
from datetime import datetime
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import uuid

from audio_state import file_hash, validate_mix_state
import film_clock
from mix import build_mix, write_report
from production import check_delivery, paths, write_json
from validation.render_check import check, probe, SYNC_TOLERANCE
from voice import synthesize, take_path
from voice_api import rate_percent
from voice_config import effective_rate
from voice_roles import credentials, read_env, resolve_role
from workspace import project_lock

FIT_TOLERANCE = 0.12
MIN_GAP = 0.05
MIN_RATE = -50
MAX_RATE = 100


def fitted_rate(rate, duration, goal):
    """Percent rate that moves `duration` toward `goal` within API limits."""
    if duration <= 0 or goal <= 0:
        raise ValueError('Voice duration and slot length must be positive')
    candidate = round(((1 + rate / 100) * duration / goal - 1) * 100)
    return max(MIN_RATE, min(MAX_RATE, candidate))


def rate_label(rate):
    return f'{rate:+d}%'


async def fit_line(line, config, cache, profile, env, goal, limit, max_adjust):
    """Synthesize one line, adjusting its rate until it fits the slot."""
    rate = rate_percent(effective_rate(line, config))
    attempts = []
    best = None
    tried = set()
    for _ in range(max_adjust + 1):
        settings = {**line, 'rate': rate_label(rate)}
        take = await synthesize(settings, config, cache, profile, env)
        duration = take['duration']
        attempts.append({'rate': settings['rate'], 'duration': duration})
        if duration <= limit and (best is None or abs(duration - goal) < abs(best[1]['duration'] - goal)):
            best = (settings, take)
        if duration <= limit and abs(duration - goal) <= FIT_TOLERANCE:
            break
        # Overshoot slightly when a take runs long; provider durations vary a little per call.
        target = goal if duration <= limit else goal - 0.04
        candidate = fitted_rate(rate, duration, target)
        if candidate == rate or candidate in tried:
            break
        tried.add(rate)
        rate = candidate
    if best is None:
        raise ValueError(f"{line['id']}: no rate between {MIN_RATE}% and +{MAX_RATE}% fits "
                         f"{goal:.2f}s (last {duration:.2f}s, limit {limit:.2f}s)")
    return best[0], best[1], attempts


def stage_film(film, stage, config, timings, lines):
    """Minimal film copy for mix validation; never mutates the source film."""
    stage.mkdir(parents=True)
    (stage / 'narration.json').write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding='utf-8')
    (stage / 'voice-timings.json').write_text(json.dumps(timings, ensure_ascii=False, indent=2), encoding='utf-8')
    for name in ('sound-cues.json', 'anchors.resolved.json', 'index.html'):
        if (film / name).is_file():
            shutil.copy2(film / name, stage / name)
    cues = json.loads((film / 'sound-cues.json').read_text(encoding='utf-8')) if (film / 'sound-cues.json').is_file() else []
    audio = stage / 'assets/audio'
    audio.mkdir(parents=True)
    if (film / 'assets/audio/bed.wav').is_file():
        shutil.copy2(film / 'assets/audio/bed.wav', audio / 'bed.wav')
    for name in sorted({f"{cue['sfx']}.mp3" for cue in cues}):
        source = film / 'assets/sfx' / name
        if not source.is_file():
            raise ValueError(f'Missing sound effect: assets/sfx/{name}')
        (stage / 'assets/sfx').mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, stage / 'assets/sfx' / name)
    for row in lines:
        for source_rel in (row['file'], str(Path(row['file']).with_suffix('.json'))):
            target = stage / source_rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(film / source_rel, target)
    return audio


def revoice(project, role=None, max_adjust=4):
    if type(max_adjust) is not int or not 1 <= max_adjust <= 8:
        raise ValueError('--max-adjust must be an integer from 1 to 8')
    files = paths(project)
    film, movie = files['source'], files['movie']
    accepted = check_delivery(project)
    report = film / 'assets/audio/mix-report.json'
    if not report.is_file() or not json.loads(report.read_text(encoding='utf-8')).get('inputs'):
        raise ValueError('A verified source mix with input hashes is required')
    validate_mix_state(film)
    config = json.loads((film / 'narration.json').read_text(encoding='utf-8'))
    base = json.loads((film / 'voice-timings.json').read_text(encoding='utf-8'))
    if not base.get('lines') or not config.get('lines'):
        raise ValueError('This film has no narration lines to re-voice')
    env = read_env()
    profile = resolve_role(config, role, env)
    if profile['provider'] == 'edge':
        raise ValueError('revoice needs an API narrator role; use sound/voice.py --role edge for the manuscript voice')
    credentials(profile, env)
    source_lines = config['lines']
    rows = base['lines']
    if [(r['id'], r['text']) for r in rows] != [(r['id'], r['text']) for r in source_lines]:
        raise ValueError('Narration and voice-timings disagree; regenerate voice and timing anchors')
    clock = film_clock.resolve(film)
    stream = next(s for s in probe(movie)['streams'] if s['codec_type'] == 'video')
    duration = float(stream['duration'])
    intro = accepted['measurements'].get('introSeconds')
    if intro is None:
        import intro as brand
        intro = 0 if abs(duration - clock['duration']) <= SYNC_TOLERANCE else brand.probe(brand.intro_file())['duration']
    offset = clock['mixOffset'] + intro
    if offset < 0 or abs(duration - clock['duration'] - intro) > SYNC_TOLERANCE:
        raise ValueError('Composition and delivered video clocks differ')

    cache = film / 'assets/voice'

    async def fit_all():
        done = []
        for index, (row, line) in enumerate(zip(rows, source_lines)):
            next_start = rows[index + 1]['start'] if index + 1 < len(rows) else base['duration']
            slot = round(row['end'] - row['start'], 3)
            limit = next_start - row['start'] - MIN_GAP
            if slot <= 0 or limit <= 0:
                raise ValueError(f"{row['id']}: invalid line slot")
            goal = min(slot, limit - 0.01)
            settings, take, attempts = await fit_line(line, config, cache, profile, env, goal, limit, max_adjust)
            done.append({'row': row, 'line': line, 'settings': settings, 'take': take,
                         'attempts': attempts, 'slot': slot, 'goal': goal, 'limit': limit})
            print(f"{row['id']}: {attempts[0]['rate']} -> {settings['rate']} "
                  f"{attempts[0]['duration']:.3f}s -> {take['duration']:.3f}s (slot {slot:.3f}s)", flush=True)
        return done

    fitted = asyncio.run(fit_all())

    config_variant = {**config, 'lines': [{**line, 'rate': item['settings']['rate']}
                                          for line, item in zip(source_lines, fitted)]}
    variant_rows = []
    for item in fitted:
        row, settings, take = item['row'], item['settings'], item['take']
        start = row['start']
        variant_rows.append({
            'id': row['id'], 'text': row['text'], 'rate': settings['rate'],
            'file': take_path(settings, config, cache, profile).relative_to(film).as_posix(),
            'start': start, 'end': round(start + take['duration'], 3),
            'words': [{**word, 'start': round(start + word['start'], 3), 'end': round(start + word['end'], 3)}
                      for word in take['words']]})
    timings = {'voice': profile['voice'], 'rate': base.get('rate', config.get('rate', '+0%')),
               'duration': base['duration'], 'lines': variant_rows, 'voiceProfile': profile}
    for a, b in zip(variant_rows, variant_rows[1:]):
        if a['end'] > b['start'] - MIN_GAP + 1e-6:
            raise ValueError(f"{a['id']}: fitted take overlaps the next line")

    identifier = datetime.now().strftime('%Y%m%d-%H%M%S') + '-' + uuid.uuid4().hex[:6]
    folder = movie.parent / 'versions' / (f'voice-{profile["role"]}-' + identifier)
    with TemporaryDirectory(dir=movie.parent, prefix='.revoice-') as tmp:
        stage = Path(tmp) / 'film'
        audio = stage_film(film, stage, config_variant, timings, variant_rows)
        mix = {}
        build_mix(stage, audio, mix)
        write_report(audio, mix)
        if abs(offset + mix['duration'] - duration) > SYNC_TOLERANCE:
            raise ValueError('Mix does not cover the body of the accepted film')
        target = Path(tmp) / movie.name
        digest = replace_soundtrack(movie, audio / 'final-mix.wav', target, offset, duration)
        errors, summary = check(target, stage, intro_seconds=intro,
                                expected_fps=accepted['measurements'].get('fps'))
        if errors or not summary.get('audio'):
            raise ValueError('Voice variant failed measurement: ' + ' / '.join(errors))
        if file_hash(movie) != accepted['video']['sha256']:
            raise ValueError('Delivery changed during revoice')
        result = {'project': project, 'role': profile['role'], 'profile': profile,
                  'video': movie.name, 'source': accepted['video'], 'offset': offset,
                  'introSeconds': intro, 'pictureSha256': digest,
                  'videoSha256': file_hash(target), 'measurements': summary, 'mix': mix,
                  'lines': [{'id': item['row']['id'], 'start': item['row']['start'],
                             'end': round(item['row']['start'] + item['take']['duration'], 3),
                             'slotSeconds': item['slot'], 'sourceRate': item['row'].get('rate'),
                             'rate': item['settings']['rate'], 'duration': item['take']['duration'],
                             'attempts': item['attempts']} for item in fitted]}
        package = Path(tmp) / 'version'
        package.mkdir()
        target.replace(package / movie.name)
        write_json(package / 'voice-version.json', result)
        folder.parent.mkdir(exist_ok=True)
        package.rename(folder)
    return folder / movie.name


def replace_soundtrack(movie, mix, target, offset, duration):
    """Keep the original video packets and any audio preceding the body mix."""
    prefix = (f'[0:a]atrim=end={offset},asetpts=PTS-STARTPTS,aresample=48000[pre];'
              '[pre][1:a]concat=n=2:v=0:a=1,' if offset else '[1:a]')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(movie), '-i', str(mix),
                    '-filter_complex', prefix + f'apad,atrim=end={duration}[out]',
                    '-map', '0:v:0', '-map', '[out]', '-c:v', 'copy', '-c:a', 'aac',
                    '-b:a', '256k', '-movflags', '+faststart', str(target)], check=True)
    digest = video_hash(movie)
    if video_hash(target) != digest:
        raise ValueError('Remux changed the video stream')
    return digest


def video_hash(path):
    return subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:v:0',
                                    '-c:v', 'copy', '-f', 'hash', '-hash', 'sha256', '-'],
                                   encoding='utf-8').strip()


def main(argv):
    parser = argparse.ArgumentParser(prog='shuyu revoice', description=__doc__)
    parser.add_argument('project')
    parser.add_argument('--role', help='API narrator role from sound/voice.py --list-roles; defaults to SHUYU_VOICE_ROLE')
    parser.add_argument('--max-adjust', type=int, default=4, help='rate-fitting synthesis attempts per line (1-8)')
    args = parser.parse_args(argv)
    with project_lock(paths(args.project)['delivery'].parent):
        print(revoice(args.project, args.role, args.max_adjust))
    return 0
