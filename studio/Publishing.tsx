import { useEffect, useState } from 'react'
import { Check, FileVideo, FolderOpen, RefreshCw, Send, Save, ArrowRight, ArrowLeft, UserRound } from 'lucide-react'
import { api, message, type Film, type Project } from './types'

const names = { bilibili: 'B 站', tencent: '视频号' }
type Site = keyof typeof names
const sites: Site[] = ['bilibili', 'tencent']
const sizes: Record<string, string> = {cover:'横封面 16∶9', landscape:'横封面 4∶3', portrait:'竖封面 3∶4'}
const states: Record<string, string> = {
  ready:'离线检查通过', skipped:'已投过，跳过', submitted:'已提交，待平台审核',
  uncertain:'回执不明，请核对', sending:'提交中', blocked:'提交受阻', not_submitted:'已确认未提交',
}
type Copy = {
  title: string; description: string; tags: string[]; time: string; tid?: number
  short_title?: string; collection?: string | null; covers: Record<string,string>
}
type Form = Record<Site,Copy> & {ai:boolean}
type Status = { state:string; reason?:string; receipt?:string; schedule?:string; resolution?:string; uid?:string; nickname?:string }
type Post = Status & {platform:Site; id:string; collection?:string|null}
type CollectionList = {account:string; collections:string[]; updated:string}
type Info = {
  form:Form; revision:string; accounts:Partial<Record<Site,string>>; installed:boolean; enabled:boolean; posts:Post[]
  defaultCollection:string|null; collectionList:CollectionList|null
}
type Review = {
  review:string; enabled:boolean; jobs:Partial<Record<Site,Copy & {account:string; expected_uid?:string; schedule:string; sha256:string}>>
  checks:Record<Site,Status>
}
type Props = {
  p:Project; film:Film; busy:boolean; boardDirty:boolean
  notify:(s:string)=>void; markDirty:(v:boolean)=>void
  job:(s:string, work:()=>Promise<void>)=>void; refresh:()=>Promise<void>
}
const stamp = (iso?:string) => iso?.slice(0,16).replace('T',' ') || ''
function Result({value}:{value:Status}) {
  return <div className={'post-result '+value.state}>
    <strong>{states[value.state] || value.state}</strong>
    {value.reason && <span>{value.reason}</span>}
    {value.uid && <span>登录账号　{value.nickname} · UID {value.uid}</span>}
    {!value.uid && value.receipt==='biliup.uploaded' && <small>旧记录未保存投稿 UID</small>}
    {value.receipt && <span>回执　{value.receipt}</span>}
    {value.resolution && <span>{value.resolution}</span>}
    {['uncertain','sending'].includes(value.state) && <small>请先到创作中心核对，系统不会重复提交。</small>}
  </div>
}

export function Publish({p,film,busy,boardDirty,job,notify,refresh,markDirty}:Props) {
  const id = p.id
  const [info, setInfo] = useState<Info>()
  const [form, setForm] = useState<Form>()
  const [posts, setPosts] = useState<Post[]>([])
  const [tab, show] = useState<'edit'|'review'|'history'>('edit')
  const [site, edit] = useState<Site>('bilibili')
  const [scope, choose] = useState<Site|'both'>('both')
  const [date, setDate] = useState('')
  const [review, setReview] = useState<Review>()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [results, setResults] = useState<Partial<Record<Site,Status>>>({})
  const [account, setAccount] = useState<Partial<Record<Site,string>>>({})
  const [login, setLogin] = useState(false)
  const [manualCollection, setManualCollection] = useState(false)
  const [alias, setAlias] = useState('')
  const [reload, update] = useState(0)
  const changed = !!form && JSON.stringify(info?.form) !== JSON.stringify(form)
  const selected = sites.filter(n => scope==='both' || scope===n)
  useEffect(() => { markDirty(changed); return () => markDirty(false) }, [changed, markDirty])
  useEffect(() => {
    let stale = false
    setError('')
    api<Info>('posting-settings',{id}).then(data => {
      if (stale) return
      setForm(data.form); setInfo(data); setPosts(data.posts)
    }).catch(e=> { if(!stale) setError(message(e)) })
    return () => { stale = true }
  },[id, reload])
  useEffect(() => {
    if (!sending) return
    let active = true
    const timer = setInterval(() => {
      api<Post[]>('posting-history',{id}).then(rows=>{ if (active) setPosts(rows) }).catch(()=>{})
    },2500)
    return () => { active=false; clearInterval(timer) }
  }, [sending, id])
  function invalidate() {
    setReview(undefined); setError(''); setResults({})
  }
  function patch(fields:Partial<Copy>) {
    if (!form) return
    invalidate()
    setForm({...form, [site]:{...form[site], ...fields}})
  }
  function work(label:string, fn:()=>Promise<void>) {
    setError('')
    job(label, async () => {
      try {await fn()} catch(e) {setError(message(e))}
    })
  }
  async function history() {
    setPosts(await api<Post[]>('posting-history',{id}))
  }
  function save() {
    if (!form || !info) return
    work('正在保存发布稿',async()=>{
      const revision = await api<string>('posting-save',{id,revision:info.revision,form})
      setInfo({...info,form,revision}); invalidate()
      notify('两站稿件已保存到作品目录。本次平台选择和日期仅用于当前排期。')
    })
  }
  function preview() {
    invalidate()
    work('正在校验视频、封面和上传参数',async()=>{
      const result = await api<Review>('preview',{id,form,scope,date})
      setReview(result); show('review')
    })
  }
  function submit() {
    if (!review) return
    work('等待确认或平台回执，请保持窗口打开',async()=>{
      setSending(true)
      try {
        const report = await api('publish',{id,review:review.review})
        if (report.cancelled) return
        setResults(report.results); show('history'); setReview(undefined)
        notify(report.ok ? '已处理本次投稿，请核对各站回执' : '有平台未能确认提交，请查看逐站结果')
      } catch (e) {
        setReview(undefined); show('edit'); throw e
      } finally {
        setSending(false); await history()
      }
    })
  }
  function prepare(op:'render'|'posting-deliver') {
    work(op==='render'?'正在渲染成片':'正在生成交付清单', async()=>{
      if ((await api(op,{id})).cancelled) return
      invalidate(); await refresh()
      if (!changed) update(x=>x+1)
      notify('交付检查已通过，请核对当前视频和封面')
    })
  }
  const copy=form?.[site]
  const list = info?.collectionList
  const collectionNames = [...new Set([info?.defaultCollection, ...(list?.collections || [])]
    .filter((name): name is string => !!name))]
  const collection = form?.tencent.collection
  const manual = manualCollection || (!!collection && !collectionNames.includes(collection))
  const ready=selected.filter(n=>review?.checks[n]?.state==='ready')
  const canSend=!!review?.enabled && !!ready.length &&
    selected.every(n=>['ready','skipped'].includes(review.checks[n]?.state))
  const missing=selected.filter(n=>!info?.accounts[n])
  const blocked = boardDirty ? '分镜有未保存的修改，请先回到分镜保存或撤销。'
    : !p.video ? '请先渲染正式成片。'
    : !p.delivered ? '已有视频尚未验收，请先生成交付清单。'
    : !info?.installed ? '未找到本机 social-auto-upload 环境或数语上传程序，请检查安装。'
    : missing.length ? '请先在相应稿件下登录'+missing.map(n=>names[n]).join('和')+'。' : ''
  return <div className="publishing column">
    <div className="pub-head line">
      <h2>发布</h2>
      <div className="spacer"/>
      <button className={tab==='edit'?'on':''} disabled={busy} onClick={()=>show('edit')}>编辑稿件</button>
      {review && <button className={tab==='review'?'on':''} disabled={busy} onClick={()=>show('review')}>投稿预览</button>}
      <button className={tab==='history'?'on':''} disabled={busy} onClick={()=>{
        show('history'); work('读取投稿记录', history)
      }}>投稿记录 · {posts.length}</button>
    </div>
    {error && <div className="pub-error" role="alert">{error}
      {!form && <button onClick={()=>update(x=>x+1)}>重新载入</button>}</div>}
    <div className="scroll pub-scroll" key={tab}>
      {tab==='edit' && <>
        <div className="pub-media line">
          {p.cover && <img alt="正式封面" src={p.cover}/>}
          <div><strong>{film.title}</strong>
            <small>{p.delivered?'正式成片 · 按交付清单投稿':p.video?'已有视频 · 待验收':'尚无正式成片'}</small>
            <button onClick={()=>api('folder',{id,output:true}).catch(e=>notify(message(e)))}><FolderOpen/>输出目录</button>
            {p.video && <button disabled={busy || boardDirty} onClick={()=>prepare('posting-deliver')}>
              {p.delivered?'重新验收':'生成交付清单'}</button>}
            {p.composed && <button disabled={busy || boardDirty} onClick={()=>prepare('render')}><FileVideo/>渲染成片</button>}
          </div>
        </div>
        {form && info && copy ? <fieldset disabled={busy} className="pub-editor">
          <div className="pub-grid">
            <label>投稿平台
              <select aria-label="投稿平台" value={scope} onChange={e=>{
                const value=e.target.value as typeof scope
                invalidate(); choose(value); setLogin(false); if(value!=='both') edit(value)
              }}>
                <option value="both">B 站和视频号</option>
                {sites.map(n=><option key={n} value={n}>仅{names[n]}</option>)}
              </select>
            </label>
            <label>发布日期 · 北京时间
              <div className="line">
                <input type="date" aria-label="发布日期" value={date} onChange={e=>{invalidate();setDate(e.target.value)}}/>
                <button className={date?'border':'on'} onClick={()=>{invalidate();setDate('')}}>自动顺延</button>
              </div>
            </label>
          </div>
          <div className="line platforms">
            {selected.map(n=><button key={n} className={site===n?'on':'border'} aria-pressed={site===n}
              onClick={()=>{edit(n);setLogin(false)}}><span>{names[n]} {form[n].time}</span></button>)}
            <div className="spacer"/>
            <label className="line"><input type="checkbox" checked={form.ai} onChange={e=>{
              invalidate(); setForm({...form,ai:e.target.checked})
            }}/>含 AI 生成内容</label>
          </div>
          <div className="pub-account line wrap">
            <UserRound/><span>{info.accounts[site]||'未配置账号'}</span>
            <small>{account[site] || '尚未检查登录'}</small><div className="spacer"/>
            <button disabled={!info.accounts[site]} title="联网核验当前平台登录状态，不投稿" onClick={()=>
              work('正在联网检查'+names[site]+'登录',async()=>{
                const result=await api<Status>('posting-account',{id,platform:site})
                setAccount({...account,[site]:result.state==='ready'
                  ? result.uid ? [result.nickname,'UID '+result.uid].join(' · ') : '已登录'
                  : result.reason || '登录检查失败，请重新登录'})
              })}>检查登录</button>
            <button onClick={()=>{setAlias(info.accounts[site]||'');setLogin(!login)}}>登录 / 切换</button>
          </div>
          {login && <div className="pub-login">
            <small>本机账号别名用于区分登录和防止重复投稿。请勿填写密码，切换账号会影响其他作品。</small>
            <div className="line">
              <input aria-label="本机账号别名" value={alias} placeholder="本机账号别名" onChange={e=>setAlias(e.target.value)}/>
              <button className="border" disabled={!alias.trim()} onClick={()=>work('请在登录窗口扫码', async()=>{
                invalidate()
                const name=await api<string>('posting-login',{id,platform:site,alias:alias.trim()})
                  setInfo({...info,accounts:{...info.accounts,[site]:name},
                    collectionList:site==='tencent'?null:info.collectionList})
                setAccount({...account,[site]:'已登录'});setLogin(false)
              })}>打开扫码登录</button>
            </div>
          </div>}
          {site==='tencent' && <div className="pub-collection">
            <label htmlFor="pub-collection">视频号合集
              <small>{list ? list.collections.length+' 个合集 · '+stamp(list.updated)+' 更新' : '可联网读取已有合集'}</small>
            </label>
            <div className="line">
              <select id="pub-collection" aria-label="视频号合集"
                value={manual?'manual':collection?'name:'+collection:''}
                onChange={e=>{
                  const value=e.target.value
                  setManualCollection(value==='manual')
                  patch({collection:value==='manual'?'':value?value.slice(5):null})
                }}>
                {collectionNames.map(name=><option key={name} value={'name:'+name}>
                  {name}{name===info.defaultCollection?'（默认）':''}
                </option>)}
                <option value="">不加入合集</option>
                <option value="manual">手动填写已有合集名称</option>
              </select>
              <button className="border" disabled={!info.accounts.tencent || !info.installed}
                title="联网读取当前视频号的合集，不上传视频"
                onClick={()=>work('正在读取视频号合集',async()=>{
                  const next=await api<CollectionList>('posting-collections',{id})
                  if(next.account!==info.accounts.tencent) throw new Error('账号已切换，请重新打开发布页')
                  setInfo({...info,collectionList:next})
                  notify('已刷新 '+next.collections.length+' 个合集，保留当前选择')
                })}><RefreshCw/>刷新合集</button>
            </div>
            {manual && <input aria-label="已有合集名称" placeholder="填写视频号中已有的完整名称" value={collection||''}
              onChange={e=>{setManualCollection(true);patch({collection:e.target.value})}}
              onBlur={e=>patch({collection:e.target.value.trim()})}/>}
            {collection && list && !list.collections.includes(collection) &&
              <small role="status">当前列表中没有「{collection}」，请刷新或改选。正式投稿时找不到合集将停止提交。</small>}
          </div>}
          <label>标题 <small>{copy.title.length} / 80</small>
            <input value={copy.title} maxLength={80} aria-label="投稿标题" onChange={e=>patch({title:e.target.value})}/>
          </label>
          <label>简介
            <textarea rows={4} aria-label="投稿简介" value={copy.description} onChange={e=>patch({description:e.target.value})}/>
          </label>
          <label>标签 <small>用逗号分隔，最多 10 个</small>
            <input aria-label="投稿标签" value={copy.tags.join('，')} onChange={e=>patch({tags:e.target.value.split(/[,，]/)})}
              onBlur={e=>patch({tags:e.target.value.split(/[,，]/).map(s=>s.trim()).filter(Boolean)})}/>
          </label>
          <div className="pub-grid">
            <label>投稿时间
              <input type="time" value={copy.time} onChange={e=>patch({time:e.target.value})}/>
            </label>
            {site==='bilibili'?<label>分区 ID
              <input type="number" min={1} value={copy.tid||''} onChange={e=>patch({tid:Number(e.target.value)})}/>
            </label>:<label>短标题 · 7 到 15 字
              <input value={copy.short_title||''} maxLength={15} onChange={e=>patch({short_title:e.target.value})}/>
            </label>}
          </div>
          {(site==='bilibili'?['cover']:['landscape','portrait']).map(k=>
            <div key={k} className="line pub-cover">
              <span>{sizes[k]}</span><small>{copy.covers[k]?'自选图片':'自动适配'}</small><div className="spacer"/>
              {copy.covers[k] && <button onClick={()=>{const covers={...copy.covers};delete covers[k];patch({covers})}}>恢复自动</button>}
              <button className="border" onClick={()=>work('正在导入封面',async()=>{
                const file=await api<string|null>('posting-cover',{id,platform:site,kind:k})
                if(file) patch({covers:{...copy.covers,[k]:file}})
              })}>选择封面</button>
            </div>)}
        </fieldset>: !error && <small>正在加载发布稿…</small>}
      </>}
      {tab==='review' && review && <>
        <div className="pub-note">核对下方实际稿件和北京时间。离线检查不验证登录，不会上传。</div>
        {selected.map(n=>{
          const item=review.jobs[n]!
          return <section key={n} className="pub-card">
            <div className="line wrap"><h3>{names[n]}</h3><span>{item.account}</span>
              {item.expected_uid && <span>目标 UID {item.expected_uid}</span>}<div className="spacer"/>
              <strong>{stamp(review.checks[n].schedule||item.schedule)}</strong></div>
            <Result value={review.checks[n]}/>
            <div className="pub-images">{Object.entries(item.covers).map(([kind,url])=>
              <figure key={kind}><img src={url} alt={sizes[kind]}/><figcaption>{sizes[kind]}</figcaption></figure>)}</div>
            <h3>{item.title}</h3><p>{item.description}</p>
            <div className="pub-tags">{item.tags.map(t=><span key={t}>#{t}</span>)}</div>
            <small>{n==='bilibili'?'分区 '+item.tid:'短标题　'+item.short_title}
              {'　'}{form?.ai?(n==='bilibili'?'简介披露 AI 生成':'含 AI 生成内容'):'无 AI 标注'}</small>
            {n==='tencent' && <small>{review.checks[n].state==='skipped'
              ? '本次不更改已投稿件的合集'
              : item.collection?'拟加入合集「'+item.collection+'」':'不加入合集'}</small>}
            <small>成片校验值　{item.sha256.slice(0,12)}</small>
          </section>
        })}
        {sending && posts.slice(0,2).map(r=><div key={r.id}>{names[r.platform]}<Result value={r}/></div>)}
      </>}
      {tab==='history' && <>
        {!!Object.keys(results).length && <section className="pub-card"><h3>本次投稿结果</h3>
          {sites.map(n=>results[n] && <div className="line wrap" key={n}><strong>{names[n]}</strong>
            <span>{stamp(results[n]?.schedule)}</span><Result value={results[n]!}/></div>)}</section>}
        <div className="line"><h3>本地投稿记录</h3><div className="spacer"/>
          <button disabled={busy} onClick={()=>work('刷新投稿记录',history)}><RefreshCw/>刷新</button>
        </div>
        {!posts.length && <p>暂无记录。离线预览不会创建投稿。</p>}
        {posts.map(r=><section key={r.id} className="pub-log">
          <div className="line"><strong>{names[r.platform]}</strong><span>{stamp(r.schedule)}</span></div>
          {r.platform==='tencent' && r.collection!==undefined &&
            <small>投稿设置　{r.collection?'合集「'+r.collection+'」':'不加入合集'}</small>}
          <Result value={r}/><small>记录编号　{r.id}</small>
        </section>)}
      </>}
    </div>
    <div className="pub-footer">
      {tab==='edit'?<>
        {form && <small>{blocked || (changed?'稿件尚未保存。预览使用当前填写的内容。':'只预约已交付的正式成片。确认前不会上传。')}</small>}
        <div className="line"><button className="border" disabled={busy || !form} onClick={save}><Save/>保存稿件</button>
          <div className="spacer"/>
          <button className="primary pub-preview" disabled={busy || !form || !!blocked} onClick={preview}>离线预览<ArrowRight/></button>
        </div>
      </>:<div className="line wrap">
        <button className="border" disabled={busy} onClick={()=>show('edit')}><ArrowLeft/>返回编辑</button><div className="spacer"/>
        {tab==='review' && <>
          {!canSend && <small>{!review?.enabled?'分发已停用':'请核对各站状态，可返回编辑选择单站。'}</small>}
          <button className="primary pub-submit" disabled={busy || !canSend} onClick={submit}>
            <Send/>{ready.length===1?'向'+names[ready[0]]+'投稿':'提交定时投稿'}
          </button>
        </>}
      </div>}
    </div>
  </div>
}
