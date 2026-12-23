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
  Scan,
  MessageSquareText,
  Check,
  PanelsTopLeft,
  AudioLines,
} from 'lucide-react'
import { api, clock, type Project, type Picture, type Media, type AudioItem } from './types'
import type { BoardController } from './useBoard'
import { FrameMarkup } from './FrameMarkup'
import { VoiceJoin } from './VoiceJoin'
import { isolateSelection, matchShot, releasePosition, fmt, type Area, type Jump, type Mark } from './boardModel'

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
  board: BoardController
  jump?: Jump
  pauseRequest?: { at: number }
  clearPause: () => void
  openBoard: (key?: string, design?: boolean) => void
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

export function Player({
  p,
  initial,
  music,
  removeMusic,
  focus,
  job,
  busy,
  notify,
  added,
  board,
  jump,
  pauseRequest,
  clearPause,
  openBoard,
}: Props) {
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
  const [marking, annotate] = useState(false),
    [rect, setRect] = useState<Area | null>(null)
  const [note, setNote] = useState(''),
    [cited, setCited] = useState<Mark>()
  const before = useRef<number | null>(null)
  const [joining, setJoining] = useState(false)
  const resume = useRef<number | null>(null)
  const marks = (board.plan?.marks || []).filter((m) => m.stamp === board.data?.stamp && !selected)
  const src = selected || p.video
  const offset = !selected && p.clock && Math.abs(duration - p.clock.duration - 3) < 0.2 ? 3 : 0
  const body = at - offset
  const shots = selected ? [] : (p.clock?.shots ?? [])
  const active = shots.findLast((s) => body >= s.start) ?? shots[0]
  const cue = selected ? undefined : p.clock?.tracks.voice.find(
    (c) => body >= (c.spokenStart ?? c.start) && body < (c.spokenEnd ?? c.end),
  )?.text
  const clamp = (t: number) => Math.min(Math.max(t, 0), duration)
  const seek = (t: number) => {
    if (v.current) {
      v.current.currentTime = clamp(t)
      setAt(clamp(t))
    }
  }
  useEffect(() => {
    focus({ at, body: selected ? 0 : body, start, end, shot: active, cue, rect, selected: !!selected })
  }, [at, active, cue, start, end, selected, rect])
  function clear() {
    annotate(false)
    setRect(null)
    setNote('')
    setCited(undefined)
  }
  function showMark(mark: Mark) {
    if (!v.current) return
    v.current.pause()
    seek(mark.at)
    setStart(mark.start)
    setEnd(mark.end)
    setRect(mark.rect)
    setCited(mark)
    setNote(mark.text)
    annotate(true)
  }
  useEffect(() => {
    if (!jump) return
    if (selected) {
      setSelected('')
      return
    }
    if (duration) showMark(jump.mark)
  }, [jump?.key, duration])
  useEffect(() => {
    if (!pauseRequest || !duration || !board.data || selected) return
    v.current?.pause()
    seek(pauseRequest.at)
    setJoining(true)
    clearPause()
  }, [pauseRequest, duration, board.data, selected])
  function saveNote() {
    if (!note.trim() || !board.data || board.busy) return
    board.addMark({ at, start, end, rect, text: note.trim() }, clear)
  }
  function stripPoint(e: React.PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return clamp(((e.clientX - r.left) * duration) / r.width)
  }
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
    const t = resume.current ?? (selected || initial < 0 ? 0 : Math.min(releasePosition(initial, shots) + delta, Math.max(0, d - 0.1)))
    resume.current = null
    el.currentTime = t
    setAt(t)
    const scene = shots.find((s) => t - delta >= s.start && t - delta < s.end)
    const first = scene || shots[0]
    setStart(first ? first.start + delta : 0)
    setEnd(Math.min(d, first ? first.end + delta : d))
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
  function isolate() {
    if (!board.plan || !board.data || board.busy) return
    try {
      const result = isolateSelection(
        board.plan,
        board.data.stamp,
        offset,
        start,
        end,
        p.clock?.tracks.voice || [],
      )
      if (result.plan !== board.plan) {
        board.push(result.plan)
        notify('已将选段独立成镜，两侧和批注均保留。可撤销，原片不变。')
      }
      openBoard(result.shot.id, true)
    } catch (e) {
      notify((e as Error).message)
    }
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
          <select
            aria-label="成片和版本"
            value={selected}
            onChange={(e) => {
              clear()
              setPlaying(false)
              setSelected(e.target.value)
            }}
          >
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
        {!selected && (
          <>
            {p.delivered && !!board.data?.voice.length && (
              <button
                className="border open-join"
                title="调整词间停顿，试听后另存为完整视频"
                disabled={busy || !duration}
                onClick={() => {
                  v.current?.pause()
                  setAt(v.current?.currentTime ?? at)
                  setJoining(true)
                }}
              >
                <AudioLines />
                连读
              </button>
            )}
            <button
              className={marking ? 'on' : 'border'}
              disabled={!duration || !board.data}
              title="记录这一帧或框选画面"
              onClick={() => {
                if (marking) clear()
                else {
                  v.current?.pause()
                  annotate(true)
                }
              }}
            >
              <Scan />
              {marking ? '退出标注' : '标注'}
            </button>
            <button
              className="sub"
              disabled={!board.plan}
              title="查看分镜批注"
              onClick={() => openBoard(matchShot(board.plan?.shots || [], body)?.id)}
            >
              <MessageSquareText />
              {marks.length}
            </button>
          </>
        )}
        <button
          className="sub"
          onClick={() => api('folder', { id: p.id, output: true }).catch((e) => notify(String(e)))}
        >
          <FolderOpen />
          输出目录
        </button>
      </div>
      {joining && board.data && (
        <VoiceJoin
          id={p.id}
          board={board.data}
          at={at}
          close={() => setJoining(false)}
          save={(args, time) => {
            setJoining(false)
            job('正在重混配音并保存连读版', async () => {
              const item = await api<Media>('voice-version', args)
              resume.current = time
              added(item)
              setSelected(item.url)
              notify('已打开连读版，原成片和分镜保持不变。')
            })
          }}
        />
      )}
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
          onPlay={() => {
            setPlaying(true)
            clear()
          }}
          onPause={() => setPlaying(false)}
          onError={() => notify('无法播放这个文件，请检查本地媒体和编码')}
        />
        {marking && !selected && <FrameMarkup video={v} value={rect} change={setRect} />}
      </div>
      {marking && (
        <div className="line take-note">
          <small>{fmt(at)}</small>
          <input
            aria-label="画面批注"
            value={note}
            maxLength={4000}
            onChange={(e) => setNote(e.target.value)}
            placeholder="写下要改的细节，回车保存…"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) saveNote()
              if (e.key === 'Escape') clear()
            }}
          />
          {cited && (
            <button title="回到分镜" onClick={() => openBoard(cited.shot)}>
              <PanelsTopLeft />
              分镜
            </button>
          )}
          <button
            title="保存为新批注"
            disabled={!note.trim() || !!board.busy || (cited?.text === note && cited?.rect === rect)}
            className="primary"
            onClick={saveNote}
          >
            <Check />
            保存批注
          </button>
        </div>
      )}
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
        title="点击跳转，拖出区间选择片段"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          v.current?.pause()
          before.current = stripPoint(e)
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (before.current === null) return
          const t = stripPoint(e),
            a = before.current
          if (Math.abs(t - a) < 0.1) return
          setStart(Math.min(t, a))
          setEnd(Math.max(t, a))
        }}
        onPointerUp={(e) => {
          const a = before.current
          if (a === null) return
          before.current = null
          const t = stripPoint(e)
          if (Math.abs(a - t) > 0.1) {
            setStart(Math.min(a, t))
            setEnd(Math.max(a, t))
            seek(Math.min(a, t))
          } else seek(t)
        }}
        onPointerCancel={() => (before.current = null)}
      >
        <Frames src={src} />
        {duration > 0 && (
          <>
            <div
              className="bounds"
              style={{ left: (start / duration) * 100 + '%', width: ((end - start) / duration) * 100 + '%' }}
            />
            <div className="needle" style={{ left: (at / duration) * 100 + '%' }} />
            {marks.map((m) => (
              <button
                key={m.id}
                title={fmt(m.at) + ' · ' + m.text}
                className={'flag ' + (m.done ? 'done' : '')}
                style={{ left: Math.min(98, (m.at / duration) * 100) + '%' }}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => showMark(m)}
              >
                <MessageSquareText />
              </button>
            ))}
          </>
        )}
      </div>
      <div className="line cut">
        <small>
          {music
            ? '试听音乐不写入导出文件'
            : selected
              ? '切回当前成片可继续剪辑'
              : '拖动时间轴选段 · 截取保留原声'}
        </small>
        <div className="spacer" />
        <button
          className="border"
          disabled={busy || !!selected || !board.plan || !!board.busy || end - start < 0.09999}
          title="在分镜草稿中拆出选区，单独试改"
          onClick={isolate}
        >
          <PanelsTopLeft />
          选段试改
        </button>
        <button
          className="border"
          disabled={busy || !!selected || !p.clock || !p.composed || end - start < 0.1}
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
