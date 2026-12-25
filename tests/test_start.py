import contextlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import start
import workspace


class StartTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        shutil.copytree(ROOT / 'scripts/templates', self.root / 'scripts/templates')
        self.root.joinpath('workspace.json').write_text(json.dumps({'projects': {}}), encoding='utf-8')
        for module in (start, workspace):
            mock = patch.object(module, 'ROOT', self.root)
            mock.start()
            self.addCleanup(mock.stop)

    def brief(self, project):
        return (self.root / 'films' / project / 'BRIEF.md').read_text(encoding='utf-8')

    def test_story_mode_defaults_to_no_voices_and_becomes_discoverable(self):
        result = start.start_film('geometry', 'story-animation', title='几何奇遇')
        self.assertEqual(result['omega'], 'off')
        self.assertEqual(result['narration'], 'off')
        self.assertEqual(result['captions'], 'off')
        self.assertIn('mode: story-animation', self.brief('geometry'))
        self.assertIn('narration: "off"', self.brief('geometry'))
        self.assertIn('captions: "off"', self.brief('geometry'))
        self.assertIn('零人声、零台词', self.brief('geometry'))
        self.assertIn('# 几何奇遇', self.brief('geometry'))
        self.assertEqual(workspace.projects()['geometry']['source'], 'films/geometry')
        direction = (self.root / 'films/geometry/DIRECTION.md').read_text(encoding='utf-8')
        self.assertIn('可见后果与下一步动机', direction)
        self.assertIn('声音事件', direction)
        self.assertFalse((self.root / 'films/geometry/index.html').exists())

    def test_explainer_defaults_and_independent_choices(self):
        a = start.start_film('lecture', 'explainer')
        self.assertEqual(a['style'], 'shuyu')
        self.assertIn('style: shuyu', self.brief('lecture'))
        self.assertEqual((a['omega'], a['manim'], a['narration'], a['captions']),
                         ('off', 'auto', 'voiceover', 'on'))
        b = start.start_film('voice-only', 'explainer', omega='off', manim='selected', captions='off')
        self.assertEqual((b['mode'], b['omega'], b['manim'], b['captions']),
                         ('explainer', 'off', 'selected', 'off'))
        c = start.start_film('action', 'story-animation', manim='off', captions='off')
        self.assertEqual((c['omega'], c['manim'], c['captions']), ('off', 'off', 'off'))

    def test_project_creation_does_not_preload_reference_suggestions(self):
        result = start.start_film('reference-later', title='唯一性与双曲圆盘')
        self.assertEqual(result['referenceSuggestions'], 'deferred-until-concrete-focus')
        direction = (self.root / 'films/reference-later/DIRECTION.md').read_text(encoding='utf-8')
        self.assertIn('形成简报或脚本', direction)
        self.assertIn('shuyu learn reference-later --focus', direction)
        self.assertNotIn('## 参考片段试法', direction)

    def test_line_art_is_opt_in_and_independent_of_narration(self):
        for mode in ('explainer', 'story-animation'):
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(start.main([mode, '--mode', mode, '--style', 'line-art']), 0)
            self.assertIn('style: line-art', self.brief(mode))
            self.assertIn('mode: ' + mode, self.brief(mode))
            directory = self.root / 'films' / mode
            self.assertIn('style/line-art.md', (directory / 'DIRECTION.md').read_text(encoding='utf-8'))
            self.assertIn('sprite-rig.js', (directory / 'DIRECTION.md').read_text(encoding='utf-8'))
            self.assertIn('examples/math-actors/README.md', (directory / 'DIRECTION.md').read_text(encoding='utf-8'))
            self.assertIn('actor-motion.js', (directory / 'DIRECTION.md').read_text(encoding='utf-8'))
            self.assertEqual((directory / 'SCRIPT.md').exists(), mode == 'explainer')
        with self.assertRaisesRegex(ValueError, 'visual style'):
            start.start_film('invalid-style', style='dark')
        self.assertFalse((self.root / 'films/invalid-style').exists())

    def test_registered_style_alias_resolves_to_canonical_id(self):
        with contextlib.redirect_stdout(io.StringIO()):
            result = start.start_film('old-style-alias', style='warm')
        self.assertEqual(result['style'], 'shuyu')
        self.assertIn('style: shuyu', self.brief('old-style-alias'))

    def test_chinese_style_names_are_accepted_by_project_creation(self):
        self.assertEqual(start.start_film('named-shuyu', style='\u6570\u8bed\u98ce\u683c')['style'], 'shuyu')
        self.assertEqual(start.start_film('named-line-art', style='\u9ed1\u767d\u7ebf\u7a3f')['style'], 'line-art')

    def test_story_voiceover_requires_explicit_choice_and_captions_stay_optional(self):
        a = start.start_film('narrated-story', 'story-animation', narration='voiceover')
        self.assertEqual((a['narration'], a['captions']), ('voiceover', 'off'))
        self.assertIn('画外音剧情变体', self.brief('narrated-story'))
        b = start.start_film('captioned-story', 'story-animation', narration='voiceover', captions='on')
        self.assertEqual((b['narration'], b['captions']), ('voiceover', 'on'))

    def test_speech_captions_cannot_enable_narration_implicitly(self):
        for mode in ('story-animation', 'explainer'):
            with self.subTest(mode=mode), self.assertRaisesRegex(ValueError, 'requires captions: off'):
                start.start_film('conflict', mode, narration='off', captions='on')
        with self.assertRaisesRegex(ValueError, 'requires captions: off'):
            start.start_film('implicit-voice', 'story-animation', captions='on')
        self.assertFalse((self.root / 'films').exists())

    def test_conflicting_presenter_is_rejected_before_writes(self):
        with self.assertRaisesRegex(ValueError, 'omega: off'):
            start.start_film('conflict', 'story-animation', omega='on')
        self.assertFalse((self.root / 'films').exists())

    def test_existing_work_and_registered_projects_are_never_overwritten(self):
        start.start_film('existing', 'explainer')
        before = self.brief('existing')
        with self.assertRaisesRegex(ValueError, 'already registered'):
            start.start_film('existing', 'story-animation')
        self.assertEqual(self.brief('existing'), before)
        unfinished = self.root / 'films/unfinished'
        unfinished.mkdir()
        (unfinished / 'notes.txt').write_text('keep', encoding='utf-8')
        with self.assertRaises(FileExistsError):
            start.start_film('unfinished', 'explainer')
        self.assertEqual([p.name for p in unfinished.iterdir()], ['notes.txt'])
        self.root.joinpath('workspace.json').write_text(
            json.dumps({'projects': {'registered': {'source': 'examples/demo'}}}), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'already registered'):
            start.start_film('registered', 'explainer')

    def test_bad_paths_and_options_do_not_create_files(self):
        for name in ('../escape', 'C:/escape', '', 'a/b', 'con', 'nul', 'Upper'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                start.start_film(name, 'story-animation')
        for kwargs in ({'mode': 'silent'}, {'mode': 'explainer', 'omega': 'maybe'},
                       {'mode': 'explainer', 'manim': 'never'},
                       {'mode': 'explainer', 'captions': True},
                       {'mode': 'explainer', 'narration': 'auto'},
                       {'mode': 'explainer', 'title': 'title\nmode: other'}):
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                start.start_film('invalid', **kwargs)
        self.assertFalse((self.root / 'films').exists())

    def test_interactive_choice_and_noninteractive_default(self):
        with patch('sys.stdin.isatty', return_value=True), patch('builtins.input', return_value='2'), \
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(start.main(['interactive']), 0)
        self.assertIn('mode: story-animation', self.brief('interactive'))
        self.assertIn('narration: "off"', self.brief('interactive'))
        with patch('sys.stdin.isatty', return_value=False), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(start.main(['default-film']), 0)
            self.assertEqual(start.main(['opt-in', '--omega', 'on']), 0)
        with patch('sys.stdin.isatty', return_value=True), patch('builtins.input', return_value=''), \
                contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(start.main(['enter']), 0)
        for project in ('default-film', 'enter'):
            for option in ('mode: explainer', 'omega: "off"', 'narration: "voiceover"', 'captions: "on"'):
                self.assertIn(option, self.brief(project))
            folder = self.root / 'films' / project
            self.assertTrue((folder / 'SCRIPT.md').is_file())
            direction = (folder / 'DIRECTION.md').read_text(encoding='utf-8')
            self.assertNotIn('Omega', direction)
            self.assertIn('旁白与动画', direction)
        self.assertIn('omega: "on"', self.brief('opt-in'))
        self.assertIn('Omega', (self.root / 'films/opt-in/DIRECTION.md').read_text(encoding='utf-8'))

    def test_silent_explainer_has_no_speech_tasks(self):
        start.start_film('silent', narration='off')
        folder = self.root / 'films/silent'
        self.assertFalse((folder / 'SCRIPT.md').exists())
        self.assertNotIn('实测词时间', (folder / 'DIRECTION.md').read_text(encoding='utf-8'))
        self.assertIn('captions: "off"', self.brief('silent'))

    def test_cli_forwards_explicit_narration_without_changing_story_defaults(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(start.main(['voice-story', '--mode', 'story-animation',
                                         '--narration', 'voiceover', '--captions', 'on']), 0)
            self.assertEqual(start.main(['silent-story', '--mode', 'story-animation']), 0)
        self.assertIn('narration: "voiceover"', self.brief('voice-story'))
        self.assertIn('captions: "on"', self.brief('voice-story'))
        self.assertIn('narration: "off"', self.brief('silent-story'))
        self.assertIn('captions: "off"', self.brief('silent-story'))

    def test_common_entry_dispatches_start_without_creating_a_film(self):
        result = subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'scripts/shuyu.py'),
                                 'start', '--help'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('story-animation', result.stdout)
        self.assertIn('--captions', result.stdout)
        self.assertIn('--narration', result.stdout)


if __name__ == '__main__':
    unittest.main()
