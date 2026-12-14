"""Check a rendered MP4: streams, size, frame rate, audio/video sync and encoded loudness.

Usage: python scripts/validation/render_check.py <video.mp4> [--project <dir>] [--report <report.json>]

With --project, audio is required when the project has assets/audio/final-mix.wav
or an <audio> element, the canvas size comes from the root composition, and a
project mastered by sound/mix.py must keep the encoded loudness in its range.
Measures the file only; lip sync and narration timing still need a viewing.
"""
import argparse
from fractions import Fraction
import json
from pathlib import Path
from html.parser import HTMLParser
import math
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'sound'))
from mix import loudness, validate_loudness  # noqa: E402
from audio_state import validate_mix_state  # noqa: E402

WIDTH, HEIGHT = 1920, 1080
# Container durations differ by up to one AAC frame (~21 ms) plus one video frame.
SYNC_TOLERANCE = 0.08


def probe(path):
    out = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries',
                                   'stream=codec_type,width,height,avg_frame_rate,duration:format=duration',
                                   '-of', 'json', str(path)], encoding='utf-8')
    return json.loads(out)


def expects_audio(project):
    if (project / 'assets/audio/final-mix.wav').is_file():
        return True
    index = project / 'index.html'
    return index.is_file() and '<audio' in index.read_text(encoding='utf-8')


class RootComposition(HTMLParser):
    def __init__(self):
        super().__init__()
        self.attrs = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if not self.attrs and attrs.get('data-composition-id') and 'data-composition-src' not in attrs:
            self.attrs = attrs


def frame_rate(value):
    try:
        return float(Fraction(value))
    except (ValueError, TypeError, ZeroDivisionError) as exc:
        raise ValueError(f'Invalid frame rate: {value}') from exc


def composition(project):
    """Use the actual root, including project-specific IDs and built-in prologues."""
    parser = RootComposition()
    if project and (project / 'index.html').is_file():
        parser.feed((project / 'index.html').read_text(encoding='utf-8'))
    attrs = parser.attrs
    size = int(attrs.get('data-width', WIDTH)), int(attrs.get('data-height', HEIGHT))
    fps = frame_rate(attrs.get('data-fps', 30))
    duration = float(attrs['data-duration']) if 'data-duration' in attrs else None
    if not math.isfinite(fps) or fps <= 0 or (duration is not None and
                                            (not math.isfinite(duration) or duration <= 0)):
        raise ValueError('Invalid composition frame rate or duration')
    return size, fps, duration


def check(video, project=None, size=None, *, intro_seconds=0, expected_fps=None):
    canvas, fps, duration = composition(project)
    size = size or canvas
    if expected_fps is not None:
        fps = expected_fps
    if not math.isfinite(intro_seconds) or intro_seconds < 0 or not math.isfinite(fps) or fps <= 0:
        raise ValueError('Invalid intro duration or frame rate')
    errors, data = [], probe(video)
    if project is not None:
        try:
            validate_mix_state(project)
        except (OSError, ValueError, KeyError) as exc:
            errors.append(f'mix state: {exc}')
    streams = data.get('streams', [])
    videos = [s for s in streams if s['codec_type'] == 'video']
    audios = [s for s in streams if s['codec_type'] == 'audio']
    summary = {'duration': float(data['format']['duration'])}
    if len(videos) != 1:
        return [f'expected one video stream, found {len(videos)}'], summary
    v = videos[0]
    num, den = (int(x) for x in v['avg_frame_rate'].split('/'))
    summary.update(width=v['width'], height=v['height'], fps=round(num / den, 3) if den else 0,
                   videoDuration=float(v.get('duration', summary['duration'])), audio=bool(audios))
    if project is not None or expected_fps is not None:
        summary.update(expectedFps=fps, introSeconds=intro_seconds)
        if abs(summary['fps'] - fps) > 0.001:
            errors.append(f"frame rate {summary['fps']} fps, expected {fps:g} fps")
    if duration is not None:
        expected = duration + intro_seconds
        summary['expectedDuration'] = expected
        if abs(summary['videoDuration'] - expected) > SYNC_TOLERANCE:
            errors.append(f"video duration {summary['videoDuration']:.3f}s, expected {expected:.3f}s")
    if (v['width'], v['height']) != tuple(size):
        errors.append(f"resolution {v['width']}x{v['height']}, expected {size[0]}x{size[1]}")
    if project is not None and expects_audio(project) and not audios:
        errors.append('project has a soundtrack but the render has no audio stream')
    if audios:
        a = float(audios[0].get('duration', summary['duration']))
        summary['audioDuration'] = a
        if abs(a - summary['videoDuration']) > SYNC_TOLERANCE:
            errors.append(f"audio {a:.3f}s and video {summary['videoDuration']:.3f}s differ by more than {SYNC_TOLERANCE}s")
        measured = loudness(video)
        summary['loudness'] = measured
        failures = [f'encoded audio: {f}' for f in validate_loudness(measured)['failures']]
        # The delivery range is for masters made by sound/mix.py; stings and
        # inserts are levelled by the film that uses them.
        mastered = project is not None and (project / 'assets/audio/mix-report.json').is_file()
        if mastered:
            errors += failures
        else:
            summary['warnings'] = failures
    return errors, summary


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    parser.add_argument('--project', type=Path)
    parser.add_argument('--report', type=Path)
    parser.add_argument('--intro-seconds', type=float, default=0)
    parser.add_argument('--fps', type=frame_rate)
    args = parser.parse_args(argv)
    try:
        errors, summary = check(args.video, args.project, intro_seconds=args.intro_seconds, expected_fps=args.fps)
    except (OSError, ValueError, KeyError, RuntimeError, subprocess.SubprocessError) as exc:
        errors, summary = [str(exc)], {}
    video = args.video.resolve()
    root = Path(__file__).resolve().parents[2]
    shown = video.relative_to(root).as_posix() if video.is_relative_to(root) else video.name
    report = {'ok': not errors, 'kind': 'render', 'video': shown, 'errors': errors, **summary,
              'scope': 'File measurements only; watch the film for lip sync, timing and picture defects.'}
    content = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(content + '\n', encoding='utf-8')
    print(content)
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(main())
