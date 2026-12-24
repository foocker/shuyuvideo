import { useState } from 'react'
import { api, message } from './types'

const outcomes = { worked: '有效', unclear: '待验证', failed: '失败' }
type Lesson = { title: string; reference: string; check: string }
type Report = {
  catalog: Record<string, Lesson & { observation: string }>
  reference: string
  skipped: { path: string }[]
  lessons: (Lesson & {
    lesson: string
    advice: string
    action: string
    matched: string[]
    history: {
      example: boolean
      method?: string
      project: string
      at: number[]
      outcome: keyof typeof outcomes
      change: string
      evidence: string
    }[]
  })[]
}

export function Lessons({ id, review }: { id: string; review: boolean }) {
  const [report, setReport] = useState<Report>()
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  async function load() {
    if (busy || report) return
    setBusy(true)
    setStatus('')
    try {
      const data = await api<Report>('lessons', { id })
      setReport(data)
      setKey(data.lessons[0].lesson)
    } catch (e) {
      setStatus(message(e))
    } finally {
      setBusy(false)
    }
  }
  async function record(form: HTMLFormElement) {
    if (busy) return
    const fields = new FormData(form)
    setBusy(true)
    setStatus('')
    try {
      const result = await api<{ count: number }>('record-trial', {
        id, lesson: key, at: [Number(fields.get('start')), Number(fields.get('end'))],
        change: fields.get('change'), evidence: fields.get('evidence'), outcome: fields.get('outcome'),
      })
      form.reset()
      setKey(report!.lessons[0].lesson)
      setStatus('已写入本片 retro.json，共 ' + result.count + ' 条。后续作品会参考这次试拍。')
    } catch (e) {
      setStatus(message(e))
    } finally {
      setBusy(false)
    }
  }
  const current = report?.catalog[key]
  return (
    <details className="shot-lessons" onToggle={(e) => e.currentTarget.open && load()}>
      <summary>{review ? '登记试拍结果' : '按已保存的简报和稿件找镜头参考'}</summary>
      {busy && <small>正在处理本地记录…</small>}
      {status && <p role="status">{status}</p>}
      {report && !review && report.lessons.map((row) => (
        <article key={row.lesson}>
          <div><strong>{row.title}</strong> · {row.advice}</div>
          <p>{row.action}</p>
          <p>{row.check}</p>
          <small>{report.reference} {row.reference} · {row.matched.join('、') || '通用参考'}</small>
          {row.history.map((trial, i) => (
            <details key={i}>
              <summary>
                {trial.example ? '样例' : trial.method ? '同方法 ' + trial.method : '作品'} · {trial.project} ·
                {' '}{trial.at.join('–')} 秒 · {outcomes[trial.outcome]}
              </summary>
              <p>{trial.change}</p>
              <small>{trial.evidence}</small>
            </details>
          ))}
        </article>
      ))}
      {report && !review && report.skipped.map((row) => <p key={row.path}>已跳过 {row.path}，请检查格式。</p>)}
      {report && review && current && (
        <form onSubmit={(e) => { e.preventDefault(); record(e.currentTarget) }}>
          <select aria-label="试拍方法" value={key} onChange={(e) => setKey(e.target.value)} disabled={busy}>
            {Object.entries(report.catalog).map(([k, item]) => <option key={k} value={k}>{item.title}</option>)}
          </select>
          <small>{report.reference} {current.reference}　{current.observation}</small>
          <div className="line" title="本片正文时间，不含外拼片头">
            <input name="start" aria-label="起始秒数" placeholder="起始秒" type="number" min="0" step="any" required />
            <input name="end" aria-label="结束秒数" placeholder="结束秒" type="number" min="0" step="any" required />
            <select name="outcome" aria-label="试拍结果" defaultValue="" required>
              <option value="" disabled>选结果</option>
              {Object.entries(outcomes).map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
          </div>
          <textarea rows={1} name="change" aria-label="实际改动" placeholder="本片实际改了什么？" maxLength={2000} required />
          <textarea rows={1} name="evidence" aria-label="验收证据" placeholder="记录抽帧、测量或观众反馈及局限" maxLength={2000} required />
          <div className="line">
            <button type="submit" disabled={busy} className="primary">追加到复盘</button>
            <small>填写正文秒数，笔记另存。{current.check}</small>
          </div>
        </form>
      )}
    </details>
  )
}
