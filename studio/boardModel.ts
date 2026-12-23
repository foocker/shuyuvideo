export type Area = { x: number; y: number; w: number; h: number }
export type Mark = {
  id: string
  shot: string
  at: number
  start: number
  end: number
  rect: Area | null
  text: string
  done: boolean
  stamp: string
}
export type Card = {
  id: string
  link: string
  title: string
  goal: string
  visual: string
  sound: string
  quote: string
  cues: string[]
  at: number | null
  duration: number
  media: string
  inPoint: number
  music: string
  gain: number
  keepAudio: boolean
  crop: Area | null
  pick: string
  useVoice: boolean
}
export type Plan = { basis: string; shots: Card[]; marks: Mark[] }
export type Material = {
  id: string
  title: string
  category: '图片' | '视频' | '音乐' | '音效'
  url: string
  license?: string
  author?: string
  style?: string
  use?: string
}
export type Reel = { id: string; date: string; url: string; takes: string[]; duration: number }
export type Take = {
  id: string
  date: string
  url: string
  shot: string
  current: boolean
  duration: number
  settings: Card
}
export type Recording = {
  id: string
  url: string
  start: number
  end: number
  text: string
  words: { text: string; start: number; end: number }[]
}
export type VoiceCue = Pick<Recording, 'id' | 'start' | 'end' | 'text'> & {
  spokenStart?: number
  spokenEnd?: number
  words?: Recording['words']
}
// Keep silent encoder padding on the original take. It is not a second line of dialogue.
export function speechOverlaps(row: VoiceCue, from: number, to: number) {
  const a = row.spokenStart ?? row.words?.[0]?.start ?? row.start
  const b = row.spokenEnd ?? row.words?.at(-1)?.end ?? row.end
  const valid = row.start <= a && a < b && b <= row.end
  return (valid ? a : row.start) < to - 1e-6 && (valid ? b : row.end) > from + 1e-6
}
export type SpeechReport = {
  duration: number
  transcript: string
  differences: { script: string; heard: string; offset: number }[]
  envelope: number[]
  first: number | null
  last: number | null
  peakDb: number | null
}
export type Step = {
  title: string
  cues: string[]
  claim: string
  formula?: string
  check?: string
  start?: number
  end?: number
  ref?: string
  excerpt?: string
  excerptStart?: number
  anchorLine?: number
}
export type Outline = {
  title?: string
  target?: [number, number]
  book?: string
  chapter?: string
  warning?: string
  digest?: string
  groups: Step[]
}
export type BoardState = {
  rev: string
  plan: Plan
  seed: Plan
  previous?: Plan
  origin: string
  stamp: string
  seconds: number
  offset: number
  assets: Material[]
  takes: Take[]
  reels: Reel[]
  history: string[]
  voice: Recording[]
  speech: Record<string, SpeechReport>
  pending: { id: string; error: string }[]
  pacing: { id: string; start: number; end: number; gap: number | null; measured: boolean; rate: number }[]
  outline: Outline
  warning: string
}
export type ShotPrompt = { title: string; goal: string; visual: string; sound: string }
export type Jump = { mark: Mark; key: number }
export function joinTime(text: string, fallback: number) {
  if (!/连读|连起来读|连着读|去掉停顿|缩短停顿|读断了|断开了/.test(text)) return
  const m = text.match(/(?:^|[^\d])(\d{1,3})\s*(?:分(?:钟)?|[:：])\s*([0-5]?\d(?:\.\d+)?)(?!\d)/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback
}
export const uid = () => crypto.randomUUID()
export const fmt = (t: number) =>
  Math.floor(t / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  ((Math.floor(t * 10 + 1e-6) % 600) / 10).toFixed(1).padStart(4, '0')
export const custom = (index: number): Card => ({
  id: uid(),
  link: '',
  title: '镜头 ' + String(index).padStart(2, '0'),
  goal: '',
  visual: '',
  sound: '',
  quote: '',
  cues: [],
  at: null,
  duration: 5,
  media: 'card',
  inPoint: 0,
  music: '',
  gain: 0.12,
  keepAudio: false,
  useVoice: false,
  crop: null,
  pick: '',
})
export const same = (a: Card, b: Card) =>
  Object.keys(a).every(
    (key) => key === 'pick' || JSON.stringify(a[key as keyof Card]) === JSON.stringify(b[key as keyof Card]),
  )
export function matchShot(shots: Card[], body: number) {
  return shots.findLast((s) => s.at !== null && s.at <= body + 0.0001 && body < s.at + s.duration - 0.00001)
}
// Board cut points are stored in milliseconds. Jump just inside the first
// frame when the full-precision composition boundary rounds down in the board.
export function releasePosition(at: number, shots: { start: number }[]) {
  const boundary = shots.find((s) => Math.abs(s.start - at) < 0.000501)
  return boundary ? boundary.start + 0.0001 : at
}
export function manuscriptPosition(text: string, pos: number) {
  const prefix = text.slice(0, pos + 1)
  if (text.startsWith('<!-- shuyu-script/v1 -->')) {
    const m = [...prefix.matchAll(/^<!-- shuyu-line (.+?) -->/gm)].at(-1)
    if (m)
      try {
        return String(JSON.parse(m[1]).id)
      } catch {
        return ''
      }
  }
  return [...prefix.matchAll(/^## (?:.+? )?\{#([a-zA-Z0-9_-]+)\}/gm)].at(-1)?.[1] || ''
}
export function isolateSelection(
  plan: Plan,
  stamp: string,
  offset: number,
  start: number,
  end: number,
  tracks: VoiceCue[],
) {
  const a = start - offset,
    b = end - offset
  if (a < 0 || b - a < 0.099999) throw new Error('请选择至少 0.1 秒的正文，略过外接片头。')
  const candidates = plan.shots.filter(
    (s) => s.at !== null && s.at <= a + 0.0001 && s.at + s.duration >= b - 0.0001,
  )
  if (candidates.length !== 1)
    throw new Error('请在同一个已关联的分镜内选段。跨镜或有重叠的区间可以直接导出片段。')
  const shot = candidates[0],
    at = shot.at!,
    last = at + shot.duration
  if (shot.media !== 'film' || shot.music)
    throw new Error('这个分镜已有替换画面或配乐，请在分镜台直接修改，避免切断已选素材。')
  const left = a - at,
    right = last - b
  if ((left > 0.0001 && left < 0.099999) || (right > 0.0001 && right < 0.099999))
    throw new Error('片段两侧各需至少 0.1 秒，或将选区贴齐镜头边缘。')
  if (left <= 0.0001 && right <= 0.0001) return { plan, shot }
  function piece(from: number, to: number, tag: string) {
    const cues = tracks.filter((c) => speechOverlaps(c, from, to))
    return {
      ...shot,
      id: tag ? uid() : shot.id,
      link: tag ? '' : shot.link,
      at: from,
      duration: +(to - from).toFixed(6),
      pick: '',
      title: tag ? shot.title.slice(0, 90) + ' · ' + tag : shot.title,
      quote: cues.map((c) => c.text).join(''),
      cues: cues.map((c) => c.id),
    }
  }
  const middle = piece(a, b, '')
  const fragments = [
    ...(left > 0.0001 ? [piece(at, a, '前段')] : []),
    middle,
    ...(right > 0.0001 ? [piece(b, last, '后段')] : []),
  ]
  const shots = plan.shots.flatMap((s) => (s === shot ? fragments : [s]))
  const marks = plan.marks.map((m) =>
    m.shot === shot.id && m.stamp === stamp
      ? { ...m, shot: matchShot(fragments, m.at - offset)?.id || m.shot }
      : m,
  )
  return { plan: { ...plan, shots, marks }, shot: middle }
}
export function recordingFor(state: BoardState, shot: Card) {
  const start = shot.at
  return start === null
    ? []
    : state.voice.filter((r) => speechOverlaps(r, start, start + shot.duration))
}
export function selectTakes(state: BoardState, shot: Card) {
  const baseline = state.plan.shots.find((s) => s.id === shot.id)
  return state.takes
    .filter((t) => t.shot === shot.id)
    .map((t) => ({ ...t, current: t.current && !!baseline && same(baseline, shot) }))
}
export function phase(state: BoardState, shot: Card) {
  const takes = selectTakes(state, shot)
  if (
    (!['card', 'film'].includes(shot.media) && !state.assets.some((a) => a.id === shot.media)) ||
    (shot.music && !state.assets.some((a) => a.id === shot.music)) ||
    ((shot.keepAudio || shot.media === 'film') &&
      (!state.stamp || shot.at === null || shot.at + state.offset + shot.duration > state.seconds + 0.12)) ||
    (shot.useVoice && !recordingFor(state, shot).length)
  )
    return '缺素材'
  if (shot.pick && takes.some((t) => t.current && t.id === shot.pick)) return '已采用'
  if (takes.some((t) => t.current)) return '待审片'
  if (takes.length) return '需重做'
  return '待试制'
}
// Three-way merge against the seed last saved with the board. Editable fields
// belong to the director if they diverged. A cut that was deleted stays deleted.
export function mergeSource(plan: Plan, seed: Plan, previous?: Plan) {
  const prior = previous?.basis === plan.basis ? previous.shots : []
  const byLink = new Map(prior.map((s) => [s.link, s]))
  const shots = plan.shots.slice()
  const orphaned = new Set(shots.filter((s) => s.link))
  const changes = { updated: 0, added: 0, edited: 0, orphaned: [] as string[] }
  let cursor = -1
  const matching = (rows: Card[], source: Card) => {
    const linked = rows.find((s) => s.link === source.link)
    if (linked || !source.cues.length) return linked
    const sameCues = (s: Card) => s.link && JSON.stringify(s.cues) === JSON.stringify(source.cues)
    const candidates = rows.filter(sameCues)
    if (candidates.length === 1 && seed.shots.filter(sameCues).length === 1) return candidates[0]
  }
  for (const source of seed.shots) {
    const shot = matching([...orphaned], source)
    if (!shot) {
      if (matching(prior, source)) continue
      shots.splice(++cursor, 0, source)
      changes.added++
      continue
    }
    orphaned.delete(shot)
    cursor = shots.indexOf(shot)
    const old = byLink.get(shot.link)
    const next = { ...shot, link: source.link, quote: source.quote, cues: source.cues }
    let preserved = false
    for (const k of ['title', 'goal', 'visual', 'sound'] as const) {
      if (old ? shot[k] === old[k] : !shot[k]) next[k] = source[k]
      else if (shot[k] !== source[k]) preserved = true
    }
    if (!old || shot.at === old.at) next.at = source.at
    else if (shot.at !== source.at) preserved = true
    if (old ? shot.duration === old.duration : shot.at === null) next.duration = source.duration
    else if (shot.duration !== source.duration) preserved = true
    if (old && shot.media === old.media && !shot.crop && !shot.pick) next.media = source.media
    if (
      (old && shot.keepAudio === old.keepAudio && shot.useVoice === old.useVoice) ||
      (!old && shot.at === null)
    ) {
      next.keepAudio = source.keepAudio
      next.useVoice = source.useVoice
    }
    if (next.at === null) {
      next.keepAudio = false
      next.useVoice = false
      if (next.media === 'film') next.media = 'card'
    }
    if (preserved) changes.edited++
    if (!same(shot, next)) {
      next.pick = ''
      changes.updated++
    }
    shots[cursor] = next
  }
  changes.orphaned = [...orphaned].map((s) => s.title)
  return { merged: { ...plan, basis: seed.basis, shots }, changes }
}
export function referenceNote(mark: Mark) {
  const r = mark.rect
  return {
    at: mark.at,
    range: [mark.start, mark.end],
    note: mark.text,
    framePercent: r
      ? {
          left: Math.round(r.x * 100),
          top: Math.round(r.y * 100),
          width: Math.round(r.w * 100),
          height: Math.round(r.h * 100),
        }
      : null,
  }
}
export function bounds(rect: DOMRect, width: number, height: number) {
  const ratio = Math.min(rect.width / width, rect.height / height)
  return {
    left: (rect.width - width * ratio) / 2,
    top: (rect.height - height * ratio) / 2,
    width: width * ratio,
    height: height * ratio,
  }
}
export function boxStyle(rect: Area) {
  return {
    left: rect.x * 100 + '%',
    top: rect.y * 100 + '%',
    width: rect.w * 100 + '%',
    height: rect.h * 100 + '%',
  }
}
