import type { BoardState, Card, Plan, Recording, Step } from './boardModel'

export function projectRows(plan: Plan, state: BoardState) {
  let time = 0
  const groups = state.outline.groups
  const links = new Map<string, Step>()
  for (const group of groups) for (const key of group.cues) if (!links.has(key)) links.set(key, group)
  const materials = new Map(state.assets.map((asset) => [asset.id, asset]))
  const represented = new Set<string>()
  const rows = plan.shots.map((shot, index) => {
    const start = time
    time += shot.duration
    const related = [...new Set(shot.cues.map((key) => links.get(key)).filter((g) => !!g))]
    const voice = state.voice.filter((v) => shot.cues.includes(v.id))
    const flags: string[] = []
    if (groups.length && shot.cues.some((key) => !links.has(key))) flags.push('待关联步骤')
    if (shot.cues.length && state.voice.length && voice.length < shot.cues.length) flags.push('录音缺句')
    if (shot.at === null && shot.quote) flags.push('时长为估算')
    if (shot.useVoice && shot.at !== null) {
      const from = shot.at
      const to = from + shot.duration
      if (
        voice.some((v) =>
          v.words.some(
            (w) =>
              (w.start < from - 0.025 && w.end > from + 0.025) ||
              (w.start < to - 0.025 && w.end > to + 0.025),
          ),
        )
      )
        flags.push('切点压字')
    }
    if (shot.music && !materials.has(shot.music)) flags.push('缺配乐')
    if (!['card', 'film'].includes(shot.media) && !materials.has(shot.media)) flags.push('缺画面')
    const notes = plan.marks.filter((m) => !m.done && m.shot === shot.id)
    if (notes.length) flags.push(notes.length + ' 条批注')
    for (const key of shot.cues) represented.add(key)
    return { shot, index, start, end: time, related, voice, flags, notes }
  })
  const unlinked = [...new Set([...state.voice.map((v) => v.id), ...links.keys()])].filter(
    (cue) => !represented.has(cue),
  )
  // Consecutive rows are grouped in edit order. A moved shot never silently changes place.
  const blocks: { step?: Step; items: typeof rows; start: number; end: number }[] = []
  for (const row of rows) {
    const previous = blocks.at(-1)
    const step = row.related[0]
    if (previous && step === previous.step && (step || previous.items.length < 6)) {
      previous.items.push(row)
      previous.end = row.end
    } else blocks.push({ step, items: [row], start: row.start, end: row.end })
  }
  return { rows, blocks, unlinked, duration: time }
}

export function speechSpan(voice: Recording[], shots: Card[], duration: number) {
  const selected = new Set(shots.flatMap((s) => s.cues))
  const ids = voice.map((v, i) => (selected.has(v.id) ? i : -1)).filter((i) => i >= 0)
  if (!ids.length || ids.length !== selected.size || ids.at(-1)! - ids[0] + 1 !== ids.length) return null
  const first = ids[0],
    last = ids.at(-1)!
  return {
    start: Math.max(
      0,
      (voice[first].words[0]?.start ?? voice[first].start) - 0.18,
      voice[first - 1]?.end ?? 0,
    ),
    end: Math.min(duration, voice[last + 1]?.start ?? duration, voice[last].end + 0.1),
  }
}

export function envelope(voice: Recording[], speech: BoardState['speech'], total: number, count = 400) {
  const bars = Array<number>(count).fill(0)
  if (!total) return bars
  for (const r of voice) {
    const samples = speech[r.id]?.envelope || []
    const start = Math.max(0, Math.floor((count * r.start) / total))
    const end = Math.min(count, Math.ceil((count * r.end) / total))
    for (let i = start; i < end; i++) {
      const a = Math.floor(((i - start) * samples.length) / (end - start))
      const b = Math.ceil(((i - start + 1) * samples.length) / (end - start))
      if (samples.length) bars[i] = Math.max(bars[i], ...samples.slice(a, b))
    }
  }
  return bars
}
