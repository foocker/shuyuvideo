import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'sound'), str(ROOT / 'scripts'), str(ROOT / 'cover')]
from audio_state import file_hash, validate_mix_state  # noqa: E402
from voice_config import voice_fingerprint  # noqa: E402
import revoice  # noqa: E402
import voice  # noqa: E402

ENV = {'DASHSCOPE_API_KEY': 'test-key', 'QWEN_WORKSPACE_ID': 'ws-abc123'}


def take_file(folder, line, config, profile, duration, frequency):
    if profile and profile['provider'] != 'edge':
        dest = voice.take_path(line, config, folder, profile)
    else:
        dest = folder / 'assets/voice' / f"{line['id']}.wav"
    dest.parent.mkdir(parents=True, exist_ok=True)
    samples = round(duration * 24000)
    t = np.arange(samples) / 24000
    sf.write(dest, (0.1 * np.sin(2 * np.pi * frequency * t)).astype(np.float32), 24000, subtype='PCM_16')
    record = {'id': line['id'], 'text': line['text'], 'rate': voice.effective_rate(line, config),
              'fingerprint': voice_fingerprint(line, config, profile), 'duration': duration,
              'words': [{'text': line['text'][:2], 'start': 0.05, 'end': round(duration - 0.05, 3)}],
              'audioSha256': hashlib.sha256(dest.read_bytes()).hexdigest()}
    if profile and profile['provider'] != 'edge':
        record['voiceProfile'] = profile
    dest.with_suffix('.json').write_text(json.dumps(record, ensure_ascii=False), encoding='utf-8')
    return record, dest


class RateFitTests(unittest.TestCase):
    def test_rate_moves_duration_toward_slot_within_api_limits(self):
        self.assertEqual(revoice.fitted_rate(3, 2.524, 2.0), 30)
        self.assertEqual(revoice.fitted_rate(7, 3.29, 3.94), -11)
        self.assertEqual(revoice.fitted_rate(100, 10, 1), 100)
        self.assertEqual(revoice.fitted_rate(-50, 1, 10), -50)


@unittest.skipUnless(shutil.which('ffmpeg'), 'FFmpeg is required for real audio regression tests')
class RevoiceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='shuyu-revoice-test-')
        self.addCleanup(self.temp.cleanup)
        self.film = Path(self.temp.name)
        (self.film / 'assets/audio').mkdir(parents=True)
        (self.film / 'assets/voice').mkdir(parents=True)
        self.config = {'voice': 'zh-CN-YunxiNeural', 'rate': '+3%', 'gap': 0.1, 'tail': 0.5, 'bedGain': 0.2,
                       'lines': [{'id': 'a', 'text': '第一句话。'}, {'id': 'b', 'text': '第二句话。'}]}
        (self.film / 'narration.json').write_text(json.dumps(self.config, ensure_ascii=False), encoding='utf-8')
        rows = []
        for line, duration, start, freq in zip(self.config['lines'], (2.0, 1.5), (0.3, 2.4), (330, 550)):
            record, _ = take_file(self.film, line, self.config, None, duration, freq)
            rows.append({'id': line['id'], 'text': line['text'], 'rate': '+3%', 'file': f"assets/voice/{line['id']}.wav",
                         'start': start, 'end': round(start + duration, 3),
                         'words': [{**w, 'start': round(start + w['start'], 3), 'end': round(start + w['end'], 3)}
                                   for w in record['words']]})
        timings = {'voice': 'zh-CN-YunxiNeural', 'rate': '+3%', 'duration': 4.4, 'lines': rows}
        (self.film / 'voice-timings.json').write_text(json.dumps(timings, ensure_ascii=False), encoding='utf-8')
        t = np.arange(round(4.4 * 48000)) / 48000
        sf.write(self.film / 'assets/audio/bed.wav',
                 np.column_stack([0.05 * np.sin(2 * np.pi * 220 * t)] * 2).astype(np.float32), 48000, subtype='FLOAT')
        run = subprocess.run([sys.executable, str(ROOT / 'sound/mix.py'), str(self.film)],
                             capture_output=True, text=True, encoding='utf-8', timeout=60)
        self.assertEqual(run.returncode, 0, run.stderr)
        (self.film / 'index.html').write_text(
            '<div data-composition-id="main" data-duration="4.4" data-width="160" data-height="90" data-fps="30"></div>',
            encoding='utf-8')
        self.movie = self.film / 'film.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=s=160x90:r=30:d=4.4',
                        '-i', str(self.film / 'assets/audio/final-mix.wav'), '-c:v', 'libx264', '-c:a', 'aac',
                        str(self.movie)], check=True)
        self.default_timings = file_hash(self.film / 'voice-timings.json')

    def fake_synthesize(self, calls):
        async def synthesize(settings, config, folder, profile, env):
            rate = int(settings['rate'].rstrip('%'))
            base = {'a': 2.6, 'b': 1.2}[settings['id']]
            duration = round(base * 100 / (100 + rate), 3)
            calls.append((settings['id'], settings['rate'], duration))
            record, _ = take_file(folder, settings, config, profile, duration, 440 if settings['id'] == 'a' else 660)
            return record
        return synthesize

    def test_variant_fits_each_line_and_keeps_accepted_delivery(self):
        expected = file_hash(self.movie)
        delivery = {'video': {'sha256': expected}, 'measurements': {'introSeconds': 0, 'fps': 30}}
        calls = []
        with patch.object(revoice, 'paths', return_value={'source': self.film, 'movie': self.movie}), \
             patch.object(revoice, 'check_delivery', return_value=delivery), \
             patch.object(revoice, 'read_env', return_value=ENV), \
             patch.object(revoice, 'synthesize', side_effect=self.fake_synthesize(calls)):
            result = revoice.revoice('test', 'qwen-xunan')
        self.assertEqual(file_hash(self.movie), expected)
        self.assertEqual(file_hash(self.film / 'voice-timings.json'), self.default_timings)
        self.assertTrue(result.parent.name.startswith('voice-qwen-xunan-'))
        self.assertTrue(result.is_file())
        self.assertEqual(revoice.video_hash(self.movie), revoice.video_hash(result))
        report = json.loads((result.parent / 'voice-version.json').read_text(encoding='utf-8'))
        self.assertEqual(report['role'], 'qwen-xunan')
        self.assertTrue(list((self.film / 'assets/voice/roles/qwen-xunan').rglob('*.wav')))
        self.assertFalse((self.film / 'roles').exists())
        self.assertEqual([row['rate'] for row in report['lines']], ['+33%', '-20%'])
        self.assertEqual([row['duration'] for row in report['lines']], [1.955, 1.5])
        self.assertEqual([(call[0], call[1]) for call in calls], [('a', '+3%'), ('a', '+33%'), ('b', '+3%'), ('b', '-20%')])
        self.assertTrue(report['measurements']['audio'])
        self.assertEqual(report['mix']['status'], 'passed')
        validate_mix_state(self.film)

    def test_default_edge_role_is_rejected(self):
        delivery = {'video': {'sha256': file_hash(self.movie)}, 'measurements': {'introSeconds': 0, 'fps': 30}}
        with patch.object(revoice, 'paths', return_value={'source': self.film, 'movie': self.movie}), \
             patch.object(revoice, 'check_delivery', return_value=delivery), \
             patch.object(revoice, 'read_env', return_value=ENV):
            with self.assertRaisesRegex(ValueError, 'API narrator role'):
                revoice.revoice('test', 'default')

    def test_unfit_line_reports_the_slot(self):
        delivery = {'video': {'sha256': file_hash(self.movie)}, 'measurements': {'introSeconds': 0, 'fps': 30}}

        async def too_long(settings, config, folder, profile, env):
            record, _ = take_file(folder, settings, config, profile, 9.0, 440)
            return record

        with patch.object(revoice, 'paths', return_value={'source': self.film, 'movie': self.movie}), \
             patch.object(revoice, 'check_delivery', return_value=delivery), \
             patch.object(revoice, 'read_env', return_value=ENV), \
             patch.object(revoice, 'synthesize', side_effect=too_long):
            with self.assertRaisesRegex(ValueError, 'no rate between -50% and \\+100% fits'):
                revoice.revoice('test', 'qwen-xunan', max_adjust=2)


if __name__ == '__main__':
    unittest.main()
