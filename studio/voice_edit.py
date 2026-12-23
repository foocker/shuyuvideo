"""Local word-gap editing. Only the verified isolated narration is ever spliced."""
from datetime import datetime
import hashlib
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from uuid import uuid4

import soundfile as sf

import audio_state
import film_clock
import mix
import phrasing
import production
import remix
from storyboard import path_in
from validation import render_check


def recording(track, film):
    path = track['path']
    words = [{**w, 'start': round(w['start']-track['start'], 3),
              'end': round(w['end']-track['start'], 3)} for w in track['words']]
    # Reopen the original gap when adjusting a previously approved join. Never
    # infer an arbitrary media path from metadata or a renderer request.
    original = None
    if path.parent.name == 'phrasing' and path.is_relative_to(film):
        meta = audio_state.read_json(path.with_suffix('.json'))
        base = path.parent.parent
        for ext in ('.mp3', '.wav'):
            source = path_in(base, path.stem + ext)
            stamp = path_in(base, path.stem + '.json')
            if (source.is_file() and stamp.is_file()
                    and audio_state.file_hash(source) == meta['edit']['original']):
                raw = audio_state.read_json(stamp)
                if raw['text'] == track['text'] and [w['text'] for w in raw['words']] == [w['text'] for w in words]:
                    original = (source, raw['words'], meta['edit']['index'])
                break
    return path, words, original


def options(path, words, only=None):
    pcm = mix.decode(path, 1)[:, 0]
    intervals = phrasing.pauses(pcm, mix.SR)
    for i in range(len(words)-1):
        if only is not None and i != only:
            continue
        try:
            _, _, change = phrasing.join(pcm, words, i, mix.SR, intervals=intervals)
        except ValueError:
            continue
        yield dict(index=i, left=words[i]['text'], right=words[i+1]['text'],
                   seconds=change['boundary'], ms=change['quietMs'], approved=only is not None)


def run(req, board, film, out):
    if req.get('source') != board.seed['basis']:
        raise ValueError('成片或配音已变化，请刷新后再编辑')
    track = next((t for t in board.tracks if t['id'] == req.get('cue')), None)
    if not track:
        raise ValueError(board.warning or '没有可编辑的逐句配音')
    path, words, original = recording(track, film)
    if req['op'] == 'voice-pauses':
        choices = {c['index']: c for c in options(path, words)}
        if original:
            choices.update({c['index']: c for c in options(*original)})
        return [choices[i] for i in sorted(choices)]
    index = req['index']
    if original and original[2] == index:
        path, words = original[:2]
    pcm = mix.decode(path, 1)[:, 0]
    edited, updated, info = phrasing.join(pcm, words, index, mix.SR, req['keep'])
    if req['op'] == 'voice-preview':
        directory = path_in(out, 'studio', 'phrasing')
        directory.mkdir(parents=True, exist_ok=True)
        digest = hashlib.sha256(edited.tobytes()).hexdigest()
        take = path_in(directory, digest+'.wav')
        if not take.is_file():
            with TemporaryDirectory(dir=directory) as tmp:
                candidate = Path(tmp)/'preview.wav'
                sf.write(candidate, edited, mix.SR, subtype='PCM_24')
                candidate.replace(take)
        return dict(before=path.as_uri(), after=take.as_uri(), **info)
    if req['op'] != 'voice-version' or not board.movie:
        raise ValueError('需要已交付的成片')
    return export(req['id'], board, film, out, track, edited, updated, info)


def export(key, board, film, out, track, edited, words, info):
    movie = board.movie
    accepted = production.check_delivery(key)
    audio_state.validate_mix_state(film)
    if not (film/'assets/audio/mix-report.json').is_file():
        raise ValueError('请先完成本地混音')
    clock = film_clock.resolve(film)
    intro = accepted['measurements'].get('introSeconds', board.offset)
    duration = accepted['measurements']['videoDuration']
    offset = intro + clock['mixOffset']
    if offset < 0 or abs(duration-intro-clock['duration']) > render_check.SYNC_TOLERANCE:
        raise ValueError('成片与配音时钟不一致，请重新检查交付')
    versions = path_in(out, 'renders', 'versions')
    versions.mkdir(parents=True, exist_ok=True)
    folder = versions / ('voice-' + datetime.now().strftime('%Y%m%d-%H%M%S-') + uuid4().hex[:6])
    with TemporaryDirectory(dir=out, prefix='.voice-edit-') as temp:
        stage = Path(temp)
        package = stage/'version'
        package.mkdir()
        take = package/'voice.wav'
        sf.write(take, edited, mix.SR, subtype='PCM_24')
        target = package/movie.name
        if audio_state.file_hash(take) == audio_state.file_hash(track['path']):
            # This join is already in the master. Preserve the encoded intro as well.
            mix_report = audio_state.read_json(film/'assets/audio/mix-report.json')
            shutil.copyfile(movie, target)
            digest = remix.video_hash(target)
        else:
            mix_report = {}
            mix.build_mix(film, stage, mix_report, voice_override=(track['id'], take))
            if ('voiceOverride' not in mix_report or
                    abs(offset+mix_report['duration']-duration) > render_check.SYNC_TOLERANCE):
                raise ValueError('混音与成片时长不符')
            digest = remix.replace_soundtrack(movie, stage/'final-mix.wav', target, offset, duration)
        errors, summary = render_check.check(target, film, intro_seconds=intro,
                                            expected_fps=accepted['measurements']['fps'])
        if errors or not summary.get('audio'):
            raise ValueError('成片检查失败 ' + ' / '.join(errors))
        if audio_state.file_hash(movie) != accepted['video']['sha256']:
            raise ValueError('成片已更新，请刷新后重新导出')
        production.write_json(package/'edit.json', dict(cue=track['id'], words=words, change=info,
                              original=accepted['video'], picture=digest, mix=mix_report, measurements=summary))
        package.rename(folder)
    return dict(url=(folder/movie.name).as_uri(), name=folder.name, label='连读版')
