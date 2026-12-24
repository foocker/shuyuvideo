import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  Search,
  PanelLeft,
  PanelRight,
  Lightbulb,
  FileText,
  Clapperboard,
  Library,
  Send,
  ChartNoAxesCombined,
  FolderOpen,
  LoaderCircle,
  X,
  Film as FilmIcon,
  PanelsTopLeft,
  RefreshCw,
} from 'lucide-react'
import {
  api,
  message,
  type Project,
  type Film,
  type Doc,
  type View,
  type Kind,
  type Picture,
  type AudioItem,
  type Turn,
} from './types'
import { Player } from './Player'
import { Assistant } from './Assistant'
import { Editor } from './Editor'
import { Create, Assets, Metrics } from './Panels'
import { Publish } from './Publishing'
import './style.css'
import './story.css'
import './publishing.css'
import { Storyboard } from './Storyboard'
import { useBoard } from './useBoard'
import { manuscriptPosition, type Jump, type Mark } from './boardModel'

const nav = [
  ['ideas', '选题', Lightbulb],
  ['script', '文稿', FileText],
  ['board', '分镜', PanelsTopLeft],
  ['edit', '剪辑', Clapperboard],
  ['assets', '素材', Library],
  ['publish', '发布', Send],
  ['review', '复盘', ChartNoAxesCombined],
] as const
const freshPicture = { at: 0, start: 0, end: 0 }

function App() {
  const [films, setFilms] = useState<Film[]>([]),
    [p, setP] = useState<Project>()
  const [filter, setFilter] = useState(''),
    [left, setLeft] = useState(innerWidth > 1180),
    [right, setRight] = useState(true)
  const [view, setView] = useState<View>('edit'),
    [kind, setKind] = useState<Kind>('ideas')
  const [busy, setBusy] = useState(''),
    [waiting, setWaiting] = useState(false),
    [toast, setToast] = useState(''),
    [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState(''),
    [range, setRange] = useState<[number, number]>([0, 0])
  const [metrics, setMetrics] = useState<Project['metrics']>({})
  const [picture, setPicture] = useState<Picture>(freshPicture),
    [music, setMusic] = useState<AudioItem>()
  const [initial, setInitial] = useState(-1)
  const [locate, setLocate] = useState('')
  const [jump, setJump] = useState<Jump>()
  const [pauseRequest, editPause] = useState<{ at: number }>()
  const [postingDirty, setPostingDirty] = useState(false)
  const [epoch, reopen] = useState(0)
  const [request, setRequest] = useState<{ value: string }>()
  const b = useBoard(p, epoch, notify)
  const occupied = busy || b.busy
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const film = films.find((f) => f.id === p?.id)
  const doc = p?.docs[kind]
  const dirty = (view === 'publish' && postingDirty) || (!!doc && (draft !== doc.text || JSON.stringify(metrics) !== JSON.stringify(p?.metrics)))
  const isDoc = ['ideas', 'script', 'review'].includes(view)
  const cueId = kind === 'script' ? manuscriptPosition(draft, range[0]) : ''
  const related = cueId && b.plan?.shots.find((s) => s.cues.includes(cueId))
  function notify(s: string) {
    clearTimeout(timer.current)
    setToast(s)
    timer.current = setTimeout(() => setToast(''), s.length > 65 ? 18000 : 5200)
  }
  async function job(label: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(label)
    try {
      await action()
    } catch (e) {
      notify(message(e))
    } finally {
      setBusy('')
    }
  }
  function leave(project = true) {
    if (occupied || waiting) {
      notify('请等待当前任务完成，或先停止生成。')
      return false
    }
    return !(dirty || (project && b.dirty)) || confirm('放弃当前未保存的修改？')
  }
  async function load(id: string, force?: View) {
    const next = await api<Project>('open', { id })
    const where = force || (next.video ? 'edit' : next.clock ? 'board' : 'ideas')
    const k =
      where === 'script'
        ? next.docs.script
          ? 'script'
          : 'direction'
        : where === 'review'
          ? 'review'
          : 'ideas'
    setP(next)
    reopen((v) => v + 1)
    setRequest(undefined)
    setJump(undefined)
    editPause(undefined)
    setKind(k)
    setDraft(next.docs[k]!.text)
    setView(where)
    setMetrics(next.metrics)
    setPicture(freshPicture)
    setInitial(-1)
    setLocate('')
    setRange([0, 0])
    setMusic(undefined)
    localStorage.setItem('recent', id)
  }
  async function refresh(id?: string, force?: View) {
    const list = await api<Film[]>('list')
    setFilms(list)
    const last = id || p?.id || localStorage.getItem('recent')
    const first =
      list.find((f) => f.id === last) || list.find((f) => f.ready && f.mode === 'explainer') || list[0]
    if (first) await load(first.id, force)
    else setP(undefined)
  }
  useEffect(() => {
    job('正在打开工作区', () => refresh())
  }, [])
  useEffect(() => window.studio.dirty(dirty || b.dirty || !!b.busy), [dirty, b.dirty, b.busy])
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (isDoc && dirty && !occupied) save()
        if (view === 'board' && !occupied) b.save()
      }
      if (e.key === 'Escape' && !busy) {
        setCreating(false)
        setToast('')
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  })
  function change(next: View, k?: Kind, position?: number, mark?: Mark) {
    if (!p || !leave(false)) return
    setJump(mark ? { key: Date.now(), mark } : undefined)
    setLocate(next === 'script' && view === 'board' && k !== 'direction' ? b.active?.cues[0] || '' : '')
    const target =
      k ||
      (next === 'script' ? (p.docs.script ? 'script' : 'direction') : next === 'review' ? 'review' : 'ideas')
    setInitial(position ?? (view === 'edit' ? Math.max(0, picture.body ?? 0) : initial))
    setView(next)
    setKind(target)
    setDraft(p.docs[target]!.text)
    setRange([0, 0])
    setMetrics(p.metrics)
  }
  function replaceDoc(updated: Doc) {
    setP((current) => current && { ...current, docs: { ...current.docs, [kind]: updated } })
    setDraft(updated.text)
    setRange([0, 0])
  }
  function save() {
    if (!doc || !p || busy) return
    job('正在保存', async () => {
      if (view === 'review') {
        for (const r of Object.values(metrics)) {
          if (
            [r.plays, r.likes, r.favorites].some((s) => +s < 0 || !Number.isSafeInteger(+s)) ||
            +r.completion < 0 ||
            +r.completion > 100
          )
            throw new Error('请填写非负整数，完播率为 0 到 100')
        }
        await api('metrics', { id: p.id, value: metrics })
        setP((c) => c && { ...c, metrics })
      }
      if (doc.text !== draft)
        replaceDoc(await api('save', { id: p.id, kind, text: draft, hash: doc.hash, name: doc.name }))
      notify(kind === 'script' ? '已保存文稿。请同步配音稿后再制作新配音。' : '已保存至本地')
    })
  }
  function apply(turn: Turn, proposal: string) {
    if (!doc || doc.locked || turn.kind !== kind || turn.before !== draft || busy) {
      notify('请先启用编辑，并核对生成时的稿件。可以复制建议手动合并。')
      return false
    }
    const { start, end } = turn
    if (
      draft.startsWith('<!-- shuyu-script/v1 -->') &&
      (start === end || draft.slice(start, end).includes('<!--'))
    ) {
      notify('标记式稿件请在分句中选择正文后改写，或复制建议手动合并。')
      return false
    }
    setDraft(
      start === end
        ? draft.trimEnd() + (draft.trim() ? '\n\n' : '') + proposal
        : draft.slice(0, start) + proposal + draft.slice(end),
    )
    setRange([0, 0])
    notify('已放入草稿，核对后按 Ctrl+S 保存')
    return true
  }
  function create(id: string, title: string, mode: string, style: string) {
    job('正在创建作品', async () => {
      await api('create', { id, title, mode, style })
      setCreating(false)
      setFilter('')
      await refresh(id, 'ideas')
    })
  }
  return (
    <div className="app">
      {left && (
        <aside className="sidebar">
          <div className="brand line">
            <span>Ω</span>数语 <b>Studio</b>
            <div className="spacer" />
            <button title="收起侧栏" onClick={() => setLeft(false)}>
              <PanelLeft />
            </button>
          </div>
          <button
            className="new"
            onClick={() => {
              if (leave()) setCreating(true)
            }}
          >
            <Plus />
            新建作品
          </button>
          <label className="search">
            <Search />
            <input
              aria-label="查找作品"
              placeholder="查找作品"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </label>
          <div className="line count">
            本地作品　{films.length}
            <div className="spacer" />
            <button
              title="重新加载"
              onClick={() => {
                if (leave()) job('正在刷新', () => refresh())
              }}
            >
              <RefreshCw />
            </button>
          </div>
          <div className="scroll library">
            {films
              .filter((f) => (f.title + f.id).toLowerCase().includes(filter.toLowerCase()))
              .map((f) => (
                <button
                  key={f.id}
                  className={p?.id === f.id ? 'current' : ''}
                  title={f.title + ' · ' + f.id}
                  onClick={() => {
                    if (f.id !== p?.id && leave()) job('打开作品', () => load(f.id))
                  }}
                >
                  {f.cover ? (
                    <img src={f.cover} decoding="async" />
                  ) : (
                    <div className="placeholder">
                      <FilmIcon />
                    </div>
                  )}
                  <span>
                    {f.title}
                    <small>
                      {f.mode === 'explainer' ? '讲解' : '动画'} · {f.ready ? '已有成片' : '创作中'}
                    </small>
                  </span>
                </button>
              ))}
          </div>
        </aside>
      )}
      <div className="workspace column">
        <header className="line">
          {!left && (
            <button title="展开作品" onClick={() => setLeft(true)}>
              <PanelLeft />
            </button>
          )}
          <strong>
            {film?.title || '数语 Studio'}
            {dirty || b.dirty ? ' ·' : ''}
          </strong>
          {film && (
            <button
              title="打开作品源码"
              onClick={() => api('folder', { id: film.id }).catch((e) => notify(message(e)))}
            >
              <FolderOpen />
            </button>
          )}
          <div className="spacer" />
          {occupied ? (
            <span className="line task">
              <LoaderCircle className="spin" />
              {occupied}
            </span>
          ) : (
            <small className="local">本地工作区</small>
          )}
          <button title="创作助手" className={right ? 'on' : ''} onClick={() => setRight(!right)}>
            <PanelRight />
          </button>
        </header>
        {p && film && doc ? (
          <div className="desk">
            <main className="column">
              <nav className="line">
                {nav.map(([k, t, Icon]) => (
                  <button
                    key={k}
                    className={view === k ? 'active' : ''}
                    onClick={() => {
                      if (k !== view) change(k)
                    }}
                  >
                    <Icon />
                    {t}
                  </button>
                ))}
              </nav>
              <div className="content column" inert={!!busy}>
                {view === 'edit' && (
                  <Player
                    key={p.id}
                    p={p}
                    initial={initial}
                    focus={setPicture}
                    music={music}
                    removeMusic={() => setMusic(undefined)}
                    busy={!!occupied || waiting}
                    job={job}
                    notify={notify}
                    added={(item) =>
                      setP(
                        (current) =>
                          current && {
                            ...current,
                            versions: [item, ...current.versions.filter((x) => x.url !== item.url)],
                          },
                      )
                    }
                    board={b}
                    jump={jump}
                    pauseRequest={pauseRequest}
                    clearPause={() => editPause(undefined)}
                    openBoard={(key, design) => {
                      if (key) b.choose(key, design ? 'design' : 'marks')
                      else b.setPanel('marks')
                      change('board')
                    }}
                  />
                )}
                {view === 'board' && (
                  <Storyboard
                    key={p.id}
                    board={b}
                    p={p}
                    notify={notify}
                    discuss={(s) => {
                      setRight(true)
                      setRequest({ value: s })
                    }}
                    jump={(t, m) => change('edit', undefined, t, m)}
                    write={() =>
                      change('script', b.data?.origin === '导演稿分镜表' ? 'direction' : undefined)
                    }
                  />
                )}
                {view === 'assets' && (
                  <Assets
                    id={p.id}
                    ready={!!p.video}
                    onPick={(a) => {
                      if (!waiting) {
                        setMusic(a)
                        change('edit')
                      }
                    }}
                  />
                )}
                {view === 'publish' && (
                  <Publish
                    key={p.id}
                    p={p}
                    film={film}
                    job={job}
                    notify={notify}
                    busy={!!occupied || waiting}
                    boardDirty={b.dirty}
                    markDirty={setPostingDirty}
                    refresh={() => refresh(p.id, 'publish')}
                  />
                )}
                {view === 'review' && <Metrics value={metrics} change={setMetrics} />}
                {isDoc && (
                  <Editor
                    key={p.id + kind}
                    p={p}
                    kind={kind}
                    view={view}
                    doc={doc}
                    text={draft}
                    dirty={dirty}
                    onText={(s) => {
                      setDraft(s)
                      setRange([0, 0])
                    }}
                    choose={(k) => {
                      if (k !== kind) change(view, k)
                    }}
                    save={save}
                    onSelect={setRange}
                    locate={locate}
                    showBoard={
                      related
                        ? () => {
                            b.choose(related.id, 'design')
                            change('board')
                          }
                        : undefined
                    }
                    notify={notify}
                    jump={(t) => change('edit', undefined, t)}
                    importDoc={() =>
                      job('正在导入旧稿', async () => {
                        replaceDoc(await api('import', { id: p.id }))
                        notify('已导入独立编辑稿，旧稿已保留')
                      })
                    }
                    exportDoc={() =>
                      job('核对并同步文稿', async () => {
                        const r = await api('export', { id: p.id, hash: doc.hash })
                        notify(
                          r.changed
                            ? '已同步 ' + r.lines + ' 句。配音、字幕及成片需要重新制作。'
                            : '配音稿已与文稿一致',
                        )
                      })
                    }
                  />
                )}
              </div>
            </main>
            <div className="right" hidden={!right}>
              <Assistant
                key={p.id}
                film={film}
                p={p}
                view={view}
                kind={kind}
                body={draft}
                range={range}
                picture={picture}
                board={b}
                request={request}
                jump={(mark) => change('edit', undefined, mark.at - (b.data?.offset || 0), mark)}
                editPause={(at) => { if (!occupied) editPause({ at }) }}
                apply={apply}
                waiting={waiting}
                onWaiting={setWaiting}
                notify={notify}
                metrics={metrics}
              />
            </div>
          </div>
        ) : (
          <div className="empty">
            <FilmIcon />
            <h2>{busy || '开始一部新作品'}</h2>
            {!busy && (
              <button className="primary" onClick={() => setCreating(true)}>
                <Plus />
                新建作品
              </button>
            )}
          </div>
        )}
      </div>
      {creating && <Create close={() => setCreating(false)} busy={!!busy} create={create} />}
      {toast && (
        <div role="status" className="toast line">
          <span>{toast}</span>
          <button onClick={() => setToast('')}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
