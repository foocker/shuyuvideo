"""Isolated local workspace tests. No user film, model, login or upload required."""
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import bridge
import workspace
import start


class StudioTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        shutil.copytree(bridge.ROOT / 'scripts/templates', self.root / 'scripts/templates')
        for module in (bridge, workspace, start):
            change = patch.object(module, 'ROOT', self.root)
            change.start()
            self.addCleanup(change.stop)
        (self.root / 'workspace.json').write_text(json.dumps({'outputRoot': 'output', 'projects': {}}))
        self.call('create', title='数语验证', mode='explainer')
        self.src = self.root / 'films/test-film'
        self.out = self.root / 'output/test-film'

    def call(self, op, **args):
        return bridge.run(dict(op=op, id='test-film', **args))

    def test_create_modes_and_no_overwrite(self):
        self.assertEqual(self.call('list')[0]['title'], '数语验证')
        with self.assertRaises(ValueError):
            self.call('create', title='重复', mode='explainer')
        created = bridge.run(dict(op='create', id='story', title='无声动画',
                                  mode='story-animation', style='line-art'))
        self.assertEqual(created['style'], 'line-art')
        self.assertIn('style: line-art', (self.root / 'films/story/BRIEF.md').read_text(encoding='utf-8'))
        self.assertIn('style: warm', (self.src / 'BRIEF.md').read_text(encoding='utf-8'))
        docs = bridge.run(dict(op='open', id='story'))['docs']
        self.assertNotIn('script', docs)
        self.assertIn('direction', docs)

    def test_save_restore_conflict_and_export(self):
        initial = self.call('open')['docs']['script']
        text = '# 开场\n\n这里有多少个三角形？\n'
        req = dict(kind='script', text=text, hash=initial['hash'], name=initial['name'])
        current = self.call('save', **req)
        self.assertEqual(self.call('revision', kind='script', version=current['versions'][0]), initial['text'])
        self.assertTrue(self.call('export', hash=current['hash'])['changed'])
        self.assertEqual(bridge.data(self.src / 'narration.json')['lines'][0]['text'], '这里有多少个三角形？')
        with self.assertRaisesRegex(ValueError, '其他地方'):
            self.call('save', **req)
        self.assertEqual(self.call('open')['docs']['script']['text'], text)

    def test_legacy_import_preserves_display_copy(self):
        (self.src / 'narration.json').write_text(json.dumps({'voice':'example','lines':[{'id':'q1','text':'一个问题。'}]}))
        doc = self.call('open')['docs']['script']
        self.assertTrue(doc['locked'])
        with self.assertRaises(ValueError):
            self.call('save', kind='script', text='禁止')
        imported = self.call('import')
        self.assertFalse(imported['locked'])
        self.assertIn('一个问题。', imported['text'])
        self.assertEqual(bridge.read(self.src / 'SCRIPT.md'), doc['text'])

    def test_lossless_library_music_is_available_inside_library_only(self):
        library = self.root / 'sound/library'
        (library / 'original').mkdir(parents=True)
        (library / 'original/inside.FLAC').touch()
        (library.parent / 'outside.flac').touch()
        entries = [dict(id=str(i), title='现场配乐', path=p) for i, p in enumerate(
            ('original/inside.FLAC', '../outside.flac', 'missing.flac'))]
        (library / 'index.json').write_text(json.dumps({'music': entries}), encoding='utf-8')
        catalog = bridge.assets()
        self.assertEqual([x['id'] for x in catalog], ['0'])
        self.assertEqual(catalog[0]['category'], '音乐')

    def test_guards(self):
        for req in [dict(op='open', id='../output'), dict(op='revision', id='test-film', kind='ideas',version='../x'),
                    dict(op='create', id='../bad', mode='explainer', title='bad')]:
            with self.assertRaises(ValueError):
                bridge.run(req)
        for a,b in [(-1,2),(1,1),(0,12),(1,float('inf'))]:
            with self.assertRaises(ValueError):
                bridge.interval(dict(start=a,end=b),10)
        with self.assertRaises(ValueError):
            bridge.local(self.src, '../outside.md')

    def test_notes(self):
        for op, payload in [('metrics', {'bilibili': {'plays':'30'}}),('chat',[{'role':'user','text':'hello'}])]:
            self.call(op,value=payload)
            self.assertEqual(self.call('open')[op], payload)

    def test_trial_feedback_is_explicit_and_preserves_existing_reviews(self):
        (self.src / 'SCRIPT.md').write_text('双曲圆盘里的步长', encoding='utf-8')
        result = self.call('lessons')
        self.assertEqual(result['lessons'][0]['lesson'], 'walk-scale')
        path = self.src / 'retro.json'
        self.assertFalse(path.exists())
        note = self.src / 'STUDIO-REVIEW.md'
        note.write_text('留在本片', encoding='utf-8')
        (self.src / 'voice-timings.json').write_text('{"duration":12,"lines":[]}', encoding='utf-8')
        trial = dict(lesson='walk-scale', change='镜头停稳后再走', evidence='逐帧核对握点',
                     outcome='worked', at=[4, 10])
        for override in (dict(at=[4, 13]), dict(lesson='oops'), dict(evidence=' '), dict(outcome='')):
            with self.assertRaises(ValueError):
                self.call('record-trial', **{**trial, **override})
        self.assertFalse(path.exists())
        self.assertEqual(self.call('record-trial', **trial)['count'], 1)
        original = path.read_bytes()
        with self.assertRaises(ValueError):
            self.call('record-trial', **trial)
        self.assertEqual(self.call('record-trial', **{**trial, 'outcome':'failed', 'at':[1,2]})['count'], 2)
        self.assertEqual(next((self.out / 'studio/history/retro').glob('*.json')).read_bytes(), original)
        self.assertEqual(note.read_text(encoding='utf-8'), '留在本片')
        self.assertEqual(self.call('lessons')['lessons'][0]['history'], [])
        next_film = bridge.run(dict(op='create',id='next-film', title='双曲圆盘', mode='explainer'))
        self.assertEqual(next_film['lessons'], ['walk-scale'])
        text = (self.root / 'films/next-film/DIRECTION.md').read_text(encoding='utf-8')
        self.assertIn('先查失败片段', text)
        self.assertNotIn('逐帧核对握点', text)
        path.write_text('{}')
        with self.assertRaises(ValueError):
            self.call('record-trial', **trial)
        self.assertEqual(path.read_text(), '{}')

    def test_unclocked_rough_shot_has_no_invented_duration(self):
        self.call('record-trial', lesson='handoff', change='指向画面中央', evidence='镜头没有跟上手指',
                  outcome='unclear', at=[1, 2.5])
        record = bridge.data(self.src / 'retro.json')
        self.assertNotIn('duration', record)
        self.assertEqual(record['referenceTrials'][0]['at'], [1, 2.5])

    def test_posting_ai_defaults_off_and_preserves_explicit_setting(self):
        info = self.call('posting-settings')
        self.assertIs(info['form']['ai'], False)
        for value in (True, False):
            self.call('posting-save', form=dict(info['form'], ai=value), revision=info['revision'])
            info = self.call('posting-settings')
            self.assertIs(info['form']['ai'], value)

    def test_collection_editor_defaults_and_saves_without_upload(self):
        import posting
        with patch.object(posting.dist, 'worker') as worker, patch.object(posting.dist, 'aliases', return_value={}):
            info = self.call('posting-settings')
            form = info['form']
            self.assertEqual(form['tencent']['collection'], '数学科普')
            self.assertNotIn('collection', form['bilibili'])
            self.assertIsNone(info['collectionList'])
            for name in ['线性代数', None]:
                form['tencent']['collection'] = name
                self.call('posting-save', form=form, revision=info['revision'])
                info = self.call('posting-settings')
                self.assertEqual(info['form']['tencent']['collection'], name)
            form['tencent']['collection'] = '  '
            with self.assertRaisesRegex(ValueError, '视频号合集'):
                self.call('posting-save', form=form, revision=info['revision'])
            worker.assert_not_called()

    def test_retired_posts_and_metrics_stay_in_local_archive_only(self):
        ledger = self.root / 'output/distribution/history.json'
        ledger.parent.mkdir(parents=True)
        rows = [dict(project='test-film', platform=p, state='submitted')
                for p in ('bilibili', 'xiaohongshu', 'tencent')]
        ledger.write_text(json.dumps(rows))
        stats = self.out / 'studio/metrics.json'
        stats.parent.mkdir(parents=True, exist_ok=True)
        archived = {'plays': '42'}
        stats.write_text(json.dumps({'xiaohongshu': archived, 'bilibili': {'plays': '18'}}))
        film = self.call('open')
        self.assertEqual([p['platform'] for p in film['posts']], ['tencent', 'bilibili'])
        self.assertEqual(film['metrics'], {'bilibili': {'plays': '18'}})
        self.call('metrics', value={'tencent': {'plays': '20'}})
        with self.assertRaises(ValueError):
            self.call('metrics', value={'xiaohongshu': {}})
        self.assertEqual(bridge.data(stats), {'xiaohongshu': archived, 'tencent': {'plays': '20'}})
        self.assertEqual(bridge.data(ledger), rows)

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'needs ffmpeg')
    def test_video_excerpt(self):
        movie = self.out / 'renders/test-film.mp4'
        movie.parent.mkdir(parents=True)
        subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=30',
                        '-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-c:a','aac',str(movie)],check=True)
        before = movie.read_bytes()
        result = self.call('clip',start=.4,end=1.4)
        self.assertEqual(movie.read_bytes(),before)
        self.assertEqual(self.call('open')['versions'][0]['url'],result['url'])
        path = self.out / 'studio/clips' / result['name']
        probe = json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
        self.assertEqual([v['codec_type'] for v in probe['streams']],['video','audio'])
        self.assertAlmostEqual(float(probe['format']['duration']),1,delta=.08)
