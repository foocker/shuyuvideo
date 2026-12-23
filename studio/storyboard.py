"""Project-scoped storyboard, media references, immutable takes and review cuts."""

from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re
import shutil
from uuid import uuid4

import manuscript
import planning
import roughcut
import spoken
from film_clock import speech_overlaps

TOKEN = re.compile(r'[a-z0-9][a-z0-9_-]{0,80}')
STILL = {'.jpg', '.jpeg', '.png', '.webp'}
VIDEO = {'.mp4', '.mov', '.m4v', '.webm'}
AUDIO = {'.wav', '.flac', '.mp3', '.m4a', '.ogg'}
SCHEMA = 'shuyu-studio-board/v1'


def load(file, fallback=None):
    if not file.exists():
        return fallback
    return json.loads(file.read_text(encoding='utf-8-sig'))


def write(file, value):
    manuscript.atomic_write(file, json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + '\n')


def token(key):
    if not isinstance(key, str) or not TOKEN.fullmatch(key):
        raise ValueError('无效的镜头、样片或版本编号')
    return key


def path_in(root, *parts):
    path = root.joinpath(*parts)
    if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()):
        raise ValueError('分镜文件路径无效')
    return path


def number(value, low, high):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError(f'数值须在 {low:g} 到 {high:g} 之间')
    return value


def string(value, limit=20000):
    if not isinstance(value, str) or len(value) > limit or '\x00' in value:
        raise ValueError('请检查分镜文字的内容和长度')
    return value


def box(value):
    if value is None:
        return None
    area = {k: number(value[k], 0 if k in ('x', 'y') else 0.01, 1) for k in ('x', 'y', 'w', 'h')}
    if area['x'] + area['w'] > 1.000001 or area['y'] + area['h'] > 1.000001:
        raise ValueError('选框超出画面')
    return area


def validate(plan):
    if len(plan['shots']) > 600 or len(plan['marks']) > 4000:
        raise ValueError('超过单部作品的镜头或批注上限')
    ids = set()
    shots = []
    for row in plan['shots']:
        key = token(row['id'])
        if key in ids:
            raise ValueError('镜头编号重复')
        ids.add(key)
        if not string(row['title'], 150).strip():
            raise ValueError('请填写镜头名称')
        shot = {
            k: string(row[k])
            for k in ('link', 'title', 'quote', 'goal', 'visual', 'sound', 'media', 'music', 'pick')
        }
        if shot['pick']:
            token(shot['pick'])
        shot.update(
            id=key,
            duration=number(row['duration'], 0.1, 3600),
            at=None if row['at'] is None else number(row['at'], 0, 86400),
            inPoint=number(row['inPoint'], 0, 86400),
            gain=number(row['gain'], 0, 1),
            crop=box(row['crop']),
            keepAudio=row['keepAudio'] is True,
            useVoice=row.get('useVoice') is True,
            cues=[string(v, 160) for v in row['cues']],
        )
        if (shot['media'] == 'film' or shot['keepAudio'] or shot['useVoice']) and shot['at'] is None:
            raise ValueError('使用成片或配音时需要起始时间')
        if shot['keepAudio'] and shot['useVoice']:
            raise ValueError('请在原片混音和逐句配音中选择一种')
        shots.append(shot)
    marks = []
    for row in plan['marks']:
        if token(row['id']) in ids:
            raise ValueError('批注编号重复')
        ids.add(row['id'])
        a = number(row['start'], 0, 86400)
        b = number(row['end'], a, 86400)
        marks.append(
            dict(
                id=row['id'],
                shot=string(row['shot'], 90),
                start=a,
                end=b,
                at=number(row['at'], 0, 86400),
                rect=box(row['rect']),
                stamp=string(row['stamp'], 90),
                text=string(row['text'], 4000),
                done=row['done'] is True,
            )
        )
    clean = dict(basis=string(plan['basis'], 80), shots=shots, marks=marks)
    if len(json.dumps(clean, ensure_ascii=False)) > 4_000_000:
        raise ValueError('分镜记录过大')
    return clean


def stamp(file):
    if not file or not file.is_file():
        return ''
    stat = file.stat()
    return planning.digest([stat.st_size, stat.st_mtime_ns, stat.st_ino])[:22]


def now():
    return datetime.now(timezone.utc).isoformat(timespec='milliseconds')


class Board:
    def __init__(self, out, movie, docs, clock, visuals, sounds, tracks=(), warning='', *, outline=None):
        self.outline = outline or dict(groups=[])
        self.speech = path_in(out, 'studio', 'speech')
        self.root = path_in(out, 'studio', 'board')
        self.path = path_in(self.root, 'plan.json')
        self.queue_path = path_in(self.root, 'queue.json')
        self.movie = (
            movie if movie and movie.is_file() and movie.resolve().is_relative_to(out.resolve()) else None
        )
        self.stamp = stamp(self.movie)
        self.seconds = 0
        if self.movie:
            meta = load(path_in(self.root, 'duration.json'), {})
            if meta.get('stamp') == self.stamp:
                self.seconds = meta['seconds']
            else:
                self.seconds = roughcut.probe(self.movie)['seconds']
        self.offset = 3 if clock and abs(self.seconds - clock['duration'] - 3) < 0.2 else 0
        self.seed, self.origin = planning.seed(docs, clock, bool(self.movie))
        self.tracks = list(tracks)
        self.warning = warning
        for shot in self.seed['shots']:
            shot['useVoice'] = bool(not self.movie and self.voices(shot))
        self.seed['basis'] = planning.digest([self.seed['basis'], self.stamp, self.voice_stamps(self.tracks)])
        self.seed = validate(self.seed)
        self.draft = load(self.path, {})
        if self.draft and self.draft.get('schema') != SCHEMA:
            raise ValueError('分镜格式不兼容，请保留原文件后检查')
        self.plan = validate(self.draft.get('plan', self.seed))
        self.rev = self.draft.get('rev', '')
        self.previous = self.draft.get(
            'seed', self.seed if self.seed['basis'] == self.plan['basis'] else None
        )
        self.assets = {}
        self.files = {}
        for item in [*visuals, *sounds]:
            self.register(item['path'], {k: v for k, v in item.items() if k != 'path'})
        folder = path_in(self.root, 'imports')
        for record in folder.glob('*.json'):
            meta = load(path_in(folder, record.name))
            file = path_in(folder, meta['file'])
            if file.is_file() and file.suffix.lower() in STILL | VIDEO | AUDIO:
                self.register(
                    file,
                    dict(
                        id='local-' + record.stem,
                        title=meta['name'],
                        category=meta['category'],
                        license='本地导入 · 请核对使用授权',
                    ),
                )
        self.takes = self.receipts('takes')
        self.reels = self.receipts('reels')

    def register(self, file, item):
        key = item['id']
        self.assets[key] = {**item, 'url': file.resolve().as_uri()}
        self.files[key] = file

    def voices(self, shot):
        if shot['at'] is None:
            return []
        start, frames = roughcut.window(shot)
        return [r for r in self.tracks if speech_overlaps(r, start, start + frames / roughcut.FPS)]

    @staticmethod
    def voice_stamps(tracks):
        return [[r['id'], r['start'], r['end'], stamp(r['path'])] for r in tracks]

    def voice_report(self, req):
        """Measure one verified local take. Never accept a path from the renderer."""
        from mix import loudness

        if req['source'] != self.seed['basis']:
            raise ValueError('配音或稿件已变化，请重新载入后再检测。')
        index = next((i for i, row in enumerate(self.tracks) if row['id'] == req['cue']), None)
        if index is None:
            raise ValueError(self.warning or '当前没有可检测的配音。')
        line = self.tracks[index]
        path = line['path']
        before = stamp(path)
        info = roughcut.probe(path)
        if not info['audio']:
            raise ValueError('此文件没有音轨。')
        levels = loudness(path)
        if before != stamp(path):
            raise ValueError('检测中录音发生变化，请重新载入。')

        def level(key, unit):
            value = levels[key]
            return f'{value:.1f} {unit}' if math.isfinite(value) else '无法测得'

        parts = [
            f'原始配音 {info["seconds"]:.2f} 秒',
            f'综合响度 {level("integratedLufs", "LUFS")}',
            f'真峰值 {level("truePeakDbtp", "dBTP")}',
        ]
        if index and line.get('words') and self.tracks[index - 1].get('words'):
            gap = line['words'][0]['start'] - self.tracks[index - 1]['words'][-1]['end']
            parts.append(
                f'词时间显示与上句间隔 {gap:.2f} 秒' if gap >= 0 else f'词时间显示与上句重叠 {-gap:.2f} 秒'
            )
        return '，'.join(parts) + '。仅测量，未试听。'

    def receipts(self, name):
        folder = path_in(self.root, name)
        values = []
        for record in folder.glob('*.json'):
            media = path_in(folder, record.stem + '.mp4')
            if not TOKEN.fullmatch(record.stem) or not media.is_file():
                continue
            receipt = load(path_in(folder, record.name))
            if receipt['id'] != record.stem or receipt.get('fileStamp') != stamp(media):
                continue
            values.append({**receipt, 'url': media.as_uri()})
        return sorted(values, key=lambda row: row['date'], reverse=True)

    def fingerprint(self, shot):
        fields = {k: v for k, v in shot.items() if k != 'pick'}
        film = shot['media'] == 'film' or shot['keepAudio']
        if fields.pop('useVoice', False):
            fields['useVoice'] = self.voice_stamps(self.voices(shot))
        return planning.digest(
            [
                fields,
                stamp(self.movie) if film else '',
                stamp(self.files.get(shot['media'])),
                stamp(self.files.get(shot['music'])),
                self.offset if film else 0,
            ]
        )

    def take_for(self, shot):
        return next(
            (
                t
                for t in self.takes
                if t['id'] == shot['pick']
                and t['shot'] == shot['id']
                and t['fingerprint'] == self.fingerprint(shot)
            ),
            None,
        )

    def status(self):
        shots = {s['id']: self.fingerprint(s) for s in self.plan['shots']}
        history = path_in(self.root, 'history')
        tracks = [
            {**{k: v for k, v in r.items() if k != 'path'}, 'url': r['path'].as_uri()} for r in self.tracks
        ]
        return dict(
            rev=self.rev,
            plan=self.plan,
            seed=self.seed,
            origin=self.origin,
            previous=self.previous,
            voice=tracks,
            speech=spoken.inspect(self.tracks, self.speech),
            pending=self.pending_jobs(shots),
            pacing=spoken.timing_risks(self.tracks),
            outline=self.outline,
            warning=self.warning,
            stamp=self.stamp,
            seconds=self.seconds,
            offset=self.offset,
            assets=list(self.assets.values()),
            takes=[{**t, 'current': shots.get(t['shot']) == t['fingerprint']} for t in self.takes],
            reels=self.reels,
            history=sorted([p.stem for p in history.glob('*.json')], reverse=True)[:100],
        )

    def start_queue(self, req):
        self.check_revision(req)
        if self.plan['basis'] != self.seed['basis']:
            raise ValueError('请先核对稿件和配音变更。')
        selected = req['shots']
        if not isinstance(selected, list) or not selected or len(set(selected)) != len(selected):
            raise ValueError('请检查队列中的镜头编号。')
        indexed = {s['id']: s for s in self.plan['shots']}
        if any(k not in indexed for k in selected):
            raise ValueError('未找到队列中的镜头。')
        job = dict(
            id=uuid4().hex,
            source=self.seed['basis'],
            created=now(),
            previous=[t['id'] for t in self.takes],
            failures={},
            items={k: self.fingerprint(indexed[k]) for k in selected},
        )
        write(self.queue_path, job)
        return job['id']

    def pending_jobs(self, shots):
        job = load(self.queue_path, {})
        if not job or job.get('source') != self.seed['basis']:
            return []
        earlier = set(job['previous'])
        finished = {
            t['shot']
            for t in self.takes
            if t['id'] not in earlier and shots.get(t['shot']) == t['fingerprint']
        }
        return [
            dict(id=key, error=job['failures'].get(key, ''))
            for key, sig in job['items'].items()
            if key not in finished and shots.get(key) == sig
        ]

    def queued_take(self, req):
        job = load(self.queue_path, {})
        key = req['shot']
        if not job or job['id'] != req['queue'] or key not in job['items']:
            raise ValueError('试制队列已更新，重新载入后再继续。')
        shot = next((s for s in self.plan['shots'] if s['id'] == key), None)
        if not shot or self.fingerprint(shot) != job['items'][key]:
            raise ValueError('素材或镜头设置已更改，请重新选择镜头。')
        try:
            return self.render(req)
        except Exception as exc:
            job['failures'][key] = str(exc)[-600:]
            write(self.queue_path, job)
            raise

    def check_revision(self, req):
        if req['rev'] != self.rev or req['source'] != self.seed['basis']:
            raise ValueError('文稿、成片或分镜已在其他位置改动。请重新载入作品再合并。')

    def persist(self, req):
        self.check_revision(req)
        plan = validate(req['plan'])
        for shot in plan['shots']:
            if shot['pick'] and not self.take_for(shot):
                # Never silently reapprove an edited or missing version.
                shot['pick'] = ''
        if self.rev and plan == self.plan:
            return
        if self.rev:
            write(path_in(self.root, 'history', token(self.rev) + '.json'), self.draft)
        self.rev = datetime.now().strftime('%Y%m%d-%H%M%S-%f')
        self.plan = plan
        if plan['basis'] == self.seed['basis']:
            self.previous = self.seed
        elif self.previous and self.previous['basis'] != plan['basis']:
            self.previous = None
        self.draft = dict(schema=SCHEMA, rev=self.rev, plan=plan, seed=self.previous)
        write(self.path, self.draft)
        if self.seconds:
            write(path_in(self.root, 'duration.json'), dict(stamp=self.stamp, seconds=self.seconds))

    def import_files(self, paths):
        folder = path_in(self.root, 'imports')
        folder.mkdir(parents=True, exist_ok=True)
        result = []
        for value in paths:
            source = Path(value)
            ext = source.suffix.lower()
            if not source.is_file() or ext not in STILL | VIDEO | AUDIO:
                raise ValueError('仅支持本地图片、音频和视频')
            category = '图片' if ext in STILL else '视频' if ext in VIDEO else '音乐'
            hasher = hashlib.sha256()
            with source.open('rb') as f:
                for part in iter(lambda: f.read(1024 * 1024), b''):
                    hasher.update(part)
            key = hasher.hexdigest()
            dest = path_in(folder, key + ext)
            if not dest.exists():
                pending = folder / (uuid4().hex + '.part')
                try:
                    shutil.copyfile(source, pending)
                    pending.replace(dest)
                finally:
                    pending.unlink(missing_ok=True)
            write(path_in(folder, key + '.json'), dict(name=source.name, category=category, file=dest.name))
            result.append('local-' + key)
        return result

    def render(self, req):
        self.check_revision(req)
        shot = next((s for s in self.plan['shots'] if s['id'] == req['shot']), None)
        if not shot:
            raise ValueError('未找到要制作的镜头')
        source = shot['media']
        video = self.movie if source == 'film' else self.files.get(source)
        if source != 'card' and (not video or video.suffix.lower() not in STILL | VIDEO):
            raise ValueError('画面素材缺失，请重新指定')
        if (source == 'film' or shot['keepAudio']) and (
            not self.movie or shot['at'] + self.offset + shot['duration'] > self.seconds + 0.12
        ):
            raise ValueError('镜头超出原片时长，请调整起点或时长')
        voice = self.voices(shot) if shot['useVoice'] else []
        if shot['useVoice'] and not voice:
            raise ValueError('该时段没有可用配音，请核对文稿、时间和配音文件')
        music = self.files.get(shot['music'])
        if shot['music'] and (not music or music.suffix.lower() not in AUDIO):
            raise ValueError('音频素材缺失，请重新指定')
        sig = self.fingerprint(shot)
        file = path_in(self.root, 'takes', uuid4().hex + '.mp4')
        file.parent.mkdir(parents=True, exist_ok=True)
        try:
            length = roughcut.encode(shot, self.movie, self.offset, video, music, file, voice)
            if sig != self.fingerprint(shot) or self.stamp != stamp(self.movie):
                raise ValueError('素材在试制中改变，请重新试制')
            receipt = dict(
                id=file.stem,
                shot=shot['id'],
                date=now(),
                fingerprint=sig,
                duration=length,
                settings=shot,
                fileStamp=stamp(file),
            )
            write(file.with_suffix('.json'), receipt)
        except Exception:
            file.unlink(missing_ok=True)
            raise
        return {**receipt, 'url': file.as_uri(), 'current': True}

    def assemble(self, req):
        self.check_revision(req)
        if self.plan['basis'] != self.seed['basis']:
            raise ValueError('请先核对分镜来源变更')
        paths, selected = [], []
        for i, shot in enumerate(self.plan['shots'], 1):
            take = self.take_for(shot)
            if not take:
                raise ValueError(f'第 {i} 镜尚无已采用的有效版本')
            paths.append(
                (
                    path_in(self.root, 'takes', token(take['id']) + '.mp4'),
                    round(take['duration'] * roughcut.FPS),
                )
            )
            selected.append(take['id'])
        if not paths:
            raise ValueError('还没有分镜')
        file = path_in(self.root, 'reels', uuid4().hex + '.mp4')
        file.parent.mkdir(parents=True, exist_ok=True)
        try:
            length = roughcut.assemble(paths, file)
            receipt = dict(id=file.stem, date=now(), takes=selected, duration=length, fileStamp=stamp(file))
            write(file.with_suffix('.json'), receipt)
        except Exception:
            file.unlink(missing_ok=True)
            raise
        return {**receipt, 'url': file.as_uri()}

    def run(self, req):
        op = req['op']
        if op == 'board':
            return self.status()
        if op == 'board-voice-report':
            return self.voice_report(req)
        if op == 'board-save':
            self.persist(req)
            return self.status()
        if op == 'board-history':
            return validate(load(path_in(self.root, 'history', token(req['version']) + '.json'))['plan'])
        if op == 'board-import':
            return self.import_files(req['paths'])
        if op == 'board-queue':
            return self.start_queue(req)
        if op == 'board-take':
            return self.queued_take(req) if req.get('queue') else self.render(req)
        if op == 'board-assemble':
            return self.assemble(req)
        raise ValueError('未知分镜操作')
