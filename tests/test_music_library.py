"""Offline tests for the public reader, with disposable synthetic catalog entries."""
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import music_library
import shuyu


class MusicLibraryTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.library = self.root / 'sound/library'
        self.library.mkdir(parents=True)
        self.rows = []
        for key in ('candidate', 'short', 'full'):
            path = self.library / (key + '.flac')
            path.write_bytes(key.encode())
            self.rows.append(dict(id=key, path=path.name, title='示例', use='主题甲 · 候选',
                                  sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        self.write('index.json', {'music': self.rows})

    def write(self, name, data):
        (self.library / name).write_text(json.dumps(data), encoding='utf-8')

    def approve(self, *indexes):
        self.write('music-defaults.json', {'defaults': [
            dict(id=self.rows[i]['id'], sha256=self.rows[i]['sha256'], topics=['主题甲', 'A story'])
            for i in indexes]})

    def test_new_user_has_no_defaults_even_for_an_exact_search(self):
        result = music_library.query(self.library, topic='主题甲')
        self.assertIsNone(result['defaultId'])
        self.assertEqual(len(result['tracks']), 3)
        self.assertTrue(all(t['requiresConfirmation'] for t in result['tracks']))
        self.assertFalse((self.library / 'music-defaults.json').exists())
        empty = self.root / 'empty'
        self.assertEqual(music_library.query(empty)['reason'], 'library_missing')
        self.assertFalse(empty.exists())

    def test_only_confirmed_version_and_scope(self):
        self.approve(1)
        def query(**args):
            return music_library.query(self.library, **args)

        result = query(topic='主题甲')
        self.assertEqual(result['defaultId'], 'short')
        self.assertEqual([t['requiresConfirmation'] for t in result['tracks']], [False, True, True])
        self.assertEqual(query(topic='a STORY')['defaultId'], 'short')
        for criteria in ({}, {'topic': '主题'}, {'topic': '非主题甲'}, {'track_id': 'short'},
                         {'track_id': 'full', 'topic': '主题甲'}):
            with self.subTest(criteria=criteria):
                result = query(**criteria)
                self.assertTrue(result['requiresConfirmation'])
                self.assertIsNone(result['defaultId'])
        tracks = query(topic='主题甲', track_id='short')['tracks']
        self.assertEqual([r['id'] for r in tracks], ['short'])
        self.assertTrue(Path(tracks[0]['path']).is_absolute())

    def test_conflicting_missing_or_replaced_music_never_falls_back(self):
        self.approve(0, 1)
        def check(reason):
            result = music_library.query(self.library, topic='主题甲')
            self.assertEqual(result['reason'], reason)
            self.assertIsNone(result['defaultId'])
            self.assertTrue(all(t['requiresConfirmation'] for t in result['tracks']))
        check('ambiguous_default')
        self.approve(1)
        path = self.library / 'short.flac'
        path.write_bytes(b'changed')
        self.rows[1]['sha256'] = hashlib.sha256(path.read_bytes()).hexdigest()
        self.write('index.json', {'music': self.rows})
        check('checksum_mismatch')
        path.unlink()
        check('default_unavailable')

    def test_other_workspace_and_outside_paths(self):
        self.approve(2)
        (self.library.parent / 'outside.flac').touch()
        self.rows += [{'id': 'escaped', 'path': '../outside.flac'}, {'id': 'doc', 'path': 'index.json'}]
        self.write('index.json', {'music': self.rows})
        result = music_library.query(self.library, topic='主题甲')
        self.assertEqual(result['defaultId'], 'full')
        self.assertEqual(len(music_library.query(self.library)['tracks']), 3)

    def test_broken_policy_returns_machine_readable_failure(self):
        self.write('music-defaults.json', {'bad': True})
        with patch.object(music_library, 'ROOT', self.root), contextlib.redirect_stdout(io.StringIO()) as buf:
            code = music_library.main(['--topic', '主题甲'])
        self.assertEqual(code, 1)
        self.assertTrue(json.loads(buf.getvalue())['requiresConfirmation'])

    def test_public_command_reads_only_the_requested_version(self):
        self.approve(1)
        with (patch.object(music_library, 'ROOT', self.root),
              patch.object(shuyu, 'python_path', return_value=self.root / 'none'),
              contextlib.redirect_stdout(io.StringIO()) as buf):
            code = shuyu.main(['music', '--topic', '主题甲', '--id', 'full'])
        self.assertEqual(code, 0)
        result = json.loads(buf.getvalue())
        self.assertEqual([t['id'] for t in result['tracks']], ['full'])
        self.assertTrue(result['requiresConfirmation'])


if __name__ == '__main__':
    unittest.main()
