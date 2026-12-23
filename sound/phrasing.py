"""Close a measured pause in an isolated take, keeping the next phrase on its clock."""
import hashlib
import json


def selected_take(path, original):
    """Keep an approved local edit on rebuild, but never carry it over to another recording."""
    edited = path.parent / 'phrasing' / (path.stem + '.wav')
    stamp = edited.with_suffix('.json')
    if not stamp.is_file():
        return path, original
    take = json.loads(stamp.read_text(encoding='utf8'))
    if (take['fingerprint'] != original['fingerprint'] or
            take['edit']['original'] != original.get('audioSha256')):
        return path, original
    if (take['text'] != original['text'] or take['duration'] != original['duration']
            or not edited.is_file() or hashlib.sha256(edited.read_bytes()).hexdigest() != take['audioSha256']):
        raise ValueError(f'请检查本地连读版本 {edited.name}')
    return edited, take


def pauses(samples, rate):
    """Return quiet intervals as sample indices. Work on the dry voice, never on the score."""
    import numpy as np
    step = round(rate * .005)
    bins = samples[:len(samples)//step*step].reshape(-1, step)
    quiet = np.mean(bins**2, axis=1) < 10**(-48/10)
    edges = np.flatnonzero(np.diff(np.r_[0, quiet, 0])).reshape(-1, 2) * step
    return [(int(a), int(b)) for a, b in edges if b-a >= rate*.080]


def locate(words, index, intervals, rate):
    if type(index) is not int or not 0 <= index < len(words)-1:
        raise ValueError('请选择相邻的两个词')
    left, right = words[index:index+2]
    mid = (left['end'] + right['start']) / 2
    matches = [(a, b) for a, b in intervals
               if a/rate <= mid+.075 and b/rate >= mid-.075
               and a/rate > left['start']+.05 and b/rate < right['end']-.035
               and b-a <= rate*.5]
    if len(matches) != 1:
        raise ValueError('这里没有明确的词间停顿，已保留原音。请选择另一处。')
    return matches[0]


def join(samples, words, index, rate, keep_ms=0, *, intervals=None):
    """Blend adjacent syllables and put the recovered time in the next natural rest."""
    import numpy as np
    if intervals is None:
        intervals = pauses(samples, rate)
    a, b = locate(words, index, intervals, rate)
    if type(keep_ms) is not int or not 0 <= keep_ms <= 500 or keep_ms >= (b-a)*1000/rate-5:
        raise ValueError('保留时长应比原停顿至少短 5 毫秒')
    after = next(((s, t) for s, t in intervals if s >= b and t-s >= rate*.1
                  and s/rate >= words[index+1]['end']-.045), None)
    if after is None:
        raise ValueError('这句后面没有足够的留白，无法保持下一句同步')
    rest = sum(after)//2
    fade = round(.008*rate)
    if keep_ms:
        # Join inside the quiet part, retaining the requested silence.
        fade = min(fade, round(keep_ms*rate/1000))
        cut = b-a-round(keep_ms*rate/1000)
        start = (a+b-cut-fade)//2
    else:
        # Retain the following consonant. Match the phase at the end of the
        # preceding vowel within a 20 ms search window to avoid a click.
        lo = max(a-round(.031*rate), round((words[index]['start']+.04)*rate))
        ref = samples[b:b+fade]
        windows = np.lib.stride_tricks.sliding_window_view(samples[lo:a], fade)
        energy = np.mean(windows**2, axis=1)
        score = np.mean(windows*ref, axis=1) / np.sqrt(energy*np.mean(ref**2)+1e-16)
        score -= .018 * np.abs(10*np.log10(energy+1e-12)+29)
        start = lo + int(np.argmax(score))
        cut = b-start
    out = samples.copy()
    ramp = .5-.5*np.cos(np.linspace(0, np.pi, fade))
    out[start:start+fade] = samples[start:start+fade]*(1-ramp) + samples[start+cut:start+cut+fade]*ramp
    out[start+fade:rest-cut] = samples[start+cut+fade:rest]
    out[rest-cut:rest] = 0
    pad = round(.004*rate)
    out[rest-cut-pad:rest-cut] *= np.linspace(1, 0, pad)
    out[rest:rest+pad] *= np.linspace(0, 1, pad)
    updated = [dict(w) for w in words]
    boundary = round((start+fade/2)/rate, 3)
    updated[index]['end'] = round(boundary-keep_ms/2000, 3)
    for i in range(index+1, len(words)):
        w = updated[i]
        if w['start'] >= rest/rate:
            break
        if w['end'] > rest/rate:
            raise ValueError('停顿与词时间不一致，无法安全连读')
        w['start'] = round(boundary+keep_ms/2000, 3) if i == index+1 else round(w['start']-cut/rate, 3)
        w['end'] = round(w['end']-cut/rate, 3)
        if w['end'] <= w['start']:
            raise ValueError('词时间不足，无法安全连读')
    info = dict(index=index, quietMs=round((b-a)*1000/rate), keptMs=keep_ms,
                shiftedMs=round(cut*1000/rate, 2), boundary=boundary, resume=round(rest/rate, 3))
    return out, updated, info
