"""Trial feedback must work in a new clone without any local studies or films."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import directing
import start
import workspace
from validation import accumulation


class DirectingTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        shutil.copytree(ROOT / 'scripts/templates', self.root / 'scripts/templates')
        (self.root / 'workspace.json').write_text('{"projects":{}}', encoding='utf-8')
        for obj, key, value in [(workspace, 'ROOT', self.root), (start, 'ROOT', self.root),
                                (accumulation, 'METHODS', self.root / 'missing.md')]:
            change = patch.object(obj, key, value)
            change.start()
            self.addCleanup(change.stop)

    def trial(self, name, outcome, *, lesson='walk-scale', section='films'):
        data = accumulation.load(ROOT / 'examples/disk-walk/retro.json')
        data['project'] = name
        data['referenceTrials'][0].update(lesson=lesson, outcome=outcome)
        data['referenceTrials'] *= 2
        path = self.root / section / name / 'retro.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data), encoding='utf-8')
        return path

    def test_next_film_responds_to_real_trials_and_never_rewrites_an_old_plan(self):
        self.trial('test-shot', 'worked', section='examples')
        title = '角色在圆盘上'
        first = start.start_film('first', 'story-animation', title=title)
        path = self.root / first['source'] / 'DIRECTION.md'
        before = path.read_bytes()
        draft = before.decode('utf-8')
        self.assertIn('样例', draft)
        self.assertNotIn('有作品验证', draft)
        self.assertFalse((path.parent / 'SCRIPT.md').exists())
        self.trial('first', 'worked')
        report = directing.suggest(self.root, 'second', title)
        self.assertEqual(report['lessons'][0]['counts']['worked'], 1)
        self.assertIn('有作品验证', directing.direction(report))
        self.assertEqual(directing.suggest(self.root, 'first', title)['lessons'][0]['counts']['worked'], 0)
        self.trial('mixed', 'unclear')
        self.assertIn('保留对照版', directing.direction(directing.suggest(self.root, 'second', title)))
        self.trial('bad', 'failed')
        second = start.start_film('second', title=title)
        self.assertEqual(second['lessons'], ['handoff', 'walk-scale'])
        draft = (self.root / second['source'] / 'DIRECTION.md').read_text(encoding='utf-8')
        self.assertIn('先查失败片段', draft)
        self.assertIn('films/bad/retro.json', draft)
        self.assertEqual(path.read_bytes(), before)

    def test_broken_or_unknown_trials_are_reported_without_stopping_creation(self):
        self.trial('broken', 'worked').write_text('{')
        self.trial('unknown', 'worked', lesson='typo')
        self.trial('nonsense', 'worked').write_text('[]')
        report = start.start_film('other', title='双曲圆盘')
        self.assertEqual(len(report['skippedRetros']), 3)
        self.assertEqual(report['lessons'], ['walk-scale'])

    def test_read_only_refresh_uses_title_and_registered_script_without_template_matches(self):
        film = start.start_film('design', title='对称的花纹')
        source = self.root / film['source']
        (source / 'SCRIPT.md').write_text('双曲圆盘里的步长', encoding='utf-8')
        (source / '.writing.json').write_text(json.dumps(dict(
            schema='shuyu-writing/v1', script='SCRIPT.writing.md', narrationSha256='0'*64)))
        (source / 'SCRIPT.writing.md').write_text('给出平行直线，再作图证明唯一性', encoding='utf-8')
        before = {p: p.read_bytes() for p in source.iterdir()}
        rows = directing.project_lessons('design', source, root=self.root)['lessons']
        self.assertEqual([row['lesson'] for row in rows], ['token', 'condition'])
        focused = directing.project_lessons('design', source, '坍塌后的滚动和落地', root=self.root)
        self.assertEqual([row['lesson'] for row in focused['lessons']], ['impact'])
        self.assertEqual(before, {p: p.read_bytes() for p in source.iterdir()})

    def test_arm_path_feedback_is_distinct_from_pointing(self):
        self.trial('gesture', 'unclear', lesson='arm-path')
        report = directing.suggest(self.root, 'next', '双手叉腰再抓耳挠腮')
        lesson = report['lessons'][0]
        self.assertEqual(lesson['lesson'], 'arm-path')
        self.assertEqual(lesson['counts'], {'worked': 0, 'unclear': 1, 'failed': 0})
        self.assertIn('projectedLimb', lesson['action'])

    def test_dance_uses_foot_support_and_spacing(self):
        report = directing.suggest(self.root, 'next', '舞会先双人舞再群舞')
        lesson = report['lessons'][0]
        self.assertEqual(lesson['lesson'], 'dance')
        self.assertIn('ShuyuDance.compile', lesson['action'])
        self.assertIn('ShuyuDance.procession', lesson['action'])
        self.assertIn('重心', lesson['check'])
        self.assertIn('支撑脚', lesson['check'])

    def test_method_evidence_is_an_analogy_only(self):
        path = self.trial('old', 'worked')
        data = accumulation.load(path)
        data['methods'] = [dict(id='M08', outcome='worked', at=[0, 3], purpose='追踪点',
                                evidence='点始终可见', lesson='token')]
        data['referenceTrials'][0].pop('lesson')
        path.write_text(json.dumps(data), encoding='utf-8')
        report = directing.suggest(self.root, 'new', '旋转')
        self.assertIn('同方法', directing.direction(report))
        self.assertEqual(report['lessons'][0]['counts']['worked'], 0)
        self.assertEqual(report['lessons'][0]['history'][0]['method'], 'M08')

    def test_technical_sample_is_valid_and_all_annotations_have_a_route(self):
        self.assertEqual(accumulation.check_retro(accumulation.load(ROOT / 'examples/disk-walk/retro.json')), [])
        rows = accumulation.load(accumulation.LESSONS)
        for number in range(1, 16):
            self.assertTrue(any(f'H{number:02}' in row['reference'] for row in rows.values()))
        for row in rows.values():
            a, b = row['referenceAt']
            self.assertTrue(0 <= a < b)
            for key in ('observation', 'action', 'check', 'title', 'keywords'):
                self.assertTrue(row[key])
