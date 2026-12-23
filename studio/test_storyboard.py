"""Storyboard, timing, persistence and real audio/video tests using disposable data."""

import array
from copy import deepcopy
import json
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
import unittest

import bridge
import planning
import roughcut
import storyboard


def documents(text='# 测试\n\n## 甲 {#a}\n\n第一个问题。\n\n## 乙 {#b}\n\n第二个问题。\n'):
    return dict(
        script=dict(text=text, locked=False, hash=planning.digest(text)),
        direction=dict(text='|段落|观察任务及动作|节奏|\n|---|---|---|\n| a / b | 旋转到背面 | 留白 |\n'),
    )


def sample_clock():
    return dict(
        duration=2.13,
        mixOffset=0,
        shots=[dict(id='main', start=0, end=2.13)],
        tracks=dict(
            voice=[
                dict(id='a', text='第一个问题。', start=0.2, end=1),
                dict(id='b', text='第二个问题。', start=1.17, end=2.03),
            ]
        ),
    )


class Planning(unittest.TestCase):
    def test_director_ids_overlay_named_speech(self):
        plan, origin = planning.seed(documents(), sample_clock(), False)
        self.assertIn('导演稿', origin)
        a, b = plan['shots']
        self.assertEqual((a['title'], a['at'], a['duration']), ('甲', 0, 1.17))
        self.assertEqual((b['title'], b['visual'], b['sound']), ('乙', '旋转到背面', '留白'))
        self.assertAlmostEqual(b['at'] + b['duration'], 2.13)
        early, _ = planning.seed(documents(), None, False)
        self.assertEqual([s['cues'] for s in early['shots']], [['a'], ['b']])
        self.assertTrue(all(s['at'] is None for s in early['shots']))

    def test_stale_voice_and_insert(self):
        docs = documents('## 甲 {#a}\n\n改过。\n\n## 插入 {#c}\n\n新段落。\n\n## 乙 {#b}\n\n第二个问题。')
        plan, _ = planning.seed(docs, sample_clock(), False)
        self.assertEqual([s['at'] for s in plan['shots']], [None, None, 1.17])
        self.assertEqual(plan['shots'][1]['visual'], '')
        self.assertEqual(plan['shots'][1]['title'], '插入')

    def test_story_without_speech_and_timed_table(self):
        table = '|镜头 / 时间窗|目标|主体动作|非人声声音事件|\n|---|---|---|---|\n|00:01.1–00:02.8|过桥|跳过\\|落地|脚步|'
        plan, origin = planning.seed(dict(direction=dict(text=table)), None, True)
        (shot,) = plan['shots']
        self.assertEqual(
            (shot['at'], shot['duration'], shot['visual'], shot['media']), (1.1, 1.7, '跳过|落地', 'film')
        )
        self.assertFalse(shot['quote'])
        self.assertEqual(origin, '导演稿分镜表')

    def test_composition_dissolves_do_not_repeat_audio(self):
        clock = sample_clock()
        clock['shots'] = [dict(id='left', start=0, end=1.3), dict(id='right', start=1.17, end=2.13)]
        plan, _ = planning.seed(documents(), clock, True)
        self.assertEqual([s['duration'] for s in plan['shots']], [1.17, 0.96])
        self.assertEqual([s['visual'] for s in plan['shots']], ['旋转到背面'] * 2)

    def test_subframe_rounding_is_bounded(self):
        seconds = 0.311
        frames = sum(roughcut.window(dict(at=i * seconds, duration=seconds))[1] for i in range(500))
        self.assertEqual(frames, round(500 * seconds * roughcut.FPS))

    def test_thirty_fps_shared_cut_points_stay_adjacent_and_do_not_drift(self):
        clock = sample_clock()
        count = 300
        clock['duration'] = count * 10 / 30
        clock['shots'] = [dict(id=str(i), start=i/3, end=(i+1)/3) for i in range(count)]
        plan, _ = planning.seed(documents(), clock, True)
        shots = plan['shots']
        self.assertAlmostEqual(sum(s['duration'] for s in shots), clock['duration'])
        for a, b in zip(shots, shots[1:]):
            self.assertAlmostEqual(a['at'] + a['duration'], b['at'])

    def test_ignore_silent_padding_on_both_sides_of_frame_cut(self):
        clock = sample_clock()
        clock['shots'] = [dict(id='a', start=0, end=1.2), dict(id='b', start=1.2, end=2.13)]
        a, b = clock['tracks']['voice']
        a.update(end=1.22, spokenStart=.3, spokenEnd=1.)
        b.update(spokenStart=1.28, spokenEnd=2.)
        board, _ = planning.seed(documents(), clock, True)
        self.assertEqual([s['cues'] for s in board['shots']], [['a'], ['b']])
        b['spokenStart'] = 1.18
        board, _ = planning.seed(documents(), clock, True)
        self.assertEqual([s['cues'] for s in board['shots']], [['a','b'], ['b']])


class BoardTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.docs = documents()
        self.out = self.root / 'out'
        self.movie = self.out / 'renders/original.mp4'
        self.tracks = []

    def board(self):
        return storyboard.Board(self.out, self.movie, self.docs, sample_clock(), [], [], self.tracks)

    @staticmethod
    def request(b, **args):
        return dict(rev=b.rev, source=b.seed['basis'], **args)

    def test_revision_history_and_source_conflict(self):
        board = self.board()
        first = deepcopy(board.plan)
        first['shots'][0]['title'] = '保留手改'
        first['marks'].append(
            dict(
                id='note-1',
                shot=first['shots'][0]['id'],
                at=0.4,
                start=0,
                end=1,
                rect=dict(x=0.1, y=0.3, w=0.45, h=0.2),
                text='调整位置',
                stamp='',
                done=False,
            )
        )
        request = self.request(board, plan=first)
        board.persist(request)
        with self.assertRaises(ValueError):
            self.board().persist(request)
        board = self.board()
        old = board.rev
        newer = deepcopy(first)
        newer['shots'].reverse()
        board.persist(self.request(board, plan=newer))
        self.assertEqual(self.board().run(dict(op='board-history', version=old)), first)
        self.docs['direction']['text'] += '导演稿已改'
        latest = self.board()
        self.assertEqual(latest.status()['previous']['basis'], first['basis'])
        self.assertNotEqual(latest.seed['basis'], first['basis'])
        with self.assertRaises(ValueError):
            latest.persist(self.request(board, plan=first))
        with self.assertRaisesRegex(ValueError, '核对'):
            latest.assemble(self.request(latest))

    def test_validation_and_import(self):
        plan = self.board().plan
        for update in (
            dict(duration=0),
            dict(crop=dict(x=0.9, y=0, w=0.3, h=0.2)),
            dict(gain=float('nan')),
            dict(keepAudio=True, useVoice=True),
            dict(id='../escape'),
        ):
            bad = deepcopy(plan)
            bad['shots'][0].update(update)
            with self.assertRaises(ValueError):
                storyboard.validate(bad)
        img = self.root / '测试 图片.png'
        img.write_bytes(b'image')
        board = self.board()
        a, b = board.import_files([str(img), str(img)])
        self.assertEqual(a, b)
        img.write_bytes(b'new bytes')
        self.assertEqual(self.board().files[a].read_bytes(), b'image')

    def test_recordings_use_only_matching_build(self):
        src = self.root / 'src'
        src.mkdir()
        alt = self.out / 'project'
        alt.mkdir(parents=True)
        voice = dict(
            lines=[
                dict(
                    id='a',
                    text='声音',
                    file='a.wav',
                    start=0.2,
                    end=0.8,
                    words=[dict(text='声音', start=0.3, end=0.7)],
                )
            ]
        )
        clock = sample_clock()
        clock['mixOffset'] = 2
        for folder in (src, alt):
            (folder / 'voice-timings.json').write_text(json.dumps(voice))
        (alt / 'a.wav').write_bytes(b'audio')
        tracks, warning = bridge.recordings(src, clock, alt)
        self.assertEqual((tracks[0]['start'], tracks[0]['words'][0]['start'], warning), (2.2, 2.3, ''))
        (src / 'narration.json').write_text('{"lines":[]}')
        self.assertFalse(bridge.recordings(src, clock, alt)[0])
        (src / 'voice-timings.json').write_text(json.dumps(dict(lines=[dict(file='../outside.wav')])))
        self.assertTrue(bridge.recordings(src, clock, alt)[1])

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'requires ffmpeg')
    def test_local_voice_report_uses_only_verified_takes(self):
        for v in sample_clock()['tracks']['voice']:
            path = self.root / (v['id'] + '.wav')
            subprocess.run(
                ['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', str(path)],
                check=True,
            )
            self.tracks.append(dict(**v, path=path, words=[dict(start=v['start'], end=v['end'])]))
        board = self.board()
        req = self.request(board, op='board-voice-report', cue='b')
        report = board.run(req)
        self.assertIn('1.00 秒', report)
        self.assertIn('LUFS', report)
        self.assertIn('dBTP', report)
        self.assertIn('间隔 0.17 秒', report)
        self.assertIn('仅测量，未试听', report)
        self.assertNotIn(str(self.root), report)
        self.assertNotIn('间隔', board.run({**req, 'cue': 'a'}))
        with self.assertRaisesRegex(ValueError, '没有可检测'):
            board.run({**req, 'cue': '../outside.wav'})
        with self.assertRaisesRegex(ValueError, '重新载入'):
            board.run({**req, 'source': 'outdated'})

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'requires ffmpeg')
    def test_spoken_take_review_and_invalidation(self):
        def generate(path, source):
            subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', source, str(path)], check=True)

        for v in sample_clock()['tracks']['voice']:
            path = self.root / (v['id'] + '.wav')
            generate(path, 'sine=frequency=440:duration=1')
            self.tracks.append(dict(**v, path=path))
        # Replacing the slate by an imported picture also works on machines with no CJK fonts.
        still = self.root / 'frame.png'
        generate(still, 'color=red:s=320x180:d=0.04')
        asset = self.board().import_files([str(still)])[0]
        board = self.board()
        plan = deepcopy(board.plan)
        for shot in plan['shots']:
            shot.update(media=asset, crop=dict(x=0.2, y=0.2, w=0.6, h=0.6))
            self.assertTrue(shot['useVoice'])
        board.persist(self.request(board, plan=plan))
        board = self.board()
        with self.assertRaisesRegex(ValueError, '尚无已采用'):
            board.assemble(self.request(board))
        for shot in plan['shots']:
            shot['pick'] = board.render(self.request(board, shot=shot['id']))['id']
        board = self.board()
        board.persist(self.request(board, plan=plan))
        board = self.board()
        reel = board.assemble(self.request(board))
        file = board.root / 'reels' / (reel['id'] + '.mp4')
        info = roughcut.probe(file)
        self.assertFalse(self.movie.exists())
        self.assertEqual((info['frames'], info['videoStart'], info['audioStart']), (51, 0, 0))
        samples = array.array(
            'h',
            subprocess.check_output(
                ['ffmpeg', '-v', 'error', '-i', str(file), '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1']
            ),
        )
        self.assertLess(max(map(abs, samples[:1100])), 100)
        self.assertGreater(max(map(abs, samples[2500:3700])), 500)
        self.assertGreater(max(map(abs, samples[10700:13000])), 500)
        self.tracks[0]['path'].write_bytes(b'changed')
        changes = self.board().status()
        self.assertEqual(sum(t['current'] for t in changes['takes']), 1)
        self.assertEqual(len(changes['reels']), 1)

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'requires ffmpeg')
    def test_keep_movie_with_intro_and_music(self):
        self.movie.parent.mkdir(parents=True)
        subprocess.run(
            [
                'ffmpeg',
                '-v',
                'error',
                '-f',
                'lavfi',
                '-i',
                'testsrc2=s=320x180:r=30',
                '-f',
                'lavfi',
                '-i',
                'sine=frequency=660',
                '-t',
                '5.13',
                '-c:v',
                'libx264',
                '-c:a',
                'aac',
                str(self.movie),
            ],
            check=True,
        )
        music = self.root / 'music.wav'
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=0.2', str(music)],
            check=True,
        )
        before = self.movie.read_bytes()
        key = self.board().import_files([str(music)])[0]
        b = self.board()
        self.assertEqual(b.offset, 3)
        plan = deepcopy(b.plan)
        plan['shots'][0].update(music=key)
        b.persist(self.request(b, plan=plan))
        take = b.render(self.request(b, shot=plan['shots'][0]['id']))
        self.assertTrue(take['current'])
        self.assertEqual(self.movie.read_bytes(), before)
