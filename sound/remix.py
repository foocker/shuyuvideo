"""Make a full music variant without re-encoding the accepted video stream."""
import argparse
from datetime import datetime
import json
import math
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import uuid

from audio_state import file_hash, validate_mix_state
import film_clock
from mix import build_mix
from production import check_delivery, paths, write_json
from validation.render_check import check, probe, SYNC_TOLERANCE
from workspace import project_lock


def video_hash(path):
    return subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-map', '0:v:0',
                                    '-c:v', 'copy', '-f', 'hash', '-hash', 'sha256', '-'],
                                   encoding='utf-8').strip()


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


def remix(project, music, gain=None):
    if not music.is_file() or (gain is not None and (not math.isfinite(gain) or gain < 0)):
        raise ValueError('Expected a local music file and nonnegative linear gain')
    files = paths(project)
    film, movie = files['source'], files['movie']
    accepted = check_delivery(project)
    report = film / 'assets/audio/mix-report.json'
    if not report.is_file() or not json.loads(report.read_text(encoding='utf-8')).get('inputs'):
        raise ValueError('A verified source mix with input hashes is required')
    validate_mix_state(film)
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
    identifier = datetime.now().strftime('%Y%m%d-%H%M%S') + '-' + uuid.uuid4().hex[:6]
    folder = movie.parent / 'versions' / ('music-' + identifier)
    with TemporaryDirectory(dir=movie.parent, prefix='.remix-') as tmp:
        stage = Path(tmp)
        mix = {}
        build_mix(film, stage, mix, music=music, music_gain=gain)
        if abs(offset + mix['duration'] - duration) > SYNC_TOLERANCE:
            raise ValueError('Mix does not cover the body of the accepted film')
        target = stage / movie.name
        digest = replace_soundtrack(movie, stage/'final-mix.wav', target, offset, duration)
        errors, summary = check(target, film, intro_seconds=intro,
                                expected_fps=accepted['measurements'].get('fps'))
        if errors or not summary.get('audio'):
            raise ValueError('Music variant failed measurement: ' + ' / '.join(errors))
        if file_hash(movie) != accepted['video']['sha256']:
            raise ValueError('Delivery changed during remix')
        result = {'project': project, 'video': movie.name, 'source': accepted['video'],
                  'music': music.name, 'offset': offset, 'pictureSha256': digest,
                  'videoSha256': file_hash(target), 'measurements': summary, 'mix': mix}
        package = stage / 'version'
        package.mkdir()
        target.replace(package / movie.name)
        write_json(package / 'remix.json', result)
        folder.parent.mkdir(exist_ok=True)
        package.rename(folder)
    return folder / movie.name


def main(argv):
    parser = argparse.ArgumentParser(prog='shuyu remix', description=__doc__)
    parser.add_argument('project')
    parser.add_argument('music', type=Path)
    parser.add_argument('--gain', type=float, help='Linear volume, defaults to the narration bedGain')
    args = parser.parse_args(argv)
    with project_lock(paths(args.project)['delivery'].parent):
        print(remix(args.project, args.music.resolve(), args.gain))
    return 0
