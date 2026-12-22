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
        bridge.run(dict(op='create', id='story', title='无声动画', mode='story-animation'))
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
