import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import workspace
import font_assets
import shuyu
import build_sync


class WorkspaceTests(unittest.TestCase):
    def test_lock_serializes_same_project_only_and_releases_on_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            a, b = Path(tmp) / 'a', Path(tmp) / 'b'
            with self.assertRaisesRegex(ValueError, 'busy'):
                with workspace.project_lock(a), workspace.project_lock(b), workspace.project_lock(a):
                    self.fail('lock acquired twice')
            with workspace.project_lock(a):
                self.assertTrue(a.exists())

    def test_incremental_sync_checks_both_copies_and_can_reverify(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, target = Path(tmp) / 'film', Path(tmp) / 'project'
            source.mkdir()
            (source / 'index.html').write_bytes(b'old')
            wave = source / 'bed.wav'
            wave.write_bytes(b'a' * build_sync.LARGE_FILE)
            def sync(**options):
                return build_sync.sync_sources(source, target, 'demo', **options)
            self.assertEqual(sync()['copied'], 2)
            with patch.object(build_sync.shutil, 'copy2', side_effect=AssertionError):
                self.assertEqual(sync()['reused'], 2)
            (source / 'index.html').write_bytes(b'new')
            self.assertEqual(sync()['copied'], 1)
            (target / 'bed.wav').write_bytes(b'short')
            self.assertEqual(sync()['copied'], 1)
            self.assertEqual((target / 'bed.wav').read_bytes(), wave.read_bytes())
            with patch.object(build_sync, 'identical', wraps=build_sync.identical) as compare:
                self.assertEqual(sync(verify=True)['reused'], 2)
                self.assertEqual(compare.call_count, 2)
            wave.write_bytes(b'changed')
            self.assertEqual(sync()['copied'], 1)
            self.assertEqual((target / 'bed.wav').read_bytes(), b'changed')

    def test_source_disappearing_does_not_prune_previous_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, target = Path(tmp) / 'film', Path(tmp) / 'project'
            source.mkdir()
            (source / 'index.html').write_bytes(b'previous')
            build_sync.sync_sources(source, target, 'demo')
            source.rename(Path(tmp) / 'moved')
            with self.assertRaises(FileNotFoundError):
                build_sync.sync_sources(source, target, 'demo')
            self.assertEqual((target / 'index.html').read_bytes(), b'previous')

    def test_draft_range_cannot_overwrite_a_delivery(self):
        import intro
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            movie = root / 'accepted.mp4'
            movie.write_bytes(b'accepted')
            (root / 'index.html').write_text('<div data-composition-id="main" data-duration="10"></div>')
            def render(command, **kwargs):
                self.assertEqual(command[command.index('--start') + 1], '2.5')
                self.assertEqual(command[command.index('--end') + 1], '5.0')
                Path(command[command.index('--output') + 1]).write_bytes(b'clip')
            with patch.object(shuyu, 'output_dir', return_value=root), \
                 patch.object(shuyu, 'invoke', side_effect=render), \
                 patch.object(intro, 'probe', return_value={'duration': 2.5, 'audio': False, 'fps': 24}):
                shuyu.draft('demo', root, ['render'], ['--range', '2.5:5'])
            self.assertEqual(movie.read_bytes(), b'accepted')
            self.assertEqual((root / 'demo-2.500-5.000-24fps.mp4').read_bytes(), b'clip')
            with self.assertRaisesRegex(ValueError, 'partial render'):
                shuyu.build_command('render', 'demo', {}, ['--start=3'])

    def test_status_distinguishes_missing_and_invalid_and_writes_nothing(self):
        import project_status
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            data = workspace.config()
            data['projects'] = {'demo': {'source': 'films/demo'}}
            source = base / 'films/demo'
            source.mkdir(parents=True)
            (source / 'voice-timings.json').write_text('{')
            with patch.object(workspace, 'ROOT', base), patch.object(workspace, 'config', return_value=data), \
                 patch.object(project_status.cover, 'ROOT', base):
                status = project_status.inspect_project('demo')
            self.assertEqual(status['errors'], ['clock'])
            self.assertEqual(status['checks']['delivery']['status'], 'absent')
            self.assertFalse((base / 'output').exists())

    def test_prepare_does_not_copy_dotenv_secrets(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source, dest = root / 'film', root / 'project'
            source.mkdir()
            dest.mkdir()
            (source / 'index.html').write_text('<html></html>')
            (source / '.env').write_text('API_KEY=local-secret')
            (source / '.env.local').write_text('API_KEY=another-secret')
            with patch.object(shuyu, 'ROOT', root), \
                    patch.object(shuyu, 'project_config', return_value={'source': 'film'}), \
                    patch.object(shuyu, 'inside', side_effect=lambda name: root / name), \
                    patch.object(shuyu, 'output_dir', return_value=dest), \
                    patch.object(shuyu, 'check_if_managed'), patch.object(shuyu, 'check_prepared'), \
                    patch.object(shuyu, 'invoke'):
                shuyu.prepare_project('test')
            self.assertTrue((dest / 'index.html').exists())
            self.assertFalse((dest / '.env').exists())
            self.assertFalse((dest / '.env.local').exists())
            self.assertNotIn('.env', (dest / shuyu.SOURCE_MANIFEST).read_text())

    def test_project_outputs_are_independent_of_working_directory(self):
        path = workspace.output_dir('test-film', 'math', 'run-1')
        self.assertEqual(path, ROOT / 'output/test-film/math/run-1')
        for project in ('../motion', 'C:/elsewhere', ''):
            with self.assertRaises(ValueError):
                workspace.output_dir(project)
        with self.assertRaises(ValueError):
            workspace.output_dir('test-film', '..', '..', 'outside')

    def test_registered_versions_override_the_common_default(self):
        self.assertEqual(workspace.config()['hyperframes'], '0.10.70')
        self.assertEqual(workspace.hyperframes_version('math-actors'), '0.10.70')
        self.assertEqual(workspace.hyperframes_version('staircase-test'), '0.8.220')
        self.assertEqual(workspace.hyperframes_version('brand'), workspace.config()['hyperframes'])

    def test_font_cache_reuses_character_sets_without_coupling_outputs(self):
        source = ROOT / 'node_modules/katex/dist/fonts/KaTeX_Main-Regular.ttf'
        if not source.exists():
            self.skipTest('npm ci required')
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            with patch.object(font_assets, 'inside', return_value=directory), \
                 patch.object(font_assets, 'font_path', return_value=source), \
                 patch.object(font_assets, 'font_record', return_value={'faceIndex': 0, 'license': 'OFL-1.1'}):
                a = font_assets.build_subset('sans', 'ABBA', directory / 'one.woff2')
                b = font_assets.build_subset('sans', 'BA', directory / 'two.woff2')
                c = font_assets.build_subset('sans', 'ABC', directory / 'three.woff2')
            self.assertEqual(a['cacheKey'], b['cacheKey'])
            self.assertNotEqual(a['cacheKey'], c['cacheKey'])
            self.assertEqual(len(list((directory / 'fonts').glob('*.woff2'))), 2)
            before = (directory / 'two.woff2').read_bytes()
            (directory / 'one.woff2').write_bytes(b'edited project font')
            self.assertEqual((directory / 'two.woff2').read_bytes(), before)
            self.assertEqual((directory / 'fonts' / (a['cacheKey'] + '.woff2')).read_bytes(), before)


if __name__ == '__main__':
    unittest.main()
