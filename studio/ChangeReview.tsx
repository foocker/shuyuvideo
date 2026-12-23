import { useState } from 'react'
import { Check, ClipboardCheck } from 'lucide-react'
import { fields, previewEdits, proposed, soundOptions, textFields, type Field } from './edits'
import type { BoardController } from './useBoard'
import { message } from './types'
import type { Card } from './boardModel'

export function MassEdit({
  board,
  shots,
  close,
}: {
  board: BoardController
  shots: Card[]
  close: () => void
}) {
  const [field, setField] = useState<Field>('sound')
  const [input, setInput] = useState('')
  const [append, setAppend] = useState(true)
  const [error, setError] = useState('')
  const text = textFields.includes(field)
  const extra = text && field !== 'title'
  function prepare() {
    try {
      const candidate = proposed(
        board.plan!,
        shots,
        shots.map((s) => {
          const old = s[field as 'title' | 'goal' | 'visual' | 'sound']
          const value = extra && append && old ? old.trimEnd() + '\n' + input : input
          return { id: s.id, field, value }
        }),
      )
      const { changes } = previewEdits(board.data!, board.plan!, candidate)
      if (!changes.length) throw new Error('所选镜头已经使用这个设置。')
      board.setProposal(candidate)
      close()
    } catch (e) {
      setError(message(e))
    }
  }
  return (
    <div className="mass-edit">
      <p>
        将修改 {shots.length} 镜。{shots.map((s) => s.title).join('、')}
      </p>
      <div className="line wrap">
        <select
          className="select"
          aria-label="批量字段"
          value={field}
          onChange={(e) => {
            const key = e.target.value as Field
            setField(key)
            setInput(key === 'track' ? soundOptions[0] : '')
            setError('')
          }}
        >
          {(Object.keys(fields) as Field[]).map((key) => (
            <option key={key} value={key}>
              {fields[key]}
            </option>
          ))}
        </select>
        {extra && (
          <label className="line">
            <input type="checkbox" checked={append} onChange={(e) => setAppend(e.target.checked)} />
            追加到已有内容
          </label>
        )}
      </div>
      {text ? (
        <textarea
          rows={4}
          className="batch-value"
          value={input}
          aria-label="修改内容"
          placeholder={'填写' + fields[field]}
          onChange={(e) => setInput(e.target.value)}
        />
      ) : field === 'track' ? (
        <select
          className="select"
          aria-label="声音来源"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        >
          {soundOptions.map((key) => (
            <option key={key}>{key}</option>
          ))}
        </select>
      ) : (
        <label className="line">
          <input
            type="number"
            step=".01"
            className="select"
            aria-label="修改数值"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          {field === 'duration' ? '秒' : '%'}
        </label>
      )}
      {error && (
        <p className="failure" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={!input.trim() || !!board.busy} onClick={prepare}>
        <ClipboardCheck />
        预览修改
      </button>
    </div>
  )
}

export function ChangeReview({ board }: { board: BoardController }) {
  const p = board.proposal!
  const [include, setInclude] = useState(() => new Set(p.edits.map((_, i) => i)))
  if (!board.plan || !board.data) return null
  try {
    const { changes } = previewEdits(board.data, board.plan, p)
    const active = changes.filter((c) => include.has(c.index))
    const affected = new Set(active.filter((c) => c.affected).map((c) => c.id)).size
    let error = ''
    try {
      previewEdits(board.data, board.plan, p, include)
    } catch (e) {
      error = message(e)
    }
    if (!changes.length) return <p>建议与现有分镜相同，无须修改。</p>
    return (
      <>
        <div className="line wrap">
          <button className="border" onClick={() => setInclude(new Set(changes.map((c) => c.index)))}>
            全选
          </button>
          <button onClick={() => setInclude(new Set())}>清空</button>
          <small>
            已勾选 {active.length} 项 · {new Set(active.map((c) => c.id)).size} 镜
          </small>
        </div>
        <div className="scroll edit-diff">
          {changes.map((c) => (
            <label key={c.index}>
              <input
                type="checkbox"
                checked={include.has(c.index)}
                onChange={(e) => {
                  const keys = new Set(include)
                  if (e.target.checked) keys.add(c.index)
                  else keys.delete(c.index)
                  setInclude(keys)
                }}
              />
              <span>
                <strong>
                  {c.title} · {fields[c.field]}
                </strong>
                <del>{c.old || '空白'}</del>
                <ins>{c.value}</ins>
              </span>
            </label>
          ))}
        </div>
        {!!affected && <p className="sync-note">{affected} 镜需要重新审片，原有版本会保留。</p>}
        {error && <p className="failure">{error}</p>}
        <div className="line wrap">
          <small>只更新分镜草稿，可以一次撤销。</small>
          <div className="spacer" />
          <button
            className="primary"
            disabled={!active.length || !!error || !!board.busy}
            onClick={() => board.applyEdits(include)}
          >
            <Check />
            应用所选修改
          </button>
        </div>
      </>
    )
  } catch (err) {
    return (
      <p role="alert" className="failure">
        {message(err)}
      </p>
    )
  }
}
