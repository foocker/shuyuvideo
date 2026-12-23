import { useEffect, useRef, useState } from 'react'
import { api, message, type Project } from './types'
import {
  uid,
  matchShot,
  type BoardState,
  type Plan,
  type Card,
  type Mark,
  type Take,
  type Reel,
} from './boardModel'
import { withFields, previewEdits, type Proposal } from './edits'

export function useBoard(p: Project | undefined, epoch: number, notify: (s: string) => void) {
  const [data, setData] = useState<BoardState>()
  const [draft, setDraft] = useState<Plan>()
  const [error, setError] = useState('')
  const [selected, select] = useState('')
  const [overview, setOverview] = useState(false)
  const [scope, setScope] = useState<string[]>([])
  const [proposal, setProposal] = useState<Proposal>()
  const [busy, setBusy] = useState('')
  const [queue, setQueue] = useState<string[]>([])
  const [failed, setFailed] = useState<Record<string, string>>({})
  const [showVersion, setShowVersion] = useState('')
  const [panel, setPanel] = useState<'design' | 'media' | 'takes' | 'marks'>('design')
  const [reel, setReel] = useState<Reel>()
  const cancel = useRef(false),
    currentJob = useRef(false)
  const back = useRef<Plan[]>([]),
    forward = useRef<Plan[]>([])
  const last = useRef({ field: '', at: 0 }),
    sequence = useRef(0)
  const id = p?.id
  const plan = draft || data?.plan
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(data?.plan)
  const active = plan?.shots.find((s) => s.id === selected) || plan?.shots[0]
  const [revision, reload] = useState(0)
  const source = [p?.docs.script?.hash, p?.docs.direction?.hash, p?.docs.ideas?.hash].join('|')
  const previous = useRef({ id, epoch, revision })
  useEffect(() => {
    const switched =
      previous.current.id !== id || epoch !== previous.current.epoch || revision !== previous.current.revision
    previous.current = { id, epoch, revision }
    const generation = ++sequence.current
    if (switched) {
      setDraft(undefined)
      setData(undefined)
      select('')
      setScope([])
      setOverview(false)
      setProposal(undefined)
      setShowVersion('')
      setReel(undefined)
      setPanel('design')
      setFailed({})
      back.current = []
      forward.current = []
    }
    if (!id) return
    setError('')
    api<BoardState>('board', { id })
      .then((r) => {
        if (generation !== sequence.current) return
        setData(r)
        setFailed(Object.fromEntries(r.pending.filter((s) => s.error).map((s) => [s.id, s.error])))
        if (switched && r.outline?.book && !p?.video) setOverview(true)
      })
      .catch((e) => {
        if (generation === sequence.current) setError(message(e))
      })
    return () => {
      ++sequence.current
    }
  }, [id, epoch, revision, source])
  const stop = () => {
    cancel.current = true
  }
  function push(next: Plan, field = '') {
    if (!plan || currentJob.current) return
    const now = Date.now()
    if (!field || last.current.field !== field || now - last.current.at > 850)
      back.current = [...back.current.slice(-39), plan]
    last.current = { field, at: now }
    forward.current = []
    setDraft(next)
  }
  function undo(redo = false) {
    const from = redo ? forward : back,
      to = redo ? back : forward
    if (!plan || !from.current.length || currentJob.current) return
    to.current.push(plan)
    setDraft(from.current.pop())
    last.current.field = ''
  }
  function patch(delta: Partial<Card>, field = '', shot = active) {
    if (!plan || !shot) return
    const value = withFields(shot, delta)
    if (value === shot) return
    push(
      { ...plan, shots: plan.shots.map((s) => (s.id === shot.id ? value : s)) },
      field ? shot.id + ':' + field : '',
    )
  }
  function choose(key: string, pane?: typeof panel) {
    select(key)
    setShowVersion('')
    if (pane) {
      setOverview(false)
      setScope([])
      setPanel(pane)
    }
  }
  function applyEdits(include: Set<number>) {
    if (!data || !plan || !proposal || currentJob.current) return
    try {
      const result = previewEdits(data, plan, proposal, include)
      if (!result.changes.length) return
      push(result.next)
      setProposal(undefined)
      notify('已改动 ' + new Set(result.changes.map((c) => c.id)).size + ' 镜，可一次撤销。保存后生效。')
    } catch (e) {
      notify(message(e))
    }
  }
  function transcribe(cues: string[]) {
    if (!data || !cues.length) return
    task('本地转写 ' + cues.length + ' 句', async () => {
      const speech = await api<BoardState['speech']>('board-transcribe', {
        id,
        source: data.seed.basis,
        cues,
      })
      setData((current) => (current?.seed.basis === data.seed.basis ? { ...current, speech } : current))
      notify('本地转写完成。文字差异供定位回听，读音仍需核实。')
    })
  }
  async function task(label: string, fn: () => Promise<void>) {
    if (currentJob.current) return
    currentJob.current = true
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      notify(message(e))
    } finally {
      setBusy('')
      setQueue([])
      currentJob.current = false
    }
  }
  const mutation = (state: BoardState) => ({ id, rev: state.rev, source: state.seed.basis })
  async function persist(value?: Plan) {
    if (!data || !plan) throw new Error('分镜未就绪')
    if (!value && !dirty && data.rev) return data
    const next = await api<BoardState>('board-save', { ...mutation(data), plan: value || plan })
    setData(next)
    setDraft(undefined)
    return next
  }
  function save() {
    return task('保存分镜', async () => {
      await persist()
      notify('分镜已保存')
    })
  }
  function restore(version: string) {
    if (!version || !plan) return
    const target = id
    task('读取历史版本', async () => {
      const restored = await api<Plan>('board-history', { id: target, version })
      back.current = [...back.current.slice(-39), plan]
      forward.current = []
      setDraft(restored)
      last.current.field = ''
      choose(restored.shots[0]?.id || '', 'design')
      notify('已载入旧版分镜，保存后才会替换当前版本')
    })
  }
  function addMark(input: Omit<Mark, 'id' | 'stamp' | 'shot' | 'done'>, saved: () => void) {
    if (!data || !plan) return
    const shot = matchShot(plan.shots, input.at - data.offset)
    const mark = { ...input, id: uid(), stamp: data.stamp, shot: shot?.id || '', done: false }
    const next = { ...plan, marks: [...plan.marks, mark] }
    task('保存画面批注', async () => {
      await persist(next)
      saved()
      back.current = [...back.current.slice(-39), plan]
      forward.current = []
      if (shot) choose(shot.id, 'marks')
      notify('批注已保存到本片分镜')
    })
  }
  function importFiles() {
    if (!data) return
    task('添加本地素材', async () => {
      const imported = await api<string[]>('board-import', { id })
      if (!imported.length) return
      const fresh = await api<BoardState>('board', { id })
      setData({ ...data, assets: fresh.assets })
      notify('已复制 ' + imported.length + ' 项到本片素材库，请选择使用位置')
    })
  }
  function build(keys: string[]) {
    if (!data || !plan || !keys.length) return
    cancel.current = false
    task('准备试制', async () => {
      let state = await persist()
      const job =
        keys.length > 1 ? await api<string>('board-queue', { ...mutation(state), shots: keys }) : undefined
      if (job) state = { ...state, pending: keys.map((id) => ({ id, error: '' })) }
      const failures: Record<string, string> = { ...failed }
      let completed = 0,
        errors = 0
      setQueue(keys)
      setData(state)
      for (const [i, shot] of keys.entries()) {
        if (cancel.current) break
        setQueue(keys.slice(i))
        setBusy('试制 ' + (i + 1) + ' / ' + keys.length)
        try {
          const take = await api<Take>('board-take', { ...mutation(state), shot, queue: job })
          state = {
            ...state,
            takes: [take, ...state.takes],
            pending: state.pending.filter((s) => s.id !== shot),
          }
          setData(state)
          delete failures[shot]
          completed++
          if (keys.length === 1) {
            setShowVersion(take.id)
            setPanel('takes')
            if (!overview) select(shot)
          }
        } catch (e) {
          failures[shot] = message(e)
          state = {
            ...state,
            pending: state.pending.map((s) => (s.id === shot ? { ...s, error: failures[shot] } : s)),
          }
          setData(state)
          errors++
        }
        setFailed({ ...failures })
      }
      notify(
        (cancel.current ? '队列已停止。' : '') +
          '已生成 ' +
          completed +
          ' 个样片' +
          (errors ? '，' + errors + ' 个失败，可在对应镜头重试' : ''),
      )
    })
  }
  function assemble() {
    if (!plan) return
    task('合成审片', async () => {
      const state = await persist()
      const output = await api<Reel>('board-assemble', mutation(state))
      setData({ ...state, reels: [output, ...state.reels] })
      setReel(output)
      notify('已合成独立审片，正式成片保持不变')
    })
  }
  function decide(shot: Card, pick: string, nextShot?: string) {
    if (!plan) return
    const next = { ...plan, shots: plan.shots.map((s) => (s.id === shot.id ? { ...s, pick } : s)) }
    task('保存审片决定', async () => {
      const state = await persist(next)
      back.current = [...back.current.slice(-39), plan]
      forward.current = []
      if (pick && !state.plan.shots.find((s) => s.id === shot.id)?.pick)
        throw new Error('素材有变化，请重新试制')
      if (nextShot) choose(nextShot, 'takes')
      notify(pick ? '已采用这个版本' : '已退回，其他版本均保留')
    })
  }
  function exportSheet() {
    if (!data || dirty) return
    task('导出制作单', async () => {
      await api('board-sheet', mutation(data))
      notify('制作单已保存到本片 studio/sheets 目录。')
    })
  }
  return {
    data,
    plan,
    dirty,
    active,
    overview,
    setOverview,
    scope,
    setScope,
    proposal,
    setProposal,
    applyEdits,
    transcribe,
    choose,
    panel,
    setPanel,
    showVersion,
    setShowVersion,
    reel,
    setReel,
    busy,
    error,
    retry: () => reload((r) => r + 1),
    failed,
    queue,
    stop,
    save,
    restore,
    push,
    patch,
    undo,
    addMark,
    importFiles,
    build,
    decide,
    assemble,
    exportSheet,
    canUndo: !!back.current.length,
    canRedo: !!forward.current.length,
  }
}
export type BoardController = ReturnType<typeof useBoard>
