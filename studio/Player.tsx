import { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Maximize,
  Scissors,
  Clapperboard,
  FolderOpen,
  Music2,
  X,
  ChevronDown,
} from 'lucide-react'
import { api, clock, type Project, type Picture, type Media, type AudioItem } from './types'

type Props = {
  p: Project
  initial: number
  music?: AudioItem
  removeMusic: () => void
  focus: (v: Picture) => void
  job: (label: string, fn: () => Promise<void>) => void
  busy: boolean
  notify: (v: string) => void
  added: (item: Media) => void
}

function Frames({ src }: { src: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const video = document.createElement('video')
    const ctx = ref.current!.getContext('2d')!
    let i = 0
    setLoading(true)
    ctx.clearRect(0, 0, 1728, 81)
    video.muted = true
    video.onloadedmetadata = () => {
      video.currentTime = video.duration / 24
    }
    video.onseeked = () => {
      ctx.drawImage(video, i * 144, 0, 144, 81)
      if (++i < 12) video.currentTime = (video.duration * (i + 0.5)) / 12
      else {
        setLoading(false)
        video.removeAttribute('src')
      }
    }
    video.src = src
    return () => {
      video.onseeked = video.onloadedmetadata = null
      video.removeAttribute('src')
      video.load()
    }
  }, [src])
  return (
    <>
      <canvas ref={ref} className={loading ? 'loading' : ''} width="1728" height="81" />
      {loading && <span className="loading-text">正在提取关键帧…</span>}
    </>
  )
}

export function Player({ p, initial, music, removeMusic, focus, job, busy, notify, added }: Props) {
  const v = useRef<HTMLVideoElement>(null),
    bg = useRef<HTMLAudioElement>(null)
  const [selected, setSelected] = useState(''),
    [at, setAt] = useState(0),
    [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false),
    [muted, setMuted] = useState(false),
    [gain, setGain] = useState(0.12)
  const [start, setStart] = useState(0),
    [end, setEnd] = useState(0)
  const src = selected || p.video
  const offset = !selected && p.clock && Math.abs(duration - p.clock.duration - 3) < 0.2 ? 3 : 0
  const body = at - offset
  const shots = selected ? [] : (p.clock?.shots ?? [])
  const active = shots.findLast((s) => body >= s.start) ?? shots[0]
  const cue = selected ? undefined : p.clock?.tracks.voice.find((c) => body >= c.start && body < c.end)?.text
  const clamp = (t: number) => Math.min(Math.max(t, 0), duration)
  const seek = (t: number) => {
    if (v.current) {
      v.current.currentTime = clamp(t)
      setAt(clamp(t))
    }
  }
  useEffect(() => {
    focus({ at, body: selected ? 0 : body, start, end, shot: active, cue })
  }, [Math.floor(at), active, cue, start, end, selected])
  useEffect(() => {
    if (bg.current) bg.current.volume = gain
  }, [gain, music])
  useEffect(() => {
    const el = bg.current
    if (!el) return
    if (playing && !muted) el.play().catch(() => notify('无法试听音乐'))
    else el.pause()
  }, [playing, muted, music])
  function metadata() {
    const el = v.current!,
      d = el.duration
    if (!Number.isFinite(d)) return
    setDuration(d)
    const delta = p.clock && Math.abs(d - p.clock.duration - 3) < 0.2 ? 3 : 0
    const t = selected || !initial ? 0 : Math.min(initial + delta, Math.max(0, d - 0.1))
    el.currentTime = t
    setAt(t)
    const scene = shots.find((s) => t - delta >= s.start && t - delta < s.end)
    setStart(scene ? scene.start + delta : 0)
    setEnd(Math.min(d, scene ? scene.end + delta : d))
  }
  function go(i: number) {
    const shot = shots[i]
    if (!shot) return
    seek(shot.start + offset + 0.01)
    setStart(shot.start + offset)
    setEnd(clamp(shot.end + offset))
  }
  function cut(op: 'clip' | 'draft') {
    const limit = p.clock?.duration ?? 0
    if (op === 'draft' && (start < offset || end - offset > limit + 0.1))
      return notify('源稿样片只支持正文，请把入点移到片头之后')
    job(op === 'clip' ? '正在导出片段' : '正在从项目源文件渲染', async () => {
      const args =
        op === 'clip' ? { start, end } : { start: start - offset, end: Math.min(limit, end - offset) }
      const item = await api<Media>(op, { id: p.id, ...args })
      added(item)
      setSelected(item.url)
      notify('已保存至作品输出目录，原片不变')
    })
  }
  if (!src)
    return (
      <div className="empty">
        <Clapperboard size={34} />
        <h2>还没有成片</h2>
        <p>可先完成文稿和分镜，渲染后的成片会出现在这里。</p>
      </div>
    )
  return (
    <div className="player">
      <div className="line player-head">
        <strong>视频预览</strong>
        <label className="select">
          <select aria-label="成片和版本" value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value="">当前成片</option>
            {p.versions.map((x) => (
              <option key={x.url} value={x.url}>
                {x.label} · {x.name}
              </option>
            ))}
          </select>
          <ChevronDown />
        </label>
        <div className="spacer" />
        <button
          className="sub"
          onClick={() => api('folder', { id: p.id, output: true }).catch((e) => notify(String(e)))}
        >
          <FolderOpen />
          输出目录
        </button>
      </div>
      <div className="screen">
        <video
          key={src}
          ref={v}
          src={src}
          muted={muted}
          playsInline
          onLoadedMetadata={metadata}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
          onClick={() => {
            const el = v.current!
            el.paused ? el.play() : el.pause()
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => notify('无法播放这个文件，请检查本地媒体和编码')}
        />
      </div>
      <div className="line transport">
        <button title="上个镜头" disabled={!active || active.index <= 1} onClick={() => go(active.index - 2)}>
          <SkipBack />
        </button>
        <button className="play" title={playing ? '暂停' : '播放'} onClick={() => v.current!.click()}>
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          title="下个镜头"
          disabled={!active || active.index >= shots.length}
          onClick={() => go(active.index)}
        >
          <SkipForward />
        </button>
        <span className="time">
          {clock(at)} <i>/ {clock(duration)}</i>
        </span>
        <input
          type="range"
          min="0"
          max={duration || 1}
          step=".01"
          value={at}
          aria-label="播放进度"
          onChange={(e) => seek(+e.target.value)}
        />
        <button title="切换静音" onClick={() => setMuted(!muted)}>
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <button title="全屏" onClick={() => v.current?.requestFullscreen()}>
          <Maximize />
        </button>
      </div>
      {music && (
        <div className="line music">
          <Music2 />
          <span>叠加试听 · {music.title}</span>
          <audio ref={bg} src={music.url} loop />
          <input
            type="range"
            min="0"
            max=".6"
            step=".01"
            value={gain}
            aria-label="音乐音量"
            onChange={(e) => setGain(+e.target.value)}
          />
          <button onClick={removeMusic}>
            <X />
          </button>
        </div>
      )}
      <div className="editor-bar line">
        {active ? (
          <label className="select shot">
            <select aria-label="跳到镜头" value={active.index} onChange={(e) => go(+e.target.value - 1)}>
              {shots.map((s) => (
                <option key={s.id} value={s.index}>
                  {String(s.index).padStart(2, '0')}　{s.action || s.subject || s.id}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        ) : (
          <small>{selected ? '独立版本' : p.warning ? '无标准分镜，可手动选段' : '手动选段'}</small>
        )}
        <div className="spacer" />
        <small>{Math.max(0, end - start).toFixed(1)} 秒</small>
        <button
          className="border"
          title="将播放位置设为入点"
          onClick={() => {
            setStart(at)
            if (at >= end) setEnd(duration)
          }}
        >
          入 {clock(start)}
        </button>
        <button
          className="border"
          title="将播放位置设为出点"
          onClick={() => {
            setEnd(at)
            if (at <= start) setStart(0)
          }}
        >
          出 {clock(end)}
        </button>
      </div>
      <div
        className="strip"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          seek(((e.clientX - rect.left) / rect.width) * duration)
        }}
      >
        <Frames src={src} />
        {duration > 0 && (
          <>
            <div
              className="bounds"
              style={{ left: (start / duration) * 100 + '%', width: ((end - start) / duration) * 100 + '%' }}
            />
            <div className="needle" style={{ left: (at / duration) * 100 + '%' }} />
          </>
        )}
      </div>
      <div className="line cut">
        <small>
          {music
            ? '试听音乐不写入导出文件'
            : selected
              ? '切回当前成片可继续剪辑'
              : '从已渲染成片截取，保留原声'}
        </small>
        <div className="spacer" />
        <button
          className="border"
          disabled={busy || !!selected || !p.clock || end - start < 0.1}
          title="使用项目源文件重渲染选区"
          onClick={() => cut('draft')}
        >
          <Clapperboard />
          源稿样片
        </button>
        <button
          className="primary"
          disabled={busy || !!selected || end - start < 0.1}
          onClick={() => cut('clip')}
        >
          <Scissors />
          导出片段
        </button>
      </div>
    </div>
  )
}
