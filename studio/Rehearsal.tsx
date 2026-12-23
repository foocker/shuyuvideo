import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, Pause, Play, Repeat, SkipBack, SkipForward } from 'lucide-react'
import { api, message } from './types'
import { fmt, type BoardState, type Card } from './boardModel'
import { envelope, speechSpan } from './cutList'

type Props = {
  state: BoardState
  project: string
  duration: number
  selected: Card[]
  seek?: { at: number; play: boolean }
  follow: (id: string) => void
  notify: (text: string) => void
}

// Local source clock only. Muting or moving a shot in the edit never changes the original recording.
export function Rehearsal({ state, project, duration, selected, seek, follow, notify }: Props) {
  const voice = state.voice
  const [playing, setPlaying] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [loop, setLoop] = useState(false)
  const [time, setTime] = useState(0)
  const [speed, setSpeed] = useState(1)
  const audio = useRef<HTMLAudioElement>(null)
  const position = useRef(0)
  const pending = useRef<Promise<string> | null>(null)
  const request = useRef(0)
  const interval = speechSpan(voice, selected, duration)
  const active = Math.max(
    0,
    voice.findLastIndex((v) => v.start <= time + 0.005),
  )
  const bars = useMemo(() => envelope(voice, state.speech, duration), [voice, state.speech, duration])
  const hasBars = bars.some((n) => n > 0)
  const range = interval && loop ? interval : null
  function point(at: number) {
    position.current = Math.min(duration, Math.max(0, at))
    setTime(position.current)
    if (audio.current?.src) audio.current.currentTime = position.current
  }
  function move(at: number, start = false) {
    if (range && (at < range.start || at >= range.end)) setLoop(false)
    point(at)
    if (start) void play(at)
  }
  async function play(at?: number) {
    const el = audio.current
    if (!el) return
    const turn = ++request.current
    if (at !== undefined) point(at)
    else if (range && (position.current < range.start || position.current >= range.end)) point(range.start)
    else if (position.current >= duration - 0.02) point(0)
    try {
      if (!el.src) {
        setWaiting(true)
        pending.current ??= api<string>('board-audition', { id: project, source: state.seed.basis })
        const url = await pending.current
        if (turn !== request.current || !audio.current) return
        el.src = url
        el.currentTime = position.current
      }
      el.playbackRate = speed
      await el.play()
    } catch (e) {
      if (turn === request.current && audio.current) {
        pending.current = null
        notify(message(e))
      }
    } finally {
      if (turn === request.current) setWaiting(false)
    }
  }
  useEffect(() => {
    const el = audio.current
    return () => {
      request.current++
      el?.pause()
    }
  }, [])
  useEffect(() => {
    if (seek) move(seek.at, seek.play)
  }, [seek])
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      const el = audio.current
      if (!el) return
      if (range && el.currentTime >= range.end - 0.01) point(range.start)
      else {
        position.current = el.currentTime
        setTime(el.currentTime)
      }
    }, 45)
    return () => window.clearInterval(timer)
  }, [playing, range?.start, range?.end])
  useEffect(() => {
    if (playing || time > 0) follow(voice[active].id)
  }, [active, playing, time > 0])
  useEffect(() => {
    if (!interval) setLoop(false)
    else if (loop) point(interval.start)
  }, [interval?.start, interval?.end, loop])
  return (
    <div className="rehearsal">
      <audio
        ref={audio}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          if (range) void play(range.start)
          else point(duration)
        }}
        onError={() => {
          pending.current = null
          audio.current?.removeAttribute('src')
          notify('本地连听轨读取失败，请重新载入作品。')
        }}
      />
      <div className="line controls">
        <strong>原稿连听</strong>
        <button onClick={() => move(voice[Math.max(0, active - 1)].start)} title="上一句">
          <SkipBack />
        </button>
        <button
          className="listen-toggle"
          disabled={waiting}
          title={playing ? '暂停连听' : '播放原稿'}
          onClick={() => (playing ? audio.current?.pause() : play())}
        >
          {waiting ? <LoaderCircle className="spin" /> : playing ? <Pause /> : <Play />}
        </button>
        <button onClick={() => move(voice[Math.min(voice.length - 1, active + 1)].start)} title="下一句">
          <SkipForward />
        </button>
        <span className="read-time">
          {fmt(time)} <small>/ {fmt(duration)}</small>
        </span>
        <div className="spacer" />
        <select
          aria-label="连听速度"
          value={speed}
          onChange={(e) => {
            setSpeed(+e.target.value)
            if (audio.current) audio.current.playbackRate = +e.target.value
          }}
        >
          {[0.75, 1, 1.25, 1.5].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
        <button
          className={loop && interval ? 'on' : 'border'}
          disabled={!interval}
          aria-pressed={!!range}
          title={interval ? '循环所选连续口播' : '请勾选相邻口播'}
          onClick={() => setLoop(!loop)}
        >
          <Repeat />
          循环选段
        </button>
      </div>
      <div className="audition-track">
        <div className="cue-segments" aria-hidden>
          {voice.map((v, i) => (
            <span
              key={v.id}
              className={active === i ? 'current' : ''}
              style={{
                left: (v.start * 100) / duration + '%',
                width: ((v.end - v.start) * 100) / duration + '%',
              }}
            />
          ))}
        </div>
        {hasBars && (
          <svg preserveAspectRatio="none" viewBox="0 0 400 40" aria-hidden>
            <path
              d={bars
                .map((v, i) => 'M' + (i + 0.5) + ' ' + (20 - v * 19) + 'v' + Math.max(1, v * 38))
                .join('')}
            />
          </svg>
        )}
        {interval && (
          <div
            className="loop-span"
            style={{
              left: (interval.start * 100) / duration + '%',
              width: ((interval.end - interval.start) * 100) / duration + '%',
            }}
          />
        )}
        <i style={{ left: (time * 100) / duration + '%' }} />
        <input
          type="range"
          min={0}
          max={duration}
          value={time}
          step=".01"
          aria-label="原稿连听进度"
          aria-valuetext={fmt(time)}
          onChange={(e) => move(+e.target.value)}
        />
      </div>
      <div className="cue-live">
        <b>{String(active + 1).padStart(2, '0')}</b>
        <span title={voice[active].text}>{voice[active].text}</span>
      </div>
    </div>
  )
}
