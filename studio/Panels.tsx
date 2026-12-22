import { useEffect, useState } from 'react'
import {
  Music2,
  Headphones,
  Search,
  Send,
  MonitorPlay,
  FolderOpen,
  Check,
  FileVideo,
  Image,
  RefreshCw,
  X,
} from 'lucide-react'
import { api, message, type Film, type Project, type AudioItem } from './types'
type Visual = { title: string; url: string; category: string }
export function Assets({
  onPick,
  ready,
  id,
}: {
  onPick: (a: AudioItem) => void
  ready: boolean
  id: string
}) {
  const [visuals, setVisuals] = useState<Visual[]>([]),
    [preview, setPreview] = useState<Visual>()
  const [assets, setAssets] = useState<AudioItem[]>([]),
    [q, setQ] = useState(''),
    [category, filter] = useState('全部')
  const [active, setActive] = useState<AudioItem>(),
    [error, setError] = useState('正在读取本地音频…')
  useEffect(() => {
    api<AudioItem[]>('assets')
      .then((r) => {
        setAssets(r)
        setError('')
      })
      .catch((e) => setError(message(e)))
  }, [])
  useEffect(() => {
    api<Visual[]>('visuals', { id })
      .then(setVisuals)
      .catch((e) => setError(message(e)))
  }, [id])
  const visual = category === '画面'
  const images = visuals.filter((a) => a.title.toLowerCase().includes(q.trim().toLowerCase()))
  const filtered = assets.filter(
    (a) =>
      (category === '全部' || category === a.category) &&
      [a.title, a.style, a.author, a.use].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <div className="assets column">
      <div className="line">
        <h2>{visual ? '本片画面' : '音频素材'}</h2>
        <small>{visual ? visuals.length : assets.length} 项</small>
        <div className="spacer" />
        <label className="search">
          <Search />
          <input placeholder="搜索名称、风格、用途" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <div className="line">
        {['全部', '音乐', '音效', '画面'].map((v) => (
          <button
            key={v}
            className={category === v ? 'on' : ''}
            onClick={() => {
              filter(v)
              setActive(undefined)
            }}
          >
            {v === '全部' ? '全部音频' : v}
          </button>
        ))}
      </div>
      {visual ? (
        <div className="scroll">
          <div className="visuals">
            {images.map((a) => (
              <button key={a.url} onClick={() => setPreview(a)} title={a.title}>
                {a.category === '图片' ? <img src={a.url} loading="lazy" /> : <FileVideo />}
                <small>{a.title}</small>
              </button>
            ))}
          </div>
          {!images.length && <p>{error || '本片 assets 目录没有匹配的图片和视频'}</p>}
        </div>
      ) : (
        <div className="scroll">
          {filtered.map((a) => (
            <button
              key={a.id}
              className={'asset ' + (active?.id === a.id ? 'on' : '')}
              onClick={() => setActive(a)}
            >
              <div className="icon">{a.category === '音乐' ? <Music2 /> : <Headphones />}</div>
              <div>
                <strong>{a.title}</strong>
                <small>
                  {a.style} · {a.use}
                </small>
              </div>
              <div className="spacer" />
              <small>{a.author}</small>
            </button>
          ))}
          {!filtered.length && <p>{error || '没有匹配的本地音频'}</p>}
        </div>
      )}
      {preview && (
        <div className="overlay" onClick={() => setPreview(undefined)}>
          <div className="preview" onClick={(e) => e.stopPropagation()}>
            <div className="line">
              {preview.title}
              <div className="spacer" />
              <button onClick={() => setPreview(undefined)}>
                <X />
              </button>
            </div>
            {preview.category === '图片' ? <img src={preview.url} /> : <video controls src={preview.url} />}
          </div>
        </div>
      )}
      {active && (
        <div className="audio-panel">
          <div className="line">
            <strong>{active.title}</strong>
            <div className="spacer" />
            <button title="关闭试听" onClick={() => setActive(undefined)}>
              <X />
            </button>
          </div>
          <small>许可 · {active.license || '未登记'}　正式使用前请核对适用范围</small>
          <div className="line">
            <audio controls autoPlay src={active.url} />
            {active.category === '音乐' && ready && (
              <button className="primary" onClick={() => onPick(active)}>
                与成片试听
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
const names: Record<string, string> = { bilibili: 'B 站', tencent: '视频号', xiaohongshu: '小红书' }
const states: Record<string, string> = {
  submitted: '已提交',
  uncertain: '待核对',
  sending: '提交中',
  failed: '提交失败',
  not_submitted: '未提交',
}
export function Publish({
  p,
  film,
  job,
  notify,
  refresh,
  busy,
}: {
  p: Project
  film: Film
  job: (label: string, fn: () => Promise<void>) => void
  notify: (s: string) => void
  refresh: () => Promise<void>
  busy: boolean
}) {
  const [checked, setChecked] = useState(false)
  function submit(live: boolean) {
    job(live ? '正在向三站提交' : '正在生成分发预览', async () => {
      if (live) {
        try {
          const result = await api('publish', { id: p.id })
          if (!result.cancelled) notify('投稿流程结束，请核对各站回执')
        } finally {
          setChecked(false)
          await refresh()
        }
      } else {
        await api('preview', { id: p.id })
        setChecked(true)
      }
    })
  }
  return (
    <div className="publish scroll">
      <div className="line">
        <h2>成片分发</h2>
        <div className="spacer" />
        <button
          className="border"
          disabled={busy || !p.composed}
          onClick={() =>
            job('正在渲染成片', async () => {
              const result = await api('render', { id: p.id })
              if (!result.cancelled) {
                setChecked(false)
                await refresh()
                notify('已完成渲染和交付检查，请核对成片及封面')
              }
            })
          }
        >
          <FileVideo />
          渲染成片
        </button>
      </div>
      {!p.composed && <p>完成动画、声音与 index.html 合成工程后，可在这里渲染成片。</p>}
      <div className="line release">
        {p.cover ? <img src={p.cover} /> : <Image />}
        <div>
          <h3>{film.title}</h3>
          <p className="line">
            <FileVideo />
            {p.video ? '已有成片' : '待渲染'}　{p.delivered ? '已有交付清单' : '暂无交付清单'}
          </p>
          <button onClick={() => api('folder', { id: p.id, output: true }).catch((e) => notify(message(e)))}>
            <FolderOpen />
            输出目录
          </button>
        </div>
      </div>
      <h3>三站定时投稿</h3>
      <p>北京时间 · 默认错峰排期，最终时间以投稿回执为准。</p>
      <div className="line platforms">
        {['B 站  19:30', '视频号  20:00', '小红书  21:30'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="line">
        <button disabled={!p.delivered || busy} className="border" onClick={() => submit(false)}>
          <MonitorPlay />
          离线预览
        </button>
        <button disabled={!checked || busy} className="primary" onClick={() => submit(true)}>
          <Send />
          提交定时投稿
        </button>
      </div>
      <p>
        预览会检查已交付的视频与封面，并在浏览器中打开各站文案。投稿使用当前交付清单，不包含未渲染的改稿和试听。
      </p>
      <div className="line">
        <h3>投稿记录</h3>
        <button title="刷新投稿记录" disabled={busy} onClick={() => job('正在刷新', refresh)}>
          <RefreshCw />
        </button>
      </div>
      {!p.posts.length && <p>暂无本地投稿记录</p>}
      {p.posts.map((r, i) => (
        <div className="post line" key={i}>
          <span>{names[r.platform] || r.platform}</span>
          <small>{r.schedule || r.started}</small>
          <div className="spacer" />
          {states[r.state] || r.state}
        </div>
      ))}
    </div>
  )
}
export function Metrics({
  value,
  change,
}: {
  value: Project['metrics']
  change: (v: Project['metrics']) => void
}) {
  const [tab, setTab] = useState('bilibili')
  const row = value[tab] || { plays: '', likes: '', favorites: '', completion: '' }
  return (
    <div className="metrics">
      <div className="line">
        <h3>平台表现</h3>
        <small>手动记录</small>
        <div className="spacer" />
        {Object.entries(names).map(([k, n]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {n}
          </button>
        ))}
      </div>
      <div className="line">
        {(['plays', 'likes', 'favorites', 'completion'] as const).map((k, i) => (
          <label key={k}>
            {['播放量', '点赞数', '收藏数', '完播率 %'][i]}
            <input
              type="number"
              min={0}
              max={i === 3 ? 100 : undefined}
              step={i === 3 ? 0.1 : 1}
              placeholder="—"
              value={row[k]}
              onChange={(e) => change({ ...value, [tab]: { ...row, [k]: e.target.value } })}
            />
          </label>
        ))}
      </div>
      {+row.plays > 0 && (
        <small>
          点赞率 {row.likes ? ((100 * +row.likes) / +row.plays).toFixed(2) + '%' : '—'}　收藏率{' '}
          {row.favorites ? ((100 * +row.favorites) / +row.plays).toFixed(2) + '%' : '—'}
        </small>
      )}
    </div>
  )
}
export function Create({
  close,
  create,
  busy,
}: {
  close: () => void
  create: (id: string, title: string, mode: string) => void
  busy: boolean
}) {
  const [mode, setMode] = useState('explainer'),
    [title, setTitle] = useState(''),
    [id, setId] = useState('')
  const [fallback] = useState(() => 'film-' + Date.now().toString(36))
  return (
    <div className="overlay">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) create(id || fallback, title.trim(), mode)
        }}
      >
        <div className="line">
          <h2>新建作品</h2>
          <div className="spacer" />
          <button type="button" disabled={busy} onClick={close}>
            <X />
          </button>
        </div>
        <label>
          作品标题
          <input
            autoFocus
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="想让观众带走什么问题？"
          />
        </label>
        <label>
          本地目录名
          <input
            pattern="[a-z0-9][a-z0-9_\-]*"
            maxLength={80}
            value={id}
            placeholder={fallback}
            onChange={(e) => setId(e.target.value)}
          />
        </label>
        <small>可留空自动生成。支持小写字母、数字、短横线和下划线。</small>
        <div className="line modes">
          {[
            ['explainer', '知识讲解', '旁白、字幕与动画'],
            ['story-animation', '剧情动画', '零人声，由动作推进'],
          ].map(([k, t, s]) => (
            <button type="button" key={k} className={mode === k ? 'on' : 'border'} onClick={() => setMode(k)}>
              <strong>
                {t}
                {mode === k && <Check />}
              </strong>
              <small>{s}</small>
            </button>
          ))}
        </div>
        <button className="primary" disabled={busy || !title.trim()}>
          创建并开始选题
        </button>
      </form>
    </div>
  )
}
