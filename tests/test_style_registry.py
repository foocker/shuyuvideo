import copy
import importlib.util
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import style_library
spec = importlib.util.spec_from_file_location('prepare_film_module', ROOT / 'scripts/prepare-film.py')
prepare_film = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prepare_film)


class StyleRegistryTests(unittest.TestCase):
    def test_default_and_legacy_names_resolve_to_canonical_style(self):
        self.assertEqual(style_library.resolve()['id'], 'shuyu')
        for alias in ('warm', 'shuyu-warm', '\u6570\u8bed\u6696\u767d'):
            with self.subTest(alias=alias):
                self.assertEqual(style_library.resolve(alias)['id'], 'shuyu')

    def test_chinese_display_names_are_style_triggers(self):
        self.assertEqual(style_library.resolve('\u6570\u8bed\u98ce\u683c')['id'], 'shuyu')
        self.assertEqual(style_library.resolve('\u9ed1\u767d\u7ebf\u7a3f')['id'], 'line-art')

    def test_line_art_alias_resolves_to_black_white_line_draft(self):
        record = style_library.resolve('\u9ed1\u767d\u7ebf\u6761\u98ce')
        self.assertEqual(record['id'], 'line-art')
        self.assertEqual(record['label'], '\u9ed1\u767d\u7ebf\u7a3f')

    def test_new_local_ready_entry_appears_without_code_changes(self):
        registry = copy.deepcopy(style_library.load_registry())
        registry['styles'].append({
            'id': 'paper-cut', 'label': 'Paper Cut', 'aliases': ['paper'], 'status': 'local_ready'
        })
        self.assertEqual(style_library.resolve('paper', registry)['id'], 'paper-cut')
        self.assertIn('paper-cut', style_library.choices(registry))

    def test_prepare_reads_registered_css_append(self):
        with tempfile.TemporaryDirectory() as tmp:
            film = Path(tmp)
            (film / 'assets').mkdir()
            (film / 'BRIEF.md').write_text('---\nstyle: line-art\n---\n', encoding='utf-8')
            prepare_film.prepare_libraries(film / 'assets')
            css = (film / 'assets/style/tokens.css').read_text(encoding='utf-8')
            self.assertIn('--shuyu-background: #060606', css)
            self.assertIn('--shuyu-background: #F4F2EC', css)


if __name__ == '__main__':
    unittest.main()
