import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Recording } from './boardModel'
import { fmt } from './boardModel'
import { api, message } from './types'

// Keep the editor's punctuation. A token that cannot be located must never highlight
// an unrelated word (some legacy voice files contain phonetic substitutions).
export function pieces(line: Recording) {
  const spans: { text: string; start?: number; end?: number; index?: number }[] = []
  let cursor = 0
  for (const [index, word] of line.words.entries()) {
    if (!word.text || !Number.isFinite(word.start) || !Number.isFinite(word.end)) continue
    const pos = line.text.indexOf(word.text, cursor)
    if (pos < 0) continue
    if (pos !== cursor) spans.push({ text: line.text.slice(cursor, pos) })
    spans.push({ text: word.text, start: word.start - line.start, end: word.end - line.start, index })
    cursor = pos + word.text.length
  }
  if (cursor < line.text.length) spans.push({ text: line.text.slice(cursor) })
  return spans
}

type VoiceCheckProps = {
  project: string
  source: string
  discuss: (text: string) => void
}

function VoiceCheck({ project, source, line, discuss }: VoiceCheckProps & { line: Recording }) {
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState('')
  const [error, setError] = useState('')
  const result = useRef<HTMLElement>(null)
  useEffect(() => {
    if (report || error) result.current?.scrollIntoView({ block: 'nearest' })
  }, [report, error])
  async function check() {
    setBusy(true)
    setError('')
    setReport('')
    try {
      setReport(await api<string>('board-voice-report', { id: project, source, cue: line.id }))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="voice-check">
      <div className="line wrap">
        <button className="on" disabled={busy} onClick={check} title="在本机检测本句配音，不上传录音">
          {busy ? '检测中…' : '本地检测'}
        </button>
        {report && (
          <button
            className="border"
            title="仅填入文字，确认后再发送"
            onClick={() =>
              discuss(
                `请结合本地测量结果，指出这句口播需要回听的位置。\n正文 ${fmt(line.start)}「${line.text}」\n${report}`,
              )
            }
          >
            填入助手
          </button>
        )}
      </div>
      <small ref={result} aria-live="polite">
        {error || report}
      </small>
    </div>
  )
}

export function CueReader({ lines, ...check }: VoiceCheckProps & { lines: Recording[] }) {
  const [index, setIndex] = useState(0)
  const line = lines[index] || lines[0]
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [failed, setFailed] = useState(false)
  const length = line.end - line.start
  useEffect(() => {
    if (!playing) return
    const tick = window.setInterval(() => setTime(audio.current?.currentTime || 0), 45)
    return () => window.clearInterval(tick)
  }, [playing])
  function play(position?: number) {
    const player = audio.current
    if (!player) return
    if (position !== undefined) {
      player.currentTime = Math.max(0, position)
      setTime(player.currentTime)
    } else if (!player.paused) {
      player.pause()
      return
    }
    player.play().catch(() => setFailed(true))
  }
  return (
    <div className="cue-reader">
      <audio
        preload="metadata"
        ref={audio}
        key={line.url}
        src={line.url}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
        onEnded={() => {
          setPlaying(false)
          setTime(0)
        }}
      />
      <div className="line cue-transport">
        <button
          title={playing ? '暂停试听' : '试听本句'}
          aria-label={playing ? '暂停试听' : '试听本句'}
          onClick={() => play()}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        {lines.length > 1 && (
          <select
            aria-label="选择试听句"
            value={index}
            onChange={(e) => {
              audio.current?.pause()
              setTime(0)
              setIndex(+e.target.value)
              setFailed(false)
            }}
          >
            {lines.map((c, i) => (
              <option key={i} value={i}>
                {i + 1} / {lines.length}
              </option>
            ))}
          </select>
        )}
        <input
          type="range"
          aria-label="逐句试听进度"
          min="0"
          max={length}
          step=".01"
          value={Math.min(length, time)}
          onChange={(e) => {
            const n = +e.target.value
            if (audio.current) audio.current.currentTime = n
            setTime(n)
          }}
        />
        <small>
          {fmt(time)} / {fmt(length)}
        </small>
      </div>
      {failed && <small>暂时无法播放此句，请检查本地配音。</small>}
      <p>
        {pieces(line).map((s, i) =>
          s.start === undefined ? (
            s.text
          ) : (
            <button
              key={i}
              className={playing && time >= s.start && time < s.end! ? 'word live' : 'word'}
              title={'从正文 ' + fmt(line.start + s.start) + ' 试听'}
              onClick={() => play(s.start)}
            >
              {s.text}
            </button>
          ),
        )}
      </p>
      <VoiceCheck key={line.id} {...check} line={line} />
    </div>
  )
}
