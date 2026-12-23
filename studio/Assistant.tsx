import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowUpRight,
  Square,
  WandSparkles,
  MessageSquarePlus,
  TextSelect,
  Check,
  LoaderCircle,
  ScanLine,
} from 'lucide-react'
import {
  api,
  labels,
  message,
  clock,
  type Kind,
  type View,
  type Project,
  type Film,
  type Picture,
  type Message,
  type Turn,
} from './types'
import { fmt, joinTime, matchShot, referenceNote, uid, type Mark } from './boardModel'
import { proposed, fields, type Edit } from './edits'
import type { BoardController } from './useBoard'

const examples: Record<View, string[]> = {
  ideas: ['从三个不同角度切入这个题材', '写一个让人愿意看下去的开头', '找出观众最可能卡住的一步'],
  script: ['这段话改得更像口语', '核对这段推理有没有跳步', '为这一段设计一个能看懂的镜头'],
  board: ['为这一镜设计具体动作', '让这一镜和前后镜头衔接自然', '减少文字，只保留必要的提示'],
  edit: ['这个镜头怎么讲更清楚？', '帮我检查画面和口播的分工', '设计下个镜头的过渡'],
  assets: ['这部片适合什么样的音乐？', '列出需要补充的视觉素材'],
  publish: ['分别写出 B 站和视频号的标题', '检查标题有没有过度承诺'],
  review: ['根据复盘笔记提出改进建议', '设计下期可以验证的选题'],
}
export function Assistant({
  film,
  p,
  kind,
  view,
  body,
  range,
  picture,
  board,
  request,
  jump,
  editPause,
  apply,
  waiting,
  onWaiting,
  notify,
  metrics,
}: {
  film: Film
  p: Project
  kind: Kind
  view: View
  body: string
  range: [number, number]
  picture: Picture
  board: BoardController
  request?: { value: string }
  jump: (mark: Mark) => void
  editPause: (at: number) => void
  apply: (turn: Turn, proposal: string) => boolean
  waiting: boolean
  onWaiting: (v: boolean) => void
  notify: (s: string) => void
  metrics: Project['metrics']
}) {
  const [messages, setMessages] = useState<Message[]>(p.chat)
  const [input, setInput] = useState(''),
    [turn, setTurn] = useState<Turn>()
  const [attach, setAttach] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const doc = ['ideas', 'script', 'review'].includes(view)
  const hasRange = doc && range[1] > range[0]
  const shot = board.active
  function pauseButton(text: string, at: number) {
    if (view !== 'edit' || !p.delivered || !board.data?.voice.length || picture.selected) return null
    const time = joinTime(text, at)
    if (time === undefined || time < 0 || time >= board.data.seconds) return null
    return <button className="on join-request" disabled={waiting || !!board.busy}
      title="打开本地连读工具，不发送给模型" onClick={() => editPause(time)}>调整连读 · {fmt(time)}</button>
  }
  const shotIndex = shot ? board.plan!.shots.indexOf(shot) : -1
  const selected =
    board.overview && board.scope.length
      ? board.plan?.shots.filter((s) => board.scope.includes(s.id)) || []
      : shot
        ? [shot]
        : []
  const context =
    view === 'board'
      ? shot
        ? selected.length > 1
          ? '已选 ' + selected.length + ' 镜'
          : '分镜 ' + ((board.plan?.shots.indexOf(selected[0]) ?? shotIndex) + 1)
        : '分镜台'
      : doc
        ? hasRange
          ? '已选 ' + (range[1] - range[0]) + ' 字'
          : labels[kind]
        : view === 'edit'
          ? (picture.rect ? '选框 · ' : picture.shot ? '镜头 ' + picture.shot.index + ' · ' : '') +
            clock(picture.at)
          : view === 'assets'
            ? '素材与音乐'
            : '发布方案'
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [messages, waiting])
  useEffect(() => setAttach(false), [view])
  useEffect(() => {
    if (request) setInput((draft) => (draft.trim() ? draft + '\n' : '') + request.value)
  }, [request])
  async function send(question: string) {
    if (!question.trim() || waiting) return
    if (view === 'board' && shot && (!selected.length || selected.length > 24)) {
      notify('请选 1 至 24 个镜头分批讨论。')
      return
    }
    const ref: Mark | undefined =
      view === 'edit' && p.video && !picture.selected && board.data
        ? {
            id: uid(),
            stamp: board.data.stamp,
            shot: matchShot(board.plan?.shots || [], picture.body ?? 0)?.id || '',
            at: picture.at,
            start: picture.start,
            end: picture.end,
            rect: picture.rect || null,
            text: question,
            done: false,
          }
        : undefined
    const next: Message[] = [...messages, { role: 'user', text: question, ref }]
    setMessages(next)
    setInput('')
    onWaiting(true)
    setTurn(undefined)
    const selection = { kind, before: body, start: range[0], end: range[1] }
    try {
      let frame: string | undefined
      if (attach && view === 'edit') {
        const v = document.querySelector('video')
        if (!v || !v.videoWidth) throw new Error('画面尚未载入，请稍后再试')
        v.pause()
        const canvas = document.createElement('canvas')
        canvas.width = Math.min(v.videoWidth, 1024)
        canvas.height = Math.round((canvas.width * v.videoHeight) / v.videoWidth)
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
        if (picture.rect) {
          const { x, y, w, h } = picture.rect
          ctx.lineWidth = 3
          ctx.strokeStyle = '#ffbe27'
          ctx.strokeRect(x * canvas.width, y * canvas.height, w * canvas.width, h * canvas.height)
        }
        frame = canvas.toDataURL('image/jpeg', 0.87)
        setAttach(false)
      }
      const result = await api<{ reply: string; proposal: string; edits?: Edit[] }>('ask', {
        title: film.title,
        mode: film.mode,
        context,
        question,
        frame,
        history: messages
          .slice(-6)
          .map((m) => ({ role: m.role, text: m.text, design: m.design, proposal: m.proposal })),
        brief: p.docs.brief?.text.slice(0, 3500),
        manuscript: doc ? body.slice(0, 16000) : p.docs.script?.text.slice(0, 7000),
        selection: hasRange ? body.slice(...range) : undefined,
        picture: view === 'edit' ? picture : undefined,
        storyboard:
          view === 'board' && shot
            ? {
                selected: selected.map((s) => ({
                  ...s,
                  gain: +(s.gain * 100).toFixed(3),
                  previous: board.plan?.shots[board.plan.shots.indexOf(s) - 1]?.title,
                  next: board.plan?.shots[board.plan.shots.indexOf(s) + 1]?.title,
                  notes: board.plan?.marks.filter((m) => m.shot === s.id && !m.done).map(referenceNote),
                })),
                outline: board.data?.outline.groups
                  .filter((g) => selected.some((s) => s.cues.some((c) => g.cues.includes(c))))
                  .map(({ title, cues, claim, check, formula, ref }) => ({
                    title,
                    cues,
                    claim,
                    check,
                    formula,
                    ref,
                  })),
                materials: board.data?.assets
                  .filter((a) => selected.some((s) => [s.media, s.music].includes(a.id)))
                  .map((a) => ({ id: a.id, title: a.title, kind: a.category })),
              }
            : undefined,
        metrics: view === 'review' ? metrics : undefined,
      })
      const value: Message[] = [
        ...next,
        {
          role: 'assistant',
          text: result.reply,
          proposal: result.proposal,
          changes:
            view === 'board' && result.edits?.length && board.plan
              ? proposed(board.plan, selected, result.edits)
              : undefined,
        },
      ]
      setMessages(value)
      if (doc && result.proposal) setTurn(selection)
      try {
        await api('chat', { id: p.id, value: value.slice(-60) })
      } catch (e) {
        notify('对话未保存。' + message(e))
      }
    } catch (e) {
      setMessages(messages)
      setInput(question)
      notify(message(e))
    } finally {
      onWaiting(false)
    }
  }
  function clear() {
    if (!messages.length || !confirm('清空这部作品的助手对话？文稿和版本会保留。')) return
    api('chat', { id: p.id, value: [] })
      .then(() => {
        setMessages([])
        setTurn(undefined)
      })
      .catch((e) => notify(message(e)))
  }
  return (
    <aside className="assistant">
      <div className="line aside-head">
        <WandSparkles />
        <strong>创作助手</strong>
        <div className="spacer" />
        <button title="清空对话" disabled={waiting || !messages.length} onClick={clear}>
          <MessageSquarePlus />
        </button>
      </div>
      <div ref={list} className="chat">
        {!messages.length && (
          <div className="welcome">
            <div className="spark">
              <WandSparkles size={23} />
            </div>
            <h2>{view === 'edit' ? '一起看看这一镜' : '从哪里开始？'}</h2>
            <p>
              {view === 'edit'
                ? '我能结合当前镜头、时间和对应口播，帮你推敲节奏与表达。'
                : view === 'board'
                  ? '选一镜，结合画面任务、素材名称和未解决批注，生成可以采用的分镜建议。'
                  : '我会结合这部作品的简报和当前内容，给出可以修改和采用的建议。'}
            </p>
            {examples[view].map((t) => (
              <button key={t} onClick={() => setInput(t)}>
                {t}
                <ArrowUpRight />
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={'msg ' + m.role}>
            {m.ref && (
              <div>
                <button
                  className="on"
                  disabled={!p.video || m.ref.stamp !== board.data?.stamp}
                  onClick={() => jump(m.ref!)}
                >
                  <ScanLine />
                  {m.ref.rect ? '画面选框' : '回到原片'} · {fmt(m.ref.at)}
                </button>
              </div>
            )}
            {m.text}
            {m.role === 'user' && m.ref && pauseButton(m.text, m.ref.at)}
            {m.changes && (
              <div className="proposal">
                <strong>
                  {m.changes.before.length} 镜 · {m.changes.edits.length} 项建议
                </strong>
                <p>{[...new Set(m.changes.edits.map((v) => fields[v.field]))].join('、')}</p>
                {view === 'board' && (
                  <button
                    className="primary"
                    disabled={!!board.busy || waiting}
                    onClick={() => board.setProposal(m.changes)}
                  >
                    预览修改
                  </button>
                )}
              </div>
            )}
            {m.design && (
              <div className="proposal">
                <strong>{m.design.title}</strong>
                <p>{m.design.goal}</p>
                <p>{m.design.visual}</p>
                <p>{m.design.sound}</p>
                {view === 'board' && m.shotId === shot?.id && Object.values(m.design).some(Boolean) && (
                  <button
                    className="primary"
                    disabled={!!board.busy || waiting}
                    onClick={() => {
                      if (shot && m.design && board.plan)
                        board.setProposal(
                          proposed(
                            board.plan,
                            [shot],
                            (['title', 'goal', 'visual', 'sound'] as const)
                              .map((field) => ({ id: shot.id, field, value: m.design![field] }))
                              .filter((v) => v.value),
                          ),
                        )
                    }}
                  >
                    预览旧建议
                  </button>
                )}
              </div>
            )}
            {m.proposal && (
              <div className="proposal">
                {m.proposal}
                <div className="line">
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(m.proposal!).then(() => notify('已复制正文'))
                    }
                  >
                    复制
                  </button>
                  {turn && i === messages.length - 1 && doc && turn.kind === kind && (
                    <button
                      className="primary"
                      onClick={() => {
                        if (apply(turn, m.proposal!)) setTurn(undefined)
                      }}
                    >
                      <Check />
                      {turn.start === turn.end ? '追加到草稿' : '替换选区'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
        {waiting && (
          <p className="line">
            <LoaderCircle className="spin" />
            正在构思…
          </p>
        )}
      </div>
      <div className="composer">
        <div className="line">
          <div className="tag">
            {doc ? <TextSelect /> : <ScanLine />}
            {context}
          </div>
          {view === 'edit' && p.video && (
            <label className="line attach">
              <input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} />
              附当前帧
            </label>
          )}
        </div>
        <textarea
          aria-label="创作要求"
          value={input}
          placeholder="描述你想怎么改…"
          rows={3}
          maxLength={5000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send(input)
            }
          }}
        />
        <div className="line">
          {pauseButton(input, picture.at) ?? <small>Codex · 只读建议</small>}
          <div className="spacer" />
          {waiting ? (
            <button className="primary round" title="停止" onClick={() => api('stop')}>
              <Square />
            </button>
          ) : (
            <button
              className="primary round"
              title="发送"
              disabled={!input.trim() || !!board.busy}
              onClick={() => send(input)}
            >
              <ArrowUp />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
