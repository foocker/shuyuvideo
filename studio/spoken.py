"""Local narration checks. The desktop boundary only receives text and measurements."""

from __future__ import annotations

import json
import math
import os
import subprocess
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from tempfile import TemporaryDirectory

import audio_state
import manuscript
import planning

SCHEMA = 'shuyu-speech-check/v1'
MODEL = 'Systran/faster-whisper-small'


def recognizer():
    os.environ['HF_HUB_OFFLINE'] = '1'
    os.environ['HF_HUB_DISABLE_TELEMETRY'] = '1'
    try:
        from faster_whisper import WhisperModel
        from huggingface_hub import try_to_load_from_cache
    except ImportError as exc:
        raise ValueError('本地转写需要在根 .venv 安装 requirements-asr.txt。可继续使用逐句试听。') from exc
    custom = os.environ.get('SHUYU_WHISPER_MODEL')
    cached = try_to_load_from_cache(MODEL, 'model.bin') if not custom else None
    folder = Path(custom) if custom else Path(cached).parent if isinstance(cached, str) else None
    if not folder or not all((folder / f).is_file() for f in ('model.bin', 'tokenizer.json', 'config.json')):
        raise ValueError('未找到本地 Whisper 模型。请配置 SHUYU_WHISPER_MODEL 指向模型目录。')
    # An absolute directory and a local tokenizer prevent fallback to a model host.
    return WhisperModel(
        str(folder.resolve()),
        device='cpu',
        compute_type='int8',
        cpu_threads=min(8, os.cpu_count() or 2),
        local_files_only=True,
    )


def normalized(text):
    return ''.join(c for c in unicodedata.normalize('NFKC', text).lower() if c.isalnum())


def differences(written, recognized):
    left, right = normalized(written), normalized(recognized)
    edits = SequenceMatcher(None, left, right, autojunk=False)
    return [
        dict(script=left[i:j], heard=right[a:b], offset=i)
        for op, i, j, a, b in edits.get_opcodes()
        if op != 'equal'
    ]


def timing_risks(tracks):
    previous = None
    result = []
    for row in tracks:
        words = row.get('words') or []
        start = words[0]['start'] if words else row['start']
        end = words[-1]['end'] if words else row['end']
        gap = round(start - previous, 3) if previous is not None else None
        result.append(
            dict(
                id=row['id'],
                start=round(start, 3),
                end=round(end, 3),
                gap=gap,
                measured=bool(words),
                rate=round(len(normalized(row['text'])) / max(0.01, end - start), 2),
            )
        )
        previous = end
    return result


def analyze(path, model):
    import numpy as np

    proc = subprocess.run(
        [
            'ffmpeg',
            '-nostdin',
            '-v',
            'error',
            '-xerror',
            '-i',
            str(path),
            '-map',
            '0:a:0',
            '-ac',
            '1',
            '-ar',
            '16000',
            '-f',
            'f32le',
            '-',
        ],
        capture_output=True,
        timeout=90,
    )
    if proc.returncode or len(proc.stdout) < 640:
        raise ValueError('录音无法解码或太短，请检查本地音轨。')
    samples = np.frombuffer(proc.stdout, dtype='<f4')
    if not np.isfinite(samples).all():
        raise ValueError('音轨包含无效采样。')
    # Use energy for the displayed envelope and silence indicators, never for phonetic judgments.
    windows = samples[: len(samples) // 160 * 160].reshape(-1, 160)
    rms = np.sqrt(np.mean(windows**2, axis=1))
    voiced = np.flatnonzero(rms >= 10 ** (-45 / 20))
    envelope = [
        round(min(1, math.sqrt(float(np.max(block))) * 1.8), 3)
        for block in np.array_split(rms, min(110, len(rms)))
    ]
    text = ''
    if voiced.size:
        segments, _ = model.transcribe(
            samples,
            language='zh',
            beam_size=5,
            temperature=0,
            condition_on_previous_text=False,
            vad_filter=False,
            initial_prompt='以下是简体中文的数学讲解。',
        )
        text = ''.join(s.text for s in segments).strip()
    peak = float(np.max(np.abs(samples)))
    return dict(
        transcript=text,
        duration=round(len(samples) / 16000, 3),
        envelope=envelope,
        first=float(voiced[0] / 100) if voiced.size else None,
        last=float((voiced[-1] + 1) / 100) if voiced.size else None,
        peakDb=round(20 * math.log10(peak), 1) if peak else None,
    )


def cache_key(row):
    return planning.digest(
        [SCHEMA, MODEL, os.getenv('SHUYU_WHISPER_MODEL', ''), audio_state.file_hash(row['path']), row['text']]
    )


def mapped(cache, row):
    path = cache / (cache_key(row) + '.json')
    if path.is_symlink():
        raise ValueError('无效的转写缓存路径。')
    return path


def cached(path):
    if path.is_file() and path.stat().st_size <= 250_000:
        try:
            report = json.loads(path.read_text(encoding='utf-8'))
            if (
                isinstance(report, dict)
                and report.get('schema') == SCHEMA
                and isinstance(report.get('transcript'), str)
                and isinstance(report.get('envelope'), list)
            ):
                return report
        except (ValueError, OSError):
            pass


def inspect(tracks, folder, requested=()):
    """A partial job is resumable. Omit requested IDs to read cached text without loading ASR."""
    requested = set(requested)
    if requested.difference(r['id'] for r in tracks):
        raise ValueError('所选段落已失效，请重新核对分镜。')
    output, model = {}, None
    if not requested and not folder.exists():
        return output
    for row in tracks:
        path = mapped(folder, row)
        report = cached(path)
        if not report and row['id'] in requested:
            model = model or recognizer()
            report = analyze(row['path'], model)
            if path != mapped(folder, row):
                raise ValueError('录音在转写期间发生变化，请重新载入。')
            report['schema'] = SCHEMA
            report['differences'] = differences(row['text'], report['transcript'])
            folder.mkdir(parents=True, exist_ok=True)
            manuscript.atomic_write(path, json.dumps(report, ensure_ascii=False, allow_nan=False))
        if report:
            output[row['id']] = report
    return output


def audition(tracks, duration, folder):
    """Assemble the original verified narration clock, with gaps, for local seeking."""
    import numpy as np
    import soundfile as sf

    if not tracks or not math.isfinite(duration) or not 0 < duration <= 7200:
        raise ValueError('缺少可用的口播时间，或超过两小时。')
    rate = 24000

    def fingerprint():
        return planning.digest(
            [rate, duration, [[r['start'], r['end'], audio_state.file_hash(r['path'])] for r in tracks]]
        )

    stamp = fingerprint()
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / (stamp + '.wav')
    if target.is_symlink():
        raise ValueError('试听路径无效')
    if target.is_file() and target.stat().st_size == 44 + round(duration * rate) * 2:
        return target
    with TemporaryDirectory(dir=folder) as temp:
        path = Path(temp) / 'audition.wav'
        with sf.SoundFile(path, 'w+', samplerate=rate, channels=1, subtype='PCM_16') as out:
            frames = round(duration * rate)
            out.seek(frames - 1)
            out.write(np.zeros(1, dtype='float32'))
            for line in tracks:
                start = round(line['start'] * rate)
                length = min(frames, round(line['end'] * rate)) - start
                if start < 0 or length < 1:
                    raise ValueError('配音超出正文时钟，请核对口播。')
                data = subprocess.check_output(
                    [
                        'ffmpeg',
                        '-v',
                        'error',
                        '-nostdin',
                        '-xerror',
                        '-i',
                        str(line['path']),
                        '-map',
                        '0:a:0',
                        '-ac',
                        '1',
                        '-ar',
                        str(rate),
                        '-f',
                        'f32le',
                        '-',
                    ],
                    timeout=90,
                )
                samples = np.frombuffer(data, dtype='<f4')[:length]
                if not len(samples):
                    raise ValueError('检测到空录音')
                out.seek(start)
                previous = out.read(len(samples), dtype='float32')
                out.seek(start)
                out.write(previous + samples)
        if stamp != fingerprint():
            raise ValueError('录音已改变，请重新载入。')
        path.replace(target)
    return target
