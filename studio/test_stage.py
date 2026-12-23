"""Offline contract tests. Reference material, ASR, approvals and queues remain local."""

import json
import shutil
import subprocess
import unittest
import wave
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import bridge
import handoff
import outline
import spoken
import storyboard
from test_storyboard import documents, sample_clock


class StageTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.story = self.root / 'story/book'
        self.story.mkdir(parents=True)
        self.project = self.root / 'films/sample'
        self.project.mkdir(parents=True)
        (self.story / 'main.tex').write_text('\\input{proof}', encoding='utf8')
        (self.story / 'proof.tex').write_text('前文\n原始出处\n末尾', encoding='utf8')
        self.spec = dict(
            schema=outline.SCHEMA,
            title='向量场',
            book='book/main.tex',
            chapter='proof.tex',
            target=[120, 180],
            groups=[
                dict(
                    title='第一步',
                    cues=['a'],
                    claim='结论',
                    formula=r'K=1',
                    ref='19.1',
                    check='条件',
                    lines=[2, 2],
                    anchor='出处',
                )
            ],
        )

    def read(self):
        (self.project / 'studio-outline.json').write_text(json.dumps(self.spec), encoding='utf8')
        return outline.read(self.root, self.project, documents())

    def test_book_references_and_fallback(self):
        self.assertEqual(outline.read(self.root, self.project, documents())['groups'][0]['cues'], ['a', 'b'])
        self.assertEqual(self.read()['groups'][0]['excerpt'], '原始出处')
        self.spec['groups'].append(self.spec['groups'][0])
        self.assertIn('多个', self.read()['warning'])
        self.spec['groups'].pop()
        self.spec['groups'][0]['lines'] = [1, 1]
        self.assertIn('重新定位', self.read()['warning'])
        self.spec['groups'][0]['lines'] = [2, 30]
        self.assertIn('越界', self.read()['warning'])

    def test_anchor_is_locatable_in_a_long_local_tex_range(self):
        (self.story / 'proof.tex').write_text('章首\n' + '字' * 13000 + '\n原始出处\n结束', 'utf8')
        self.spec['groups'][0]['lines'] = [1, 4]
        step = self.read()['groups'][0]
        self.assertEqual(step['anchorLine'], 3)
        self.assertEqual(step['excerptStart'], 2)
        self.assertEqual(step['excerpt'].splitlines()[step['anchorLine']-step['excerptStart']], '原始出处')
        self.assertLessEqual(len(step['excerpt']), 12002)

    def test_no_arbitrary_tex_access(self):
        (self.root / 'private.tex').write_text('secret')
        for name in ('../private.tex', str(self.root / 'private.tex'), 'book/main.md', 'book\\main.tex'):
            self.spec['book'] = name
            r = self.read()
            self.assertEqual([], r['groups'])
            self.assertNotIn('secret', r['warning'])
        self.spec['book'] = 'book/main.tex'
        (self.story / 'main.tex').write_text('%\\input{proof}')
        self.assertIn('未直接引入', self.read()['warning'])

    def board(self):
        return storyboard.Board(
            self.root / 'out',
            self.root / 'out/movie.mp4',
            documents(),
            sample_clock(),
            [],
            [],
            outline=self.read(),
        )

    def test_resume_only_successfully_bound_entries(self):
        board = self.board()
        board.persist(dict(rev='', source=board.seed['basis'], plan=board.plan))
        request = dict(rev=board.rev, source=board.seed['basis'])
        a, b = [s['id'] for s in board.plan['shots']]
        job = board.start_queue(dict(**request, shots=[a, b]))
        self.assertEqual([a, b], [item['id'] for item in self.board().status()['pending']])
        with patch.object(board, 'render', side_effect=ValueError('测试失败')):
            with self.assertRaises(ValueError):
                board.queued_take(dict(**request, shot=b, queue=job))
        self.assertEqual('测试失败', self.board().status()['pending'][1]['error'])
        with self.assertRaisesRegex(ValueError, '队列已更新'):
            board.queued_take(dict(**request, shot=b, queue='other'))

        def fake_encode(shot, film, offset, video, music, destination, voice):
            destination.write_bytes(b'test')
            return 1

        with patch.object(storyboard.roughcut, 'encode', side_effect=fake_encode):
            board.queued_take(dict(**request, shot=a, queue=job))
        board = self.board()
        self.assertEqual([b], [item['id'] for item in board.status()['pending']])
        board.plan['shots'][1]['title'] = '已修改'
        self.assertEqual([], board.status()['pending'])
        with self.assertRaisesRegex(ValueError, '已更改'):
            board.queued_take(dict(**request, shot=b, queue=job))

    def test_handoff_is_versioned_and_does_not_publish(self):
        board = self.board()
        paths = [Path(handoff.export('sample', board, self.root / 'sheets')) for _ in range(2)]
        self.assertNotEqual(paths[0], paths[1])
        content = paths[0].read_text('utf-8')
        self.assertIn('19.1', content)
        self.assertIn('00:02.130', content)
        self.assertIn('待试制', content)
        self.assertNotIn('原始出处', content)
        self.assertFalse(board.path.exists())

    def test_sheet_separates_release_time_from_edit_order(self):
        board = self.board()
        before = handoff.sheet('sample', board)
        self.assertNotIn('原片定位', before)
        board.movie = self.root / 'out/movie.mp4'
        board.offset = 3
        board.seconds = 5.13
        for shot in board.plan['shots']:
            shot.update(media='film', keepAudio=True)
        board.plan['shots'].reverse()
        content = handoff.sheet('sample', board)
        self.assertIn('含 3 秒片头', content)
        self.assertIn('01　乙　00:00.000 – 00:00.960', content)
        self.assertIn('原片定位　00:04.170 – 00:05.130', content)
        self.assertIn('原片定位　00:03.000 – 00:04.170', content)
        self.assertNotIn('超出原片', content)
        board.seconds = 4.6
        self.assertIn('超出原片', handoff.sheet('sample', board))

    def test_asr_cache_is_content_bound_and_lazy(self):
        file = self.root / 'voice.wav'
        file.write_bytes(b'local-1')
        line = dict(id='a', text='零点，重合。', path=file)
        cache = self.root / 'cache'
        with (
            patch.object(spoken, 'recognizer', return_value=object()) as factory,
            patch.object(spoken, 'analyze', return_value=dict(transcript='灵点重合', envelope=[])),
        ):
            self.assertFalse(spoken.inspect([line], cache))
            with self.assertRaisesRegex(ValueError, '失效'):
                spoken.inspect([line], cache, ['outside'])
            scanned = spoken.inspect([line], cache, ['a'])
            self.assertEqual(scanned['a']['differences'], [dict(script='零', heard='灵', offset=0)])
            self.assertEqual(scanned, spoken.inspect([line], cache, ['a']))
            factory.assert_called_once()
            file.write_bytes(b'local-2')
            self.assertFalse(spoken.inspect([line], cache))

    @unittest.skipUnless(shutil.which('ffmpeg'), 'requires ffmpeg')
    def test_real_local_rehearsal_preserves_gaps(self):
        import numpy as np

        file = self.root / 'tone.wav'
        subprocess.run(
            [
                'ffmpeg',
                '-loglevel',
                'error',
                '-f',
                'lavfi',
                '-i',
                'sine=frequency=440:duration=0.3',
                str(file),
            ],
            check=True,
        )
        tracks = [dict(path=file, start=0.10, end=0.40), dict(path=file, start=0.70, end=1.0)]
        target = spoken.audition(tracks, 1.2, self.root / 'audio')
        with wave.open(str(target)) as f:
            self.assertEqual(f.getnframes(), 28800)
            samples = np.frombuffer(f.readframes(28800), dtype='<i2')
        self.assertTrue(np.any(samples[3000:8500]))
        self.assertFalse(np.any(samples[9600:16800]))
        self.assertTrue(np.any(samples[17300:23800]))
        self.assertFalse(np.any(samples[24000:]))
        self.assertEqual(target, spoken.audition(tracks, 1.2, self.root / 'audio'))
        self.assertFalse(bridge.read(self.root / 'never-created.json'))
