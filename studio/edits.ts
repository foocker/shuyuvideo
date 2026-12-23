import type { Card, Plan, BoardState } from './boardModel'
import { recordingFor } from './boardModel.ts'

// These are the only fields a proposal can change. Bind the old shot locally,
// never trust a revision or source object returned by the model.
export const fields = {
  title: '标题',
  goal: '观察目标',
  visual: '画面与动作',
  sound: '声音与衔接',
  duration: '镜头时长',
  track: '声音来源',
  gain: '配乐音量',
} as const
export type Field = keyof typeof fields
export type Edit = { id: string; field: Field; value: string }
export type Proposal = {
  basis: string
  before: Card[]
  edits: Edit[]
}
export type Change = Edit & { old: string; index: number; title: string; affected: boolean }
export const textFields: Field[] = ['title', 'goal', 'visual', 'sound']
export const soundOptions = ['原片混音', '逐句配音', '静音']
export function readField(shot: Card, field: Field) {
  if (field === 'track') return soundOptions[shot.keepAudio ? 0 : shot.useVoice ? 1 : 2]
  if (field === 'gain') return String(+(shot.gain * 100).toFixed(3))
  return String(shot[field])
}

export function proposed(plan: Plan, selected: Card[], input: Edit[]): Proposal {
  if (!Array.isArray(input) || !input.length || input.length > 600 * Object.keys(fields).length)
    throw new Error('未收到可用的镜头修改')
  const ids = new Set(selected.map((s) => s.id))
  const used = new Set<string>()
  const edits = input.map((edit) => {
    if (!edit || !ids.has(edit.id) || !Object.hasOwn(fields, edit.field) || typeof edit.value !== 'string')
      throw new Error('建议包含未选镜头或未知字段，未改动分镜')
    const key = edit.id + '/' + edit.field
    if (used.has(key)) throw new Error('同一字段收到多条修改，请合并后重试')
    used.add(key)
    return { id: edit.id, field: edit.field, value: edit.value.trim() }
  })
  const changed = new Set(edits.map((e) => e.id))
  return { basis: plan.basis, before: selected.filter((s) => changed.has(s.id)), edits }
}

export function withFields(shot: Card, patch: Partial<Card>): Card {
  if (Object.entries(patch).every(([k, v]) => JSON.stringify(v) === JSON.stringify(shot[k as keyof Card])))
    return shot
  return { ...shot, ...patch, pick: patch.pick ?? '' }
}

function patchFor(shot: Card, edit: Edit): Partial<Card> {
  const { value, field } = edit
  if (textFields.includes(field)) {
    if (!value || value.length > (field === 'title' ? 100 : 20000) || value.includes('\0'))
      throw new Error('请填写有效的' + fields[field])
    return { [field]: value }
  }
  if (field === 'track') {
    if (!soundOptions.includes(value)) throw new Error('未知声音来源')
    return { keepAudio: value === soundOptions[0], useVoice: value === soundOptions[1] }
  }
  if (!/^\d+(?:\.\d{1,3})?$/.test(value)) throw new Error('请输入数字，最多三位小数')
  const n = Number(value)
  if (field === 'duration' && n >= 0.1 && n <= 3600) return { duration: n }
  if (field === 'gain' && n <= 100) {
    if (!shot.music) throw new Error('「' + shot.title + '」未指定配乐')
    return { gain: n / 100 }
  }
  throw new Error('镜头时长须在 0.1–3600 秒之间，配乐音量须在 0–100 之间')
}

function sameCard(a: Card, b: Card) {
  return Object.keys(a).every(
    (k) => JSON.stringify(a[k as keyof Card]) === JSON.stringify(b[k as keyof Card]),
  )
}

export function previewEdits(state: BoardState, plan: Plan, proposal: Proposal, include?: Set<number>) {
  if (proposal.basis !== plan.basis || state.seed.basis !== plan.basis)
    throw new Error('分镜来源已变化，请先核对最新文稿和时间')
  const shots = plan.shots.slice()
  const changes: Change[] = []
  const indices = new Map(shots.map((s, i) => [s.id, i]))
  const selected = new Map(proposal.before.map((s) => [s.id, s]))
  const timing = new Set<number>()
  const valid = proposed(plan, proposal.before, proposal.edits)
  for (const [i, edit] of valid.edits.entries()) {
    if (include && !include.has(i)) continue
    const at = indices.get(edit.id)
    const original = selected.get(edit.id)
    if (at === undefined || !original || !sameCard(plan.shots[at], original))
      throw new Error('镜头已被修改或移除，请对照最新分镜重新提议')
    const current = shots[at]
    const value = withFields(current, patchFor(current, edit))
    if (value === current) continue
    if (edit.field === 'duration' || edit.field === 'track') timing.add(at)
    shots[at] = value
    changes.push({
      ...edit,
      index: i,
      title: current.title,
      old: readField(current, edit.field),
      affected: !!original.pick,
    })
  }
  // Validate the resulting card, after all of its edits, so operation order never matters.
  for (const i of timing) {
    const s = shots[i]
    if (
      (s.media === 'film' || s.keepAudio) &&
      (!state.stamp || s.at === null || s.at + s.duration + state.offset > state.seconds + 0.12)
    )
      throw new Error('「' + s.title + '」超出原片时间范围')
    if (s.useVoice) {
      const start = s.at
      const lines = recordingFor(state, s)
      if (!lines.length || start === null) throw new Error('「' + s.title + '」没有对应录音')
      if (
        lines.some((v) =>
          v.words.some(
            (w) =>
              (w.start < start - 0.025 && w.end > start + 0.025) ||
              (w.start < start + s.duration - 0.025 && w.end > start + s.duration + 0.025),
          ),
        )
      )
        throw new Error('「' + s.title + '」会从词中间截断录音，请调整时长')
      const old = plan.shots[i]
      if (old.useVoice && old.at !== null && old.duration !== s.duration) {
        const from = old.at,
          to = from + old.duration,
          end = start + s.duration
        const changed = state.voice.some((v) =>
          (v.words.length ? v.words : [v]).some((w) => {
            const middle = (w.start + w.end) / 2
            return (middle >= from && middle < to) !== (middle >= start && middle < end)
          }),
        )
        if (changed) throw new Error('「' + s.title + '」会丢失或带入相邻口播，请先核对逐句配音')
      }
    }
  }
  return { next: { ...plan, shots }, changes }
}
