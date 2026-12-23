from pathlib import Path
import json
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import film_clock


class FilmClockTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        (self.base / 'index.html').write_text(
            '<div data-composition-id="main" data-duration="10">'
            '<audio src="assets/audio/final-mix.wav" data-start="3"></audio>'
            '<div data-composition-id="guide" data-composition-src="guide.html" data-start="0"></div></div>')
        self.plan = dict(schema='shuyu-timeline/v1', fps=30, durationFrames=300, shots=[
            dict(id='hook', subject='a', action='enter', startFrame=0, endFrame=90),
            dict(id='turn', subject='b', action='turn', startFrame=90, endFrame=300)])
        self.write('timeline', self.plan)

    def write(self, name, data):
        (self.base / (name + '.json')).write_text(json.dumps(data))

    def test_line_across_scene_boundary_and_point_events(self):
        self.write('voice-timings', {'lines': [{'start': 0, 'end': 2}]})
        self.write('guide-cues', [{'at': 1}])
        self.write('sound-cues', [{'anchor': 'arrival', 'offset': -.5}])
        self.write('anchors.resolved', {'arrival': .5})
        self.write('captions', [{'start': -.5, 'end': 1}])
        clock = film_clock.resolve(self.base)
        self.assertEqual(clock['mixOffset'], 3)
        self.assertEqual(clock['shots'][0]['events'], dict(voice=[], captions=[0], guide=[0], sound=[]))
        self.assertEqual(clock['shots'][1]['events'], dict(voice=[0], captions=[0], guide=[], sound=[0]))
        self.assertEqual(film_clock.select(clock, '02', 1), (2, 10))
        self.assertEqual(film_clock.select(clock, 'hook', 1), (0, 4))
        with self.assertRaisesRegex(ValueError, 'Unknown scene'):
            film_clock.select(clock, '3')

    def test_legacy_caption_tuples_use_the_same_audio_offset(self):
        self.write('captions', [[.25, 1.5, '纸带']])
        clock = film_clock.resolve(self.base)
        self.assertEqual(clock['tracks']['captions'], [dict(start=3.25, end=4.5, text='纸带')])
        self.write('captions', [[1, 2]])
        with self.assertRaisesRegex(ValueError, 'caption tuple'):
            film_clock.resolve(self.base)

    def test_leading_padding_does_not_duplicate_the_next_sentence(self):
        self.write('voice-timings', {'lines': [
            {'start': -.012, 'end': 1.7, 'words': [{'start': .084, 'end': 1.13}]},
            {'start': -1.2, 'end': .8, 'words': [{'start': -.62, 'end': .18}]},
        ]})
        clock = film_clock.resolve(self.base)
        first, second = clock['shots']
        self.assertEqual(first['events']['voice'], [1])
        self.assertEqual(second['events']['voice'], [0, 1])
        row = clock['tracks']['voice'][0]
        self.assertEqual((row['start'], row['spokenStart'], row['spokenEnd'], row['end']),
                         (2.988, 3.084, 4.13, 4.7))
        self.assertTrue(film_clock.speech_overlaps(
            {'start': 0, 'end': 1.6, 'words': [{'text':'旧稿'}]}, .8, 1.4))

    def test_incomplete_timeline_and_missing_anchors_fail(self):
        self.write('sound-cues', [{'anchor': 'missing'}])
        with self.assertRaisesRegex(ValueError, 'Unresolved'):
            film_clock.resolve(self.base)
        self.plan['shots'][1]['startFrame'] = 92
        self.write('timeline', self.plan)
        with self.assertRaisesRegex(ValueError, 'uncovered'):
            film_clock.resolve(self.base)

    def test_html_and_legacy_scene_fallbacks(self):
        (self.base / 'timeline.json').unlink()
        clock = film_clock.resolve(self.base)
        self.assertEqual(film_clock.select(clock, 'main'), (0, 10))
        self.write('scene-timings', [{'id': 'demo', 'start': 4, 'duration': 2}])
        self.assertEqual(film_clock.select(film_clock.resolve(self.base), 'demo'), (4, 6))

    def test_geometry_is_continuous_and_reversible(self):
        subprocess.run(['node', 'tests/geometry_runtime.cjs'], cwd=ROOT, check=True)
