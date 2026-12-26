"""The distribution tests always use a temporary workspace and a fake transport."""
from argparse import Namespace
from datetime import datetime
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publish'))
import publishing
from publishing import distribution as dist
import editions


class DistributionTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        base = Path(temp.name)
        self.output = base / 'output'
        self.source = base / 'films/demo'
        self.source.mkdir(parents=True)
        self.movie = base / 'film.mp4'
        self.movie.write_bytes(b'approved movie')
        self.cover = base / 'cover.jpg'
        Image.new('RGB', (960, 540), '#143d32').save(self.cover)
        self.save(self.source / 'cover.json', {'title': '平移与对称：为什么花纹可以铺满地面？', 'mode': 'ready'})
        self.save(self.source / 'narration.json', {'lines': [{'text': '试着移动一块地砖。'}]})
        self.media = dict(source=self.source, movie=self.movie, cover=self.cover)
        self.current = datetime(2026, 12, 31, 11, 0, tzinfo=dist.SHANGHAI)
        self.calls = []
        self.ledger = self.output / 'distribution/history.json'
        self.profile = base / 'profiles.local.json'
        self.save(self.profile, {'bilibili': {'homepage': 'https://space.bilibili.com/123456'}})
        self.enterContext(patch.object(dist, 'HERE', base))
        self.hook = lambda job: {'state': 'submitted'}
        for key, val in dict(ROOT=base, now=lambda: self.current, inside=lambda p: base/p,
                             config=lambda: {'outputRoot': 'output'}, worker=self.transport,
                             output_dir=lambda p, *parts: self.output.joinpath(p, *parts),
                             aliases=lambda: {n: 'test' for n in dist.NAMES}).items():
            self.enterContext(patch.object(dist, key, val))
        self.enterContext(patch.object(dist.cover, 'paths', return_value=self.media))
        self.enterContext(patch.object(dist.cover, 'check_delivery', side_effect=self.delivery))

    @staticmethod
    def save(path, obj):
        dist.cover.write_json(path, obj)

    def delivery(self, project):
        return {'video': {'sha256': dist.cover.digest(self.movie)},
                'cover': {'sha256': dist.cover.digest(self.cover)}, 'measurements': {'ok': True}}

    def transport(self, action, job):
        self.calls.append((action, job))
        self.assertEqual(dist.history(self.ledger)[-1]['state'], 'sending')
        return self.hook(job)

    def run_action(self, action='auto', platform=None, **kw):
        return dist.run(Namespace(action=action, project='demo', platform=platform, date=None, **kw))

    def test_same_day_buffer_occupied_and_year_rollover(self):
        settings = dist.read(dist.BACKEND)['platforms']
        times = dist.choose_date(settings, self.current, set())
        self.assertEqual([t.strftime('%H:%M') for t in times.values()], ['19:30', '20:00'])
        self.assertEqual({t.day for t in times.values()}, {31})
        taken = {('tencent', 'test', times['tencent'].isoformat())}
        self.assertEqual({t.year for t in dist.choose_date(settings, self.current, taken).values()}, {2027})
        self.current = self.current.replace(hour=15)
        self.assertEqual({t.day for t in dist.choose_date(settings, self.current, set()).values()}, {1})
        with self.assertRaises(ValueError):
            dist.choose_date(settings, self.current, set(), '2026-12-31')

    def test_preview_offline_one_asset_independent_fields_and_covers(self):
        self.save(self.source / 'publish/distribution.json',
                  {'ai': False, 'tencent': {'short_title': '寻找地砖中的对称', 'collection': '数学动画'},
                   'bilibili': {'title': '<花纹>', 'tags': ['对称'], 'time': '21:00'}})
        result = self.run_action('preview')
        jobs = dist.read(Path(result['plan']))['jobs']
        self.assertEqual(self.calls, [])
        self.assertFalse(self.ledger.exists())
        self.assertEqual({job['movie'] for job in jobs.values()}, {str(self.movie)})
        self.assertEqual(jobs['tencent']['short_title'], '寻找地砖中的对称')
        self.assertEqual(list(jobs), ['bilibili', 'tencent'])
        self.assertEqual(sum(len(j['covers']) for j in jobs.values()), 3)
        self.assertEqual(jobs['bilibili']['tags'], ['对称'])
        self.assertEqual(jobs['bilibili']['expected_uid'], '123456')
        self.assertIn('目标 UID 123456', Path(result['page']).read_text(encoding='utf8'))
        self.assertIn('21:00', jobs['bilibili']['schedule'])
        self.assertIn('&lt;花纹&gt;', Path(result['page']).read_text(encoding='utf8'))
        for name, job in jobs.items():
            self.assertFalse(job['ai'])
            for kind, file in job['covers'].items():
                with Image.open(file['path']) as image:
                    self.assertEqual(image.size, editions.SIZES[name][kind])

    def test_target_uid_required_and_recorded(self):
        self.hook = lambda job: dict(state='submitted', uid='123456', nickname='测试', receipt='BV1abc123456')
        self.run_action(platform='bilibili')
        row = dist.history(self.ledger)[0]
        self.assertEqual(row['expected_uid'], row['uid'])
        with patch.object(dist, 'aliases', return_value={'bilibili': 'new'}):
            self.assertEqual(self.run_action(platform='bilibili')['results']['bilibili']['state'], 'skipped')
        self.save(self.profile, {'bilibili': {'homepage': 'https://example.com/123456'}})
        with self.assertRaisesRegex(ValueError, 'UID'):
            self.run_action(platform='bilibili')
        self.assertEqual(len(self.calls), 1)

    def test_tencent_collection_default_override_and_opt_out(self):
        tokens = set()
        for spec, expected in [({}, '数学科普'), ({'collection': '线性代数'}, '线性代数'), ({'collection': None}, None)]:
            self.save(self.source / 'publish/distribution.json', {'tencent': spec})
            result = self.run_action('preview')
            plan = dist.read(Path(result['plan']))
            tokens.add(dist.review_id(plan, {}))
            self.assertEqual(plan['jobs']['tencent']['collection'], expected)
            self.assertNotIn('collection', plan['jobs']['bilibili'])
            self.assertIn(expected or '不加入合集', Path(result['page']).read_text(encoding='utf-8'))
        self.assertEqual(len(tokens), 3)
        self.assertFalse(self.calls)
        self.run_action(platform='tencent')
        self.assertIsNone(self.run_action('history')['records'][0]['collection'])
        self.save(self.source / 'publish/distribution.json', {'tencent': {'collection': '数学科普'}})
        self.assertEqual(self.run_action(platform='tencent')['results']['tencent']['state'], 'skipped')
        self.assertEqual(len(self.calls), 1)

    def test_collections_cache_is_offline_and_scoped_to_account(self):
        with patch.object(dist, 'worker', return_value={'state':'ready','collections':['数学科普','黎曼']}) as read:
            self.assertIsNone(dist.cached_collections('test'))
            self.assertTrue(dist.run(Namespace(action='collections'))['ok'])
            self.assertEqual(dist.cached_collections('test')['collections'], ['数学科普','黎曼'])
            self.assertIsNone(dist.cached_collections('other'))
            read.assert_called_once_with('collections', {'platform':'tencent','account':'test'})
            read.return_value = {'state': 'blocked', 'reason': '登录失效'}
            with self.assertRaisesRegex(ValueError, '登录失效'):
                dist.refresh_collections()
            self.assertEqual(dist.cached_collections('test')['collections'], ['数学科普','黎曼'])
        self.assertFalse(self.ledger.exists())

    def test_bad_metadata_stops_before_any_network(self):
        for spec in [{'title': '字'*81}, {'tags': ['重复', '重复']}, {'tim': '19:00'},
                     {'covers': {'cover': '../bad.png'}}]:
            with self.subTest(config=spec):
                self.save(self.source / 'publish/distribution.json', {'bilibili': spec})
                with self.assertRaises(ValueError):
                    self.run_action()
                self.assertFalse(self.calls)

    def test_partial_failure_retry_only_blocked_and_never_repeat_on_copy_change(self):
        self.hook = lambda job: {'state': 'blocked' if job['platform']=='tencent' else 'submitted'}
        self.assertFalse(self.run_action()['ok'])
        self.assertEqual(len(self.calls), 2)
        self.hook = lambda job: {'state': 'submitted'}
        self.save(self.source / 'publish/distribution.json', {'bilibili': {'title': '新标题'}})
        self.assertTrue(self.run_action()['ok'])
        self.assertEqual(len(self.calls), 3)
        self.assertEqual(self.calls[-1][1]['platform'], 'tencent')
        self.assertEqual(self.run_action()['results']['bilibili']['state'], 'skipped')
        self.assertEqual(len(self.calls), 3)

    def test_unknown_click_held_across_restart(self):
        self.hook = lambda job: {'state': 'uncertain'}
        self.assertFalse(self.run_action(platform='tencent')['ok'])
        self.assertFalse(self.run_action(platform='tencent')['ok'])
        self.assertEqual(len(self.calls), 1)
        item = self.run_action('history')['records'][0]
        self.run_action('resolve', attempt=item['id'], outcome='not_submitted', note='核对创作中心没有稿件')
        self.hook = lambda job: {'state': 'submitted'}
        self.assertTrue(self.run_action(platform='tencent')['ok'])
        self.assertEqual(len(self.calls), 2)

    def test_crash_leaves_reservation(self):
        def crash(job):
            raise KeyboardInterrupt
        self.hook = crash
        with self.assertRaises(KeyboardInterrupt):
            self.run_action(platform='bilibili')
        self.assertFalse(self.run_action(platform='bilibili')['ok'])
        self.assertEqual(len(self.calls), 1)

    def test_copy_uses_current_film_and_explicit_platform_overrides(self):
        self.save(self.source / 'publish/distribution.json', {
            'bilibili': {'title': '地砖里的对称', 'tags': ['对称'], 'description': '观察地砖的图案。'}
        })
        jobs = dist.read(Path(self.run_action('preview')['plan']))['jobs']
        self.assertEqual(jobs['bilibili']['title'], '地砖里的对称')
        self.assertEqual(jobs['bilibili']['tags'], ['对称'])
        self.assertEqual(jobs['bilibili']['description'], '观察地砖的图案。')
        self.assertFalse(any(job['ai'] for job in jobs.values()))
        self.assertEqual(jobs['tencent']['description'], '试着移动一块地砖。')
        self.assertEqual(editions.length('几何😀'), 4)
        self.assertFalse(self.calls)

    def test_ai_is_opt_in_for_both_sites(self):
        self.run_action()
        self.assertEqual(len(self.calls), 2)
        for _, job in self.calls:
            self.assertIs(job['ai'], False)
            self.assertEqual(job['description'], '试着移动一块地砖。')
        self.save(self.source / 'publish/distribution.json', {'ai': True})
        jobs = dist.read(Path(self.run_action('preview')['plan']))['jobs']
        self.assertTrue(all(job['ai'] for job in jobs.values()))
        self.assertEqual(jobs['bilibili']['description'], '试着移动一块地砖。\n\n本视频含 AI 生成内容。')
        self.assertEqual(jobs['tencent']['description'], '试着移动一块地砖。')
        with self.assertRaisesRegex(ValueError, '布尔值'):
            editions.validate_overrides({'ai': 'false'})

    def test_cli_dispatches_only_the_selected_action(self):
        with patch.object(publishing.distribution, 'run', return_value={'ok': True}) as run, \
                patch('builtins.print'):
            for argv in (['accounts'], ['preview', 'demo'], ['auto', 'demo', '--dry-run'],
                         ['history', 'demo'], ['resolve', 'demo', '--attempt', 'id',
                                               '--outcome', 'submitted', '--note', '已核对']):
                self.assertEqual(publishing.main(argv), 0)
                self.assertEqual(run.call_args.args[0].action, argv[0])
            self.assertEqual(run.call_count, 5)

    def test_new_movie_has_unique_entry_and_does_not_compete_for_slot(self):
        self.run_action(platform='bilibili')
        self.movie.write_bytes(b'new movie')
        self.run_action()
        self.assertEqual({j['schedule'][:10] for _, j in self.calls[1:]}, {'2027-01-01'})
        self.assertEqual(len(self.calls), 3)

    def test_inactive_target_rejected_before_any_work(self):
        retired = 'xiaohongshu'
        for action in ('accounts', 'preview', 'auto'):
            argv = [action] + ([] if action == 'accounts' else ['demo'])
            with patch('sys.stderr'), self.assertRaises(SystemExit) as caught:
                publishing.main([*argv, '--platform', retired])
            self.assertEqual(caught.exception.code, 2)
            with self.assertRaises(ValueError):
                self.run_action(action, platform=retired)
        with self.assertRaises(ValueError):
            dist.attempt({'platform': retired}, 'demo', self.output, self.ledger, [])
        with self.assertRaises(ValueError):
            dist.build_plan('demo', {}, {}, [retired], self.output, set())
        self.save(self.source / 'publish/distribution.json', {retired: {'title': '旧配置'}})
        with self.assertRaisesRegex(ValueError, '未知分发配置'):
            self.run_action()
        self.assertFalse(self.calls)
        self.assertFalse(self.ledger.exists())

    def test_dry_run_and_account_scope(self):
        allowed = ['bilibili', 'tencent']
        self.assertEqual(list(editions.SIZES), allowed)
        self.assertEqual(list(dist.NAMES), allowed)
        self.assertEqual(list(dist.LEAD), allowed)
        with patch.object(dist, 'worker', return_value={'state': 'ready'}) as check:
            self.assertEqual(list(self.run_action('accounts')['accounts']), allowed)
            self.assertEqual(list(self.run_action(dry_run=True)['checks']), allowed)
            self.assertEqual(list(self.run_action(platform='tencent', dry_run=True)['checks']), ['tencent'])
            self.assertEqual([(c.args[0], c.args[1]['platform']) for c in check.call_args_list],
                             [('account', 'bilibili'), ('account', 'tencent'), ('validate', 'bilibili'),
                              ('validate', 'tencent'), ('validate', 'tencent')])
        self.assertFalse(self.ledger.exists())

    def test_old_records_remain_on_disk_but_cannot_be_retried_or_resolved(self):
        old = dict(project='demo', id='prior', platform='xiaohongshu', account='test',
                   sha256=dist.cover.digest(self.movie), state='uncertain', schedule='2026-12-31T19:30:00+08:00')
        self.save(self.ledger, [old])
        self.assertEqual(self.run_action('history')['records'], [])
        with self.assertRaises(ValueError):
            self.run_action('resolve', attempt='prior', outcome='not_submitted', note='已核对')
        self.assertTrue(self.run_action()['ok'])
        self.assertEqual([j['platform'] for _, j in self.calls], ['bilibili', 'tencent'])
        self.assertEqual(dist.history(self.ledger)[0], old)
        self.assertEqual(len(self.run_action('history')['records']), 2)
