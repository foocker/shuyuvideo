import { useEffect, useRef, useState } from 'react'
import { Play, Pause, X } from 'lucide-react'
import { api, message } from './types'
import { fmt, type BoardState } from './boardModel'
import { pieces } from './CueReader'

type Gap = { index: number; left: string; right: string; seconds: number; ms: number; approved: boolean }
type Preview = { before: string; after: string; boundary: number }
type Props = {
  id: string
  board: BoardState
  at: number
  close: () => void
  save: (args: object, seconds: number) => void
}

export function VoiceJoin({ id, board, at, close, save }: Props) {
  const lines = board.voice
  const [cue, select] = useState(() =>
    (lines.findLast((x) => x.start + board.offset <= at) ?? lines[0]).id,
  )
  const line = lines.find((x) => x.id === cue)!
  const from = line.start + board.offset
  const source = board.seed.basis
  const [gaps, list] = useState<Gap[]>([])
  const [index, choose] = useState(-1)
  const gap = gaps.find((x) => x.index === index)
  const [keep, adjust] = useState(0)
  const [preview, setPreview] = useState<Preview>()
  const [error, setError] = useState('')
  const [waiting, wait] = useState(false)
  const [playing, setPlaying] = useState<'before' | 'after'>()
  const player = useRef<HTMLAudioElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const args = { id, source, cue, index, keep }
  const reset = () => {
    player.current?.pause()
    setPlaying(undefined)
    setPreview(undefined)
    setError('')
  }
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    let stale = false
    reset()
    list([])
    wait(true)
    api<Gap[]>('voice-pauses', { id, source, cue })
      .then((items) => {
        if (stale) return
        list(items)
        const nearest = [...items].sort((a, b) => Math.abs(from + a.seconds - at) - Math.abs(from + b.seconds - at))[0]
        choose(nearest?.index ?? -1)
        adjust(0)
      })
      .catch((e) => !stale && setError(message(e)))
      .finally(() => !stale && wait(false))
    return () => { stale = true }
  }, [id, source, cue])
  async function listen(which: 'before' | 'after') {
    const el = player.current
    if (!el || !gap || waiting) return
    el.pause()
    if (playing === which) {
      setPlaying(undefined)
      return
    }
    setError('')
    wait(true)
    try {
      const item = preview ?? await api<Preview>('voice-preview', args)
      if (!el.isConnected) return
      setPreview(item)
      el.src = item[which]
      el.currentTime = Math.max(0, item.boundary - 1.35)
      await el.play()
      setPlaying(which)
    } catch (e) {
      setPlaying(undefined)
      setError(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <dialog className="voice-join" aria-label="调整词间停顿" ref={dialog} onCancel={close}>
      <div className="line">
        <h2>调整词间停顿</h2>
        <div className="spacer" />
        <button onClick={close} title="关闭"><X /></button>
      </div>
      <label>选择口播
        <select disabled={waiting} value={cue} onChange={(e) => select(e.target.value)}>
          {lines.map((l) => <option key={l.id} value={l.id}>{fmt(l.start + board.offset)}　{l.text}</option>)}
        </select>
      </label>
      {gap ? (
        <>
          <label>选择停顿
            <select disabled={waiting} value={index} onChange={(e) => { reset(); choose(+e.target.value); adjust(0) }}>
              {gaps.map((g) => (
                <option key={g.index} value={g.index}>
                  {fmt(from + g.seconds)}　{g.left} ｜ {g.right}　原音 {g.ms} 毫秒{g.approved ? ' · 已连读' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="join-sample">
            <div>{pieces(line).map((word, i) => word.index === index || word.index === index+1
              ? <mark key={i}>{word.text}{word.index === index && keep > 0 ? ' · ' : ''}</mark>
              : word.text)}</div>
            <label className="line">
              <span>保留停顿</span>
              <input type="range" aria-label="保留停顿毫秒" min="0" max={gap.ms-10} step="5"
                disabled={waiting} value={keep} onChange={(e) => { reset(); adjust(+e.target.value) }} />
              <strong>{keep ? keep + ' 毫秒' : '连读'}</strong>
            </label>
          </div>
          <audio ref={player} onEnded={() => setPlaying(undefined)} onTimeUpdate={(e) => {
            if (preview && e.currentTarget.currentTime > preview.boundary + 1.75) {
              e.currentTarget.pause()
              setPlaying(undefined)
            }
          }} />
          <div className="line wrap">
            {(['before', 'after'] as const).map((k) => (
              <button key={k} className="border" disabled={waiting} onClick={() => listen(k)}>
                {playing === k ? <Pause /> : <Play />}{k === 'before' ? '原音' : '试听修改'}
              </button>
            ))}
            <div className="spacer" />
            <button disabled={waiting} className="primary"
              onClick={() => save(args, Math.max(0, from + gap.seconds - 1.35))}>另存完整视频</button>
          </div>
          <small>缩短的时间放到后面的自然停顿里。只改这一处，保留原片、画面和背景声。</small>
        </>
      ) : <p>{waiting ? '正在分析本句…' : error || '本句未找到可安全缩短的停顿。可以换一句查看。'}</p>}
      {gap && error && <p role="alert">{error}</p>}
    </dialog>
  )
}
