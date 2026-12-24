import { useEffect, useState } from 'react'
import {
  Music2,
  Headphones,
  Search,
  Check,
  FileVideo,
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
const names = { bilibili: 'B 站', tencent: '视频号' }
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
  create: (id: string, title: string, mode: string, style: string) => void
  busy: boolean
}) {
  const [mode, setMode] = useState('explainer'),
    [style, setStyle] = useState('warm'),
    [title, setTitle] = useState(''),
    [id, setId] = useState('')
  const [fallback] = useState(() => 'film-' + Date.now().toString(36))
  return (
    <div className="overlay">
      <form
        className="modal"
        onSubmit={(e) => {
          e.preventDefault()
          if (title.trim()) create(id || fallback, title.trim(), mode, style)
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
        <div className="line art-options" role="group" aria-label="画面风格">
          {['warm', 'line-art'].map((k) => (
            <button type="button" key={k} aria-pressed={style === k} onClick={() => setStyle(k)}
              className={style === k ? 'on' : 'border'}>
              <svg viewBox="0 0 64 40" aria-hidden="true">
                <rect width="64" height="40" rx="5" fill={k === 'warm' ? '#f4f2ec' : '#060606'} />
                <g stroke={k === 'warm' ? '#385953' : 'white'} fill={k === 'warm' ? '#9ac9b7' : 'none'}>
                  <circle cx="32" cy="20" r="15" />
                  <ellipse cx="32" cy="20" rx="7" ry="15" />
                  <ellipse cx="32" cy="20" rx="15" ry="6" fill="none" />
                </g>
                <circle cx="45" cy="17" r="2.8" fill={k === 'warm' ? '#b64d35' : '#ff961d'} />
              </svg>
              {k === 'warm' ? '数语暖白' : '黑白线条风'}
              {style === k && <Check />}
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
