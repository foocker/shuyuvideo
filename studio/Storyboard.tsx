import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CirclePlay,
  Clapperboard,
  Copy,
  FileText,
  Film,
  FolderPlus,
  History,
  Layers3,
  ListVideo,
  Music2,
  Plus,
  Redo2,
  Save,
  Scan,
  Trash2,
  Undo2,
  X,
  LoaderCircle,
  MessageCircle,
  Video,
  Image as ImageIcon,
  AlertCircle,
  RotateCcw,
} from 'lucide-react'
import {
  custom,
  fmt,
  mergeSource,
  phase,
  recordingFor,
  selectTakes,
  uid,
  type Card,
  type Mark,
  type Material,
  type Take,
} from './boardModel'
import { CueReader } from './CueReader'
import { Overview, SourceNote } from './Overview'
import { ChangeReview, MassEdit } from './ChangeReview'
import './overview.css'
import type { BoardController } from './useBoard'
import type { Project } from './types'

type Props = {
  board: BoardController
  p: Project
  jump: (pos: number, mark?: Mark) => void
  write: () => void
  notify: (text: string) => void
  discuss: (s: string) => void
}
const sequence = (i: number) => String(i + 1).padStart(2, '0')
const tabNames = { design: '分镜设计', media: '素材', takes: '审片', marks: '批注' }
const date = (iso: string) =>
  new Date(iso).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
const shortTitle = (shot: Card) => shot.title.trim() || '未命名镜头'
function Floating({
  children,
  title,
  close,
}: {
  children: React.ReactNode
  title: string
  close: () => void
}) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])
  return (
    <div className="overlay" onClick={close}>
      <div className="board-modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="line">
          <h2>{title}</h2>
          <div className="spacer" />
          <button onClick={close} title="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Share one decoder for poster extraction instead of mounting a video per shot.
function usePosters(src: string | undefined, times: number[]) {
  const [frames, update] = useState<Record<string, string>>({})
  const schedule = times.join(',')
  useEffect(() => {
    if (!src || !schedule) return
    const v = document.createElement('video'),
      c = document.createElement('canvas')
    const points = [...new Set(schedule.split(',').map(Number))]
    v.muted = true
    c.width = 256
    c.height = 144
    let i = 0
    const next = () => {
      if (i < points.length) v.currentTime = Math.min(Math.max(v.duration - 0.05, 0), points[i])
      else v.removeAttribute('src')
    }
    v.onloadeddata = next
    v.onseeked = () => {
      const key = src + '#' + points[i++]
      const ctx = c.getContext('2d')!
      ctx.drawImage(v, 0, 0, 256, 144)
      const poster = c.toDataURL('image/jpeg', 0.79)
      update((prev) => ({ ...prev, [key]: poster }))
      next()
    }
    v.src = src
    return () => {
      v.onseeked = v.onloadeddata = null
      v.removeAttribute('src')
      v.load()
    }
  }, [src, schedule])
  return (t: number) => frames[src + '#' + t]
}
function NumberField({
  label,
  value,
  change,
  max = 3600,
  min = 0,
}: {
  label: string
  value: number
  change: (v: number) => void
  max?: number
  min?: number
}) {
  const [raw, setRaw] = useState(String(value)),
    ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (document.activeElement !== ref.current) setRaw(String(value))
  }, [value])
  return (
    <label className="board-num">
      {label}
      <input
        ref={ref}
        type="number"
        step="0.01"
        value={raw}
        min={min}
        max={max}
        onChange={(e) => {
          const n = e.target.valueAsNumber
          setRaw(e.target.value)
          if (Number.isFinite(n) && n >= min && n <= max) change(n)
        }}
        onBlur={() => setRaw(String(value))}
      />
    </label>
  )
}
function Candidate({
  current,
  takes,
  board,
  shot,
  p,
}: {
  current?: Take
  takes: Take[]
  board: BoardController
  shot: Card
  p: Project
}) {
  const [against, compare] = useState(''),
    [side, flip] = useState(false)
  const offset = board.data!.offset + (shot.at || 0)
  const video = useRef<HTMLVideoElement>(null),
    position = useRef(0)
  const other = takes.find((t) => t.id === against)
  const useFilm = shot.at !== null && !!p.video && !other
  const showOther = !!(side && (other || useFilm))
  const start = showOther && useFilm ? offset : 0
  const next = showOther ? other?.url || p.video : current?.url
  const [loop, repeat] = useState(true)
  const limit = showOther && other ? other.duration : current?.duration || 0
  useEffect(() => {
    flip(false)
    position.current = 0
  }, [current?.id])
  if (!current)
    return (
      <div className="board-zero">
        <Video />
        <h3>先看一版再决定</h3>
        <p>用现有画面、选定的本地素材或分镜字卡制作这一镜。保留每次试制结果。</p>
        <button className="primary" onClick={() => board.build([shot.id])}>
          试制本镜
        </button>
      </div>
    )
  const items = takes.filter((t) => t.id !== current.id)
  const order = board.plan!.shots
  const rest = order.slice(order.indexOf(shot) + 1).concat(order.slice(0, order.indexOf(shot)))
  const nextShot = rest.find((item) => phase(board.data!, item) === '待审片')
  function toggle(compare: boolean) {
    if (showOther === compare) return
    position.current = Math.max(0, (video.current?.currentTime || 0) - start)
    flip(compare)
  }
  return (
    <div className="candidate">
      <div className="line wrap">
        <strong>第 {takes.length - takes.indexOf(current)} 版</strong>
        <small>
          {fmt(current.duration)} · {date(current.date)}
        </small>
        <div className="spacer" />
        {current.current && shot.pick !== current.id && nextShot && (
          <button className="border" onClick={() => board.decide(shot, current.id, nextShot.id)}>
            采用并看下一镜
            <ChevronRight />
          </button>
        )}
        {current.current ? (
          shot.pick === current.id ? (
            <button className="on" onClick={() => board.decide(shot, '')}>
              <Check />
              已采用 · 退回
            </button>
          ) : (
            <button className="primary" onClick={() => board.decide(shot, current.id)}>
              <Check />
              采用本版
            </button>
          )
        ) : (
          <button
            className="border"
            onClick={() => {
              board.patch({ ...current.settings, pick: '' })
              board.setPanel('design')
            }}
          >
            <RotateCcw />
            载入旧设置
          </button>
        )}
      </div>
      <video
        key={next}
        className="proof"
        ref={video}
        src={next}
        playsInline
        controls
        onLoadedMetadata={(e) => {
          e.currentTarget.currentTime = start + Math.min(position.current, Math.max(0, limit - 0.06))
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget
          if (el.seeking) return
          if (el.currentTime < start - 0.03) el.currentTime = start
          if (el.currentTime >= start + limit - 0.015 && !el.paused) {
            if (loop) el.currentTime = start
            else el.pause()
          }
        }}
        onEnded={(e) => {
          if (loop) {
            e.currentTarget.currentTime = start
            e.currentTarget.play().catch(() => {})
          }
        }}
      />
      <div className="line wrap">
        <button className={!showOther ? 'on' : 'border'} onClick={() => toggle(false)}>
          A 当前版
        </button>
        {(useFilm || items.length > 0 || (p.video && shot.at !== null)) && (
          <>
            <button className={showOther ? 'on' : 'border'} onClick={() => toggle(true)}>
              B 对照
            </button>
            <select
              aria-label="对照版本"
              value={other?.id || ''}
              onChange={(e) => {
                compare(e.target.value)
                toggle(true)
              }}
            >
              {p.video && shot.at !== null ? (
                <option value="">原片</option>
              ) : (
                <option value="" disabled>
                  选择旧版
                </option>
              )}
              {items.map((t) => (
                <option key={t.id} value={t.id}>
                  第 {takes.length - takes.indexOf(t)} 版
                </option>
              ))}
            </select>
          </>
        )}
        <div className="spacer" />
        <label className="line">
          <input type="checkbox" checked={loop} onChange={(e) => repeat(e.target.checked)} />
          循环
        </label>
      </div>
      {!current.current && (
        <p className="muted">此版本与当前设计或素材不一致。可以载入旧设置再核对，或按新设计试制。</p>
      )}
      <h3>试制记录</h3>
      {takes.map((t, i) => (
        <button
          key={t.id}
          className={'receipt ' + (t.id === current.id ? 'on' : '')}
          onClick={() => {
            flip(false)
            position.current = 0
            board.setShowVersion(t.id)
          }}
        >
          <CirclePlay />第 {takes.length - i} 版 <small>{date(t.date)}</small>
          <span className="spacer" />
          {shot.pick === t.id && t.current ? '已采用' : t.current ? '待审' : '历史'}
        </button>
      ))}
    </div>
  )
}
function MediaPicker({ board, shot }: { board: BoardController; shot: Card }) {
  const [filter, setFilter] = useState(''),
    [group, setGroup] = useState<'picture' | 'music'>('picture')
  const state = board.data!,
    audio = group === 'music'
  const assets = state.assets.filter(
    (a) =>
      audio === ['音乐', '音效'].includes(a.category) &&
      [a.title, a.style, a.use, a.author].join(' ').toLowerCase().includes(filter.trim().toLowerCase()),
  )
  const asset = state.assets.find((a) => a.id === (audio ? shot.music : shot.media))
  const counts = (id: string) => board.plan!.shots.filter((s) => s.media === id || s.music === id).length
  const select = (item: Material) =>
    board.patch(audio ? { music: item.id } : { media: item.id, crop: null, inPoint: 0 })
  return (
    <>
      <div className="line wrap">
        <button className={!audio ? 'on' : ''} onClick={() => setGroup('picture')}>
          <ImageIcon />
          画面
        </button>
        <button className={audio ? 'on' : ''} onClick={() => setGroup('music')}>
          <Music2 />
          声音
        </button>
        <div className="spacer" />
        <button className="border" onClick={board.importFiles}>
          <FolderPlus />
          添加素材
        </button>
      </div>
      <div className="link-box">
        {!audio && (
          <div className="line wrap">
            {state.stamp && (
              <button
                className={shot.media === 'film' ? 'on' : 'border'}
                onClick={() =>
                  board.patch({
                    at: shot.at ?? 0,
                    media: 'film',
                    crop: null,
                    keepAudio: true,
                    useVoice: false,
                  })
                }
              >
                原片画面
              </button>
            )}
            <button
              className={shot.media === 'card' ? 'on' : 'border'}
              onClick={() => board.patch({ media: 'card', crop: null })}
            >
              分镜字卡
            </button>
            {shot.crop && (
              <button className="border" onClick={() => board.patch({ crop: null })}>
                取消取景
              </button>
            )}
            {asset?.category === '视频' && (
              <NumberField
                label="素材入点（秒）"
                value={shot.inPoint}
                change={(n) => board.patch({ inPoint: n }, 'inPoint')}
              />
            )}
          </div>
        )}
        {asset && (
          <>
            <p>{asset.title}</p>
            {audio ? (
              <>
                <audio controls src={asset.url} />
                <div className="line">
                  <small>音量 {Math.round(shot.gain * 100)}%</small>
                  <input
                    aria-label="样片音乐音量"
                    type="range"
                    min="0"
                    max="1"
                    step=".01"
                    value={shot.gain}
                    onChange={(e) => board.patch({ gain: +e.target.value }, 'gain')}
                  />
                  <button onClick={() => board.patch({ music: '' })}>移除</button>
                </div>
              </>
            ) : asset.category === '图片' ? (
              <img src={asset.url} />
            ) : (
              <video src={asset.url} controls />
            )}
            <small>
              {asset.license || '本片已有素材'} · {counts(asset.id)} 镜引用
            </small>
          </>
        )}
        {audio && shot.at !== null && (
          <label className="line wrap">
            样片原声
            <select
              aria-label="选择样片原声"
              value={shot.useVoice ? 'voice' : shot.keepAudio ? 'film' : 'none'}
              onChange={(e) =>
                board.patch({ keepAudio: e.target.value === 'film', useVoice: e.target.value === 'voice' })
              }
            >
              <option value="none">无</option>
              {(state.stamp || shot.keepAudio) && (
                <option value="film" disabled={!state.stamp}>
                  原片混音
                </option>
              )}
              <option value="voice" disabled={!recordingFor(state, shot).length}>
                实测逐句配音
              </option>
            </select>
          </label>
        )}
        <small>
          {audio
            ? '音乐从每镜起点播放，不循环。仅供试剪，正式采用前需核对授权。'
            : '参考视频只取画面，时长不足时定格末帧。文字说明不会自动生成动画。'}
        </small>
      </div>
      <input
        className="find"
        placeholder={audio ? '搜索风格、名称、用途' : '搜索本片图片和视频'}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <div className="options">
        {assets.map((a) => (
          <button
            key={a.id}
            title={a.title}
            className={asset?.id === a.id ? 'on' : ''}
            onClick={() => select(a)}
          >
            {a.category === '图片' ? <img src={a.url} loading="lazy" /> : audio ? <Music2 /> : <Film />}
            <span>
              {a.title}
              <small>
                {a.style || a.category} · {counts(a.id)} 镜
              </small>
            </span>
            {asset?.id === a.id && <Check />}
          </button>
        ))}
      </div>
      {!assets.length && <p className="muted">没有匹配项。可添加本地素材，多镜共用一份副本。</p>}
    </>
  )
}
function Notes({
  board,
  jump,
  discuss,
}: {
  board: BoardController
  jump: Props['jump']
  discuss: Props['discuss']
}) {
  const { plan, active, data } = board
  if (!plan || !data || !active) return null
  const notes = [...plan.marks]
    .reverse()
    .sort((a, b) => Number(b.shot === active.id) - Number(a.shot === active.id))
  const update = (m: Mark) =>
    board.push({ ...plan, marks: plan.marks.map((item) => (item.id === m.id ? m : item)) })
  return (
    <>
      <div className="line">
        <strong>画面批注</strong>
        <small>本镜优先 · 全片 {notes.filter((m) => !m.done).length} 条未解决</small>
      </div>
      {notes.map((m) => {
        const index = plan.shots.findIndex((s) => s.id === m.shot),
          linked = data.stamp && data.stamp === m.stamp
        return (
          <div className={'note ' + (m.done ? 'resolved' : '')} key={m.id}>
            <div className="line">
              <button className="on" disabled={!linked} onClick={() => jump(m.at - data.offset, m)}>
                <Scan />
                {fmt(m.at)}
              </button>
              <small>
                {index < 0
                  ? '未关联'
                  : index === plan.shots.indexOf(active)
                    ? '本镜'
                    : '镜头 ' + sequence(index)}{' '}
                · {m.rect ? '框选区域' : '时间点'}
                {!linked ? ' · 原片有变' : ''}
              </small>
              <div className="spacer" />
              <button
                title="删除批注"
                onClick={() => board.push({ ...plan, marks: plan.marks.filter((v) => v.id !== m.id) })}
              >
                <Trash2 />
              </button>
            </div>
            <p>{m.text}</p>
            <div className="line wrap">
              <button className="border" onClick={() => update({ ...m, done: !m.done })}>
                {m.done ? '重新打开' : '标为解决'}
              </button>
              {m.rect && linked && m.shot === active.id && (
                <button
                  className="border"
                  onClick={() => {
                    board.patch({
                      crop: m.rect,
                      media: 'film',
                      at: active.at ?? Math.max(0, m.start - data.offset),
                    })
                    board.setPanel('design')
                  }}
                >
                  按框取景
                </button>
              )}
              <button
                onClick={() => {
                  if (index >= 0) board.choose(m.shot)
                  discuss('请为 ' + fmt(m.at) + ' 的批注设计具体改法。' + m.text)
                }}
              >
                问助手
              </button>
            </div>
          </div>
        )
      })}
      {!notes.length && <p className="muted">在剪辑页点击「标注」，可把时间、选框和修改说明一起带回来。</p>}
      {pinned(board) && (
        <button className="border" onClick={() => jump(active.at || 0)}>
          <Scan />
          去原片标注
        </button>
      )}
    </>
  )
}
function pinned(board: BoardController) {
  return !!board.data?.stamp && board.active?.at != null
}
export function Storyboard({ p, board: b, jump, notify, write, discuss }: Props) {
  const { data, plan, active: shot, panel, busy } = b
  const [filter, setFilter] = useState('全部'),
    [batch, setBatch] = useState(false),
    [bulk, setBulk] = useState(false),
    [sync, setSync] = useState(false)
  const pane = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const posterTime = (s: Card) =>
    +(Math.max(0, s.at || 0) + (data?.offset || 0) + s.duration * 0.45).toFixed(2)
  const poster = usePosters(p.video, plan?.shots.filter((s) => s.media === 'film').map(posterTime) ?? [])
  useEffect(() => {
    if (pane.current) pane.current.scrollTop = 0
    list.current?.querySelector('.chosen')?.scrollIntoView({ block: 'nearest' })
  }, [shot?.id, panel, b.overview])
  useEffect(() => {
    if (!b.reel) return
    setBatch(false)
  }, [b.reel])
  if (b.error)
    return (
      <div className="empty">
        <AlertCircle />
        {b.error}
        <button className="border" onClick={b.retry}>
          重新载入
        </button>
      </div>
    )
  if (!data || !plan)
    return (
      <div className="empty">
        <LoaderCircle className="spin" />
        读取本片分镜…
      </div>
    )
  const shots = plan.shots,
    index = shot ? shots.indexOf(shot) : -1
  const statuses = shots.map((s) => phase(data, s)),
    accepted = statuses.filter((s) => s === '已采用').length
  const waiting = shots.filter((_, i) => ['待试制', '需重做'].includes(statuses[i]))
  const remaining = shots.length - accepted
  const stale = plan.basis !== data.seed.basis
  const comparison = stale && sync ? mergeSource(plan, data.seed, data.previous) : null
  const recordings = shot ? recordingFor(data, shot) : []
  const sources = shot
    ? data.outline.groups.filter((g) => g.ref && shot.cues.some((id) => g.cues.includes(id)))
    : []
  const reference = (id: string) => data.assets.find((m) => m.id === id)
  const preview = (s: Card) =>
    s.media === 'film'
      ? poster(posterTime(s))
      : reference(s.media)?.category === '图片'
        ? reference(s.media)?.url
        : undefined
  const add = (copy?: Card) => {
    const row = copy
      ? { ...copy, id: uid(), link: '', pick: '', title: copy.title.slice(0, 90) + ' · 备选' }
      : custom(shots.length + 1)
    const order = [...shots]
    order.splice(index + 1, 0, row)
    b.push({ ...plan, shots: order })
    b.choose(row.id, 'design')
    setFilter('全部')
  }
  function move(by: number) {
    const order = [...shots]
    order.splice(index, 1)
    order.splice(index + by, 0, shot!)
    b.push({ ...plan!, shots: order })
  }
  function remove() {
    const order = shots.filter((s) => s.id !== shot!.id)
    b.push({ ...plan!, shots: order })
    b.choose(order[Math.min(index, order.length - 1)]?.id || '', 'design')
  }
  const takes = shot ? selectTakes(data, shot) : []
  const current =
    takes.find((t) => t.id === b.showVersion) ||
    takes.find((t) => t.id === shot?.pick && t.current) ||
    takes.find((t) => t.current) ||
    takes[0]
  const duration = shots.reduce((a, c) => a + c.duration, 0)
  const fields = [
    ['goal', '想让观众看懂什么', '这一步要回答的问题'],
    ['visual', '画面与动作', '写下主体、变化过程和最后停在哪里'],
    ['sound', '声音与衔接', '声音事件、停顿、切到下一镜的依据'],
  ] as const
  return (
    <div className="story column">
      <div className="line board-top">
        <div className="board-count">
          <strong>分镜台</strong>
          <small>
            {shots.length} 镜 · {fmt(duration)}
          </small>
        </div>
        {!!shots.length && (
          <div className="board-mode" role="group" aria-label="分镜视图">
            <button aria-pressed={b.overview} onClick={() => b.setOverview(true)}>
              总览
            </button>
            <button
              aria-pressed={!b.overview}
              onClick={() => {
                b.setOverview(false)
                b.setScope([])
                setFilter('全部')
              }}
            >
              逐镜
            </button>
          </div>
        )}
        <div className="spacer" />
        <button title="撤销" disabled={!b.canUndo || !!busy} onClick={() => b.undo()}>
          <Undo2 />
        </button>
        <button title="重做" disabled={!b.canRedo || !!busy} onClick={() => b.undo(true)}>
          <Redo2 />
        </button>
        {data.history.length > 0 && (
          <label className="select history">
            <History />
            <select
              aria-label="分镜历史"
              value=""
              disabled={!!busy}
              onChange={(e) => b.restore(e.target.value)}
            >
              <option value="">历史</option>
              {data.history.map((v) => (
                <option key={v} value={v}>
                  {v.slice(0, 8)} {v.slice(9, 11)}:{v.slice(11, 13)}:{v.slice(13, 15)}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        )}
        <button className="border" onClick={b.save} disabled={!!busy || (!b.dirty && !!data.rev)}>
          <Save />
          {b.dirty || !data.rev ? '保存' : '已保存'}
        </button>
        <button className="primary" onClick={() => setBatch(true)}>
          <ListVideo />
          制作队列
        </button>
      </div>
      <div className="line workflow">
        <button className="origin" title="查看来源文稿" onClick={write}>
          <FileText />
          {data.origin}
        </button>
        <ChevronRight />
        <small>{statuses.filter((v) => v === '待审片').length} 待审</small>
        <ChevronRight />
        <small>{accepted} 已采用</small>
        <div className="meter" aria-label="按时长查看镜头">
          {statuses.map((s, i) => (
            <button
              key={shots[i].id}
              className={'stage-' + s}
              aria-current={i === index ? 'step' : undefined}
              style={{ flexGrow: shots[i].duration }}
              title={
                sequence(i) +
                ' · ' +
                shortTitle(shots[i]) +
                ' · ' +
                s +
                ' · ' +
                shots[i].duration.toFixed(1) +
                ' 秒'
              }
              onClick={() => {
                setFilter('全部')
                b.choose(shots[i].id, b.overview ? 'design' : undefined)
              }}
            />
          ))}
        </div>
        {busy ? (
          <span className="tiny">{busy}</span>
        ) : (
          <button onClick={() => setBatch(true)}>{data.reels.length} 份审片</button>
        )}
      </div>
      {data.warning && !p.video && <div className="sync-note">{data.warning}</div>}
      {stale && (
        <div className="line sync-note">
          <span>稿件、配音或成片有更新。请核对变化后再合成审片。</span>
          <button disabled={!!busy} onClick={() => setSync(true)}>
            核对变更
          </button>
        </div>
      )}
      {comparison && (
        <Floating title="同步分镜来源" close={() => setSync(false)}>
          <h3>
            更新 {comparison.changes.updated} 镜，新增 {comparison.changes.added} 镜
          </h3>
          <p>
            按段落编号同步口播、动作和时间，沿用手动顺序，保留 {comparison.changes.edited}{' '}
            镜的手动修改。已改动的试制版本需要重新核对。
          </p>
          {!!comparison.changes.orphaned.length && (
            <p className="failure">
              源稿中已找不到以下镜头。合并时先保留，核对后可以手动删除。
              {comparison.changes.orphaned.join('、')}
            </p>
          )}
          <div className="line wrap">
            <button
              className="border"
              onClick={() => {
                b.push({ ...data.seed, marks: plan.marks })
                setSync(false)
                b.choose(data.seed.shots[0]?.id || '')
                notify('已按最新来源重拆全部分镜，保存前可以撤销')
              }}
            >
              放弃手改，全部重拆
            </button>
            <div className="spacer" />
            <button
              className="primary"
              onClick={() => {
                b.push(comparison.merged)
                setSync(false)
                notify('已合并到草稿，核对后保存分镜')
              }}
            >
              合并到草稿
            </button>
          </div>
        </Floating>
      )}
      {b.overview && shots.length ? (
        <Overview
          board={b}
          p={p}
          preview={preview}
          jump={jump}
          discuss={discuss}
          edit={() => setBulk(true)}
          notify={notify}
        />
      ) : (
        <div className="board-work" inert={!!busy}>
          {!shots.length || !shot ? (
            <div className="board-zero">
              <Layers3 />
              <h2>从一个镜头开始</h2>
              <p>写好口播段落或导演稿分镜表，保存后会自动拆镜。也可以先画出这部片的第一步。</p>
              <div className="line">
                <button className="border" onClick={write}>
                  去写文稿
                </button>
                <button className="primary" onClick={() => add()}>
                  <Plus />
                  新建镜头
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="rail column">
                <div className="line rail-head">
                  <select aria-label="筛选状态" value={filter} onChange={(e) => setFilter(e.target.value)}>
                    {['全部', '待试制', '待审片', '需重做', '缺素材', '已采用'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <div className="spacer" />
                  <button title="新增镜头" onClick={() => add()}>
                    <Plus />
                  </button>
                </div>
                <div className="scroll" ref={list}>
                  {shots.map((s, i) => {
                    if (filter !== '全部' && statuses[i] !== filter) return null
                    const thumb = preview(s)
                    const ns = plan.marks.filter((m) => m.shot === s.id && !m.done).length
                    const step = b.queue.indexOf(s.id)
                    return (
                      <button
                        className={'shot-row ' + (s.id === shot.id ? 'chosen' : '')}
                        key={s.id}
                        onClick={() => b.choose(s.id)}
                        title={s.title}
                      >
                        <div className="shot-top">
                          <span>{sequence(i)}</span>
                          <strong>{shortTitle(s)}</strong>
                        </div>
                        <div className="line">
                          <div className="thumb">
                            {thumb ? (
                              <img src={thumb} />
                            ) : s.media === 'card' ? (
                              <span className="paper-thumb">{sequence(i)}</span>
                            ) : (
                              <Film />
                            )}
                          </div>
                          <div className="shot-status">
                            <small>
                              {s.duration.toFixed(1)} s {ns ? ' · ' + ns + ' 注' : ''}
                            </small>
                            <span className={'stage-' + statuses[i]}>
                              {step >= 0
                                ? step
                                  ? '队列中'
                                  : '试制中'
                                : b.failed[s.id]
                                  ? '试制失败'
                                  : statuses[i]}
                            </span>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                  {filter !== '全部' && !statuses.some((s) => s === filter) && (
                    <p className="muted">暂无此状态的镜头</p>
                  )}
                </div>
              </div>
              <div className="inspector column">
                <div className="line shot-name">
                  <span>{sequence(index)}</span>
                  <input
                    aria-label="镜头名称"
                    value={shot.title}
                    maxLength={100}
                    onChange={(e) => b.patch({ title: e.target.value }, 'title')}
                  />
                  <button title="前移" disabled={index < 1} onClick={() => move(-1)}>
                    <ArrowUp />
                  </button>
                  <button title="后移" disabled={index === shots.length - 1} onClick={() => move(1)}>
                    <ArrowDown />
                  </button>
                  <button title="复制镜头" onClick={() => add(shot)}>
                    <Copy />
                  </button>
                  <button title="删除镜头，可撤销" onClick={remove}>
                    <Trash2 />
                  </button>
                </div>
                <div className="line board-tabs">
                  {(Object.keys(tabNames) as (keyof typeof tabNames)[]).map((k) => (
                    <button key={k} className={panel === k ? 'on' : ''} onClick={() => b.setPanel(k)}>
                      {tabNames[k]}
                      {k === 'takes' && takes.length
                        ? ' ' + takes.length
                        : k === 'marks' && plan.marks.length
                          ? ' ' + plan.marks.length
                          : ''}
                    </button>
                  ))}
                </div>
                <div className="scroll inspector-body" ref={pane}>
                  {b.failed[shot.id] && <div className="failure">{b.failed[shot.id]}</div>}
                  {panel === 'design' && (
                    <>
                      <div className="guide">
                        <button
                          className="art"
                          onClick={() => (pinned(b) ? jump(shot.at!) : b.setPanel('media'))}
                          title={pinned(b) ? '回看原片' : '选择素材'}
                        >
                          {preview(shot) ? (
                            <img src={preview(shot)} />
                          ) : shot.media === 'card' ? (
                            <span className="paper-art">
                              <small>{sequence(index)}　/　分镜草稿</small>
                              <strong>{shortTitle(shot)}</strong>
                              <span>{shot.visual || shot.goal || '点击选择画面素材'}</span>
                            </span>
                          ) : (
                            <span>
                              <ImageIcon />
                              {reference(shot.media)?.title || '选择素材'}
                            </span>
                          )}
                          {shot.crop && (
                            <span className="cropped">
                              <Scan />
                              已取景
                            </span>
                          )}
                          {pinned(b) && (
                            <span className="jump">
                              <CirclePlay />
                              {fmt(shot.at! + data.offset)}
                            </span>
                          )}
                        </button>
                        <div>
                          <small>
                            {shot.quote ? '对应口播' : '制作输入'}
                            {shot.cues.length ? ' · ' + shot.cues.slice(0, 4).join('、') : ''}
                          </small>
                          {recordings.length > 0 && recordings.map((r) => r.text).join('') === shot.quote ? (
                            <CueReader
                              key={data.seed.basis + shot.id + recordings.map((r) => r.id).join(':')}
                              lines={recordings}
                              project={p.id}
                              source={data.seed.basis}
                              discuss={discuss}
                            />
                          ) : (
                            <p>{shot.quote || shot.visual || shot.goal || '暂未关联口播，先定画面。'}</p>
                          )}
                        </div>
                      </div>
                      {sources.map((source) => (
                        <details className="shot-source" key={source.title}>
                          <summary>
                            证明依据　{source.ref} · {source.title}
                          </summary>
                          <SourceNote step={source} board={b} />
                        </details>
                      ))}
                      <div className="line wrap timing">
                        {shot.at !== null && (
                          <NumberField
                            label="正文入点（秒）"
                            value={shot.at}
                            change={(n) => b.patch({ at: n }, 'at')}
                            max={86400}
                          />
                        )}
                        <NumberField
                          label="时长（秒）"
                          value={shot.duration}
                          min={0.1}
                          change={(n) => b.patch({ duration: n }, 'duration')}
                        />
                        <button className="border" onClick={() => b.setPanel('media')}>
                          {shot.media === 'film'
                            ? '原片画面'
                            : shot.media === 'card'
                              ? '分镜字卡'
                              : '已选素材'}
                          {shot.useVoice ? ' + 配音' : shot.keepAudio ? ' + 原声' : ''}
                          {shot.music ? ' + 音乐' : ''}
                          <ChevronRight />
                        </button>
                      </div>
                      {fields.map(([key, title, placeholder]) => (
                        <label className="board-field" key={key}>
                          {title}
                          <textarea
                            rows={key === 'visual' ? 3 : 2}
                            value={shot[key]}
                            placeholder={placeholder}
                            onChange={(e) => b.patch({ [key]: e.target.value }, key)}
                          />
                        </label>
                      ))}
                    </>
                  )}
                  {panel === 'media' && <MediaPicker key={shot.id} board={b} shot={shot} />}
                  {panel === 'takes' && (
                    <Candidate key={shot.id} current={current} takes={takes} board={b} shot={shot} p={p} />
                  )}
                  {panel === 'marks' && <Notes board={b} jump={jump} discuss={discuss} />}
                </div>
                <div className="line shot-foot">
                  <button
                    onClick={() =>
                      discuss('请针对这一个镜头提出具体的分镜设计，写清观众要看懂什么、画面动作和声音。')
                    }
                  >
                    <MessageCircle />
                    请助手设计
                  </button>
                  <div className="spacer" />
                  <button
                    className="primary"
                    disabled={statuses[index] === '缺素材'}
                    onClick={() => b.build([shot.id])}
                  >
                    <Clapperboard />
                    试制本镜
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
      {bulk && (
        <Floating title="批量修改" close={() => setBulk(false)}>
          <MassEdit
            board={b}
            shots={shots.filter((s) => b.scope.includes(s.id))}
            close={() => setBulk(false)}
          />
        </Floating>
      )}
      {b.proposal && (
        <Floating title="预览分镜修改" close={() => b.setProposal(undefined)}>
          <ChangeReview board={b} />
        </Floating>
      )}
      {batch && (
        <Floating title="制作队列" close={() => setBatch(false)}>
          <div className="line wrap">
            <strong>
              {accepted} / {shots.length} 镜已采用
            </strong>
            <div className="spacer" />
            {busy ? (
              <button disabled={!b.queue.length} className="border" onClick={b.stop}>
                当前镜完成后停止
              </button>
            ) : (
              <button
                className="border"
                disabled={!waiting.length || stale}
                onClick={() => b.build(waiting.map((s) => s.id))}
              >
                试制缺少的 {waiting.length} 镜
              </button>
            )}
            <button
              className="primary"
              disabled={!!busy || remaining > 0 || !shots.length || stale}
              onClick={b.assemble}
            >
              合成审片
            </button>
          </div>
          {!busy && !!data.pending.length && !stale && !b.dirty && (
            <div className="line sync-note">
              <span>上次队列还有 {data.pending.length} 镜未完成，已生成的版本会保留。</span>
              <button onClick={() => b.build(data.pending.map((s) => s.id))}>继续未完成镜头</button>
            </div>
          )}
          <div className="line wrap">
            <p>本机按顺序生成 960 × 540 样片。逐镜采用后再合成，不改动正式成片。</p>
            <div className="spacer" />
            <button
              className="border"
              disabled={!!busy || b.dirty || !shots.length}
              title={b.dirty ? '请先保存当前分镜' : '导出带出处、时间、动作和审片结论的 Markdown 文件'}
              onClick={b.exportSheet}
            >
              <FileText />
              导出制作单
            </button>
          </div>
          <div className="scroll queue-list">
            {shots.map((s, i) => (
              <button
                key={s.id}
                disabled={!!busy}
                onClick={() => {
                  b.choose(s.id, 'takes')
                  setBatch(false)
                }}
              >
                {b.queue[0] === s.id ? (
                  <LoaderCircle className="spin" />
                ) : statuses[i] === '已采用' ? (
                  <CircleCheck />
                ) : (
                  <CirclePlay />
                )}
                {sequence(i)} <span>{s.title}</span>
                <small>{s.duration.toFixed(1)} s</small>
                <strong>
                  {b.queue.includes(s.id)
                    ? b.queue[0] === s.id
                      ? '正在试制'
                      : '队列中'
                    : b.failed[s.id]
                      ? '失败 · 重试'
                      : statuses[i]}
                </strong>
                <ChevronRight />
              </button>
            ))}
          </div>
          {data.reels.length > 0 && (
            <div className="reels">
              {data.reels.map((r, i) => (
                <button key={r.id} onClick={() => b.setReel(r)}>
                  <CirclePlay />
                  审片 {data.reels.length - i} · {fmt(r.duration)} · {date(r.date)}
                </button>
              ))}
            </div>
          )}
        </Floating>
      )}
      {b.reel && (
        <Floating title="分镜审片" close={() => b.setReel(undefined)}>
          <video className="reel" controls src={b.reel.url} />
          <small>
            {date(b.reel.date)} · {b.reel.takes.length} 镜 · 仅供审片
          </small>
        </Floating>
      )}
    </div>
  )
}
