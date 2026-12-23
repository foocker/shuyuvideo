"""Isolated checks on generated tones. No user media, accounts or model calls."""
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest

import numpy as np
import soundfile as sf

import bridge
import phrasing
import voice_edit


class VoiceJoinTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.rate = 48000
        self.pcm = np.zeros(2*self.rate, dtype=np.float32)
        self.words = []
        for text, a, b in [('总曲', .1, .6), ('率', .8, .99), ('是', .99, 1.2), ('而', 1.6, 1.8)]:
            i, j = round(a*self.rate), round(b*self.rate)
            self.pcm[i:j] = .15*np.sin(2*np.pi*200*np.arange(j-i)/self.rate)
            self.words.append(dict(text=text, start=a, end=b))

    def test_join_keeps_duration_next_phrase_and_closes_only_selected_gap(self):
        for ms in (0, 25, 115):
            y, words, change = phrasing.join(self.pcm, self.words, 0, self.rate, ms)
            self.assertEqual(change['quietMs'], 200)
            self.assertEqual(len(y), len(self.pcm))
            np.testing.assert_array_equal(y[72000:], self.pcm[72000:])
            np.testing.assert_array_equal(y[:26000], self.pcm[:26000])
            self.assertEqual(words[-1], self.words[-1])
            self.assertAlmostEqual(words[1]['start']-words[0]['end'], ms/1000, delta=.0011)
            self.assertLess(np.abs(np.diff(y[26000:42000])).max(), .02)
            self.assertEqual(self.words[1]['start'], .8)

    def test_bad_indices_and_voiced_regions_are_rejected(self):
        for i, ms in [(-1, 0), (True, 0), (5, 0), (1, 0), (0, 201), (0, -5), (0, '0')]:
            with self.assertRaises(ValueError):
                phrasing.join(self.pcm, self.words, i, self.rate, ms)
        with self.assertRaises(ValueError):
            phrasing.join(self.pcm[:57600], self.words[:3], 0, self.rate)

    def test_preview_is_local_and_stale_requests_fail(self):
        file = self.root/'take.wav'
        sf.write(file, self.pcm, self.rate)
        original = file.read_bytes()
        track = dict(id='last', start=3, path=file, words=[
            dict(w, start=w['start']+3, end=w['end']+3) for w in self.words])
        board = SimpleNamespace(seed=dict(basis='a'), tracks=[track])
        req = dict(source='a', cue='last', op='voice-pauses')
        items = voice_edit.run(req, board, self.root, self.root)
        self.assertEqual(items[0]['ms'], 200)
        req.update(op='voice-preview', index=0, keep=0)
        result = voice_edit.run(req, board, self.root, self.root)
        self.assertNotEqual(result['before'], result['after'])
        self.assertEqual(file.read_bytes(), original)
        with self.assertRaises(ValueError):
            voice_edit.run(dict(req, source='changed'), board, self.root, self.root)

    def test_edit_is_not_reused_after_the_original_changes(self):
        file = self.root/'take.mp3'
        path = self.root/'phrasing/take.wav'
        path.parent.mkdir()
        sf.write(path, self.pcm, self.rate)
        meta = dict(fingerprint='one', text='总曲率', duration=2, audioSha256='orig')
        edited = dict(meta, edit=dict(original='orig'), audioSha256=hashlib.sha256(path.read_bytes()).hexdigest())
        path.with_suffix('.json').write_text(json.dumps(edited))
        self.assertEqual(phrasing.selected_take(file, meta)[0], path)
        self.assertEqual(phrasing.selected_take(file, dict(meta, audioSha256='new'))[0], file)
        path.write_bytes(b'changed')
        with self.assertRaises(ValueError):
            phrasing.selected_take(file, meta)
