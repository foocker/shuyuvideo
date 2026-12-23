import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  CirclePlay,
  Film,
  ListChecks,
  ScanText,
  Search,
  SlidersHorizontal,
  WandSparkles,
  X,
} from 'lucide-react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { fmt, phase, type Card, type Step } from './boardModel'
import { projectRows } from './cutList'
import { Rehearsal } from './Rehearsal'
import type { BoardController } from './useBoard'
import type { Project } from './types'

type Props = {
  board: BoardController
  p: Project
  preview: (s: Card) => string | undefined
  jump: (time: number) => void
  discuss: (s: string) => void
  edit: () => void
  notify: (s: string) => void
}

function Formula({ text }: { text: string }) {
  const content = useMemo(
    () =>
      katex.renderToString(text, {
        throwOnError: false,
        trust: false,
        maxExpand: 300,
        maxSize: 8,
        strict: 'ignore',
      }),
    [text],
  )
  return <div className="math-line" dangerouslySetInnerHTML={{ __html: content }} />
}

export function SourceNote({ step, board }: { step: Step; board: BoardController }) {
  const outline = board.data!.outline
  return (
    <div className="source-note">
      {step.formula && <Formula text={step.formula} />}
      <p>{step.claim}</p>
      {step.check && (
        <p>
          <b>看画面时核对</b>
          {step.check}
        </p>
      )}
      {step.excerpt && (
        <details
          onToggle={(event) => {
            const panel = event.currentTarget
            if (!panel.open) return
            panel.querySelector('.source-hit')?.scrollIntoView({ block: 'center', inline: 'nearest' })
          }}
        >
          <summary>
            查看 TeX 原文 · {step.ref} · 第 {step.start}–{step.end} 行
          </summary>
          <small>
            {outline.book} → {outline.chapter}
          </small>
          <pre tabIndex={0} aria-label="TeX 原文与行号">
            {step.excerpt.split('\n').map((line, i) => {
              const number = (step.excerptStart ?? step.start ?? 1) + i
              return (
                <span className={number === step.anchorLine ? 'source-line source-hit' : 'source-line'} key={number}>
                  <span className="source-no" aria-hidden="true">{number}</span>
                  <span>{line || '\u00a0'}</span>
                </span>
              )
            })}
          </pre>
        </details>
      )}
    </div>
  )
}

export function Overview({ board: b, p, preview, jump, discuss, edit, notify }: Props) {
  const plan = b.plan!,
    data = b.data!,
    outline = data.outline
  const { rows, blocks, unlinked, duration } = useMemo(() => projectRows(plan, data), [plan, data])
  const [query, setQuery] = useState('')
  const [focus, setFocus] = useState<'all' | 'alerts' | 'checked'>('all')
  const [open, setOpen] = useState('')
  const [reference, setReference] = useState<number | null>(null)
  const [seek, setSeek] = useState<{ at: number; play: boolean }>()
  const list = useRef<HTMLDivElement>(null)
  const selected = rows.filter((r) => b.scope.includes(r.shot.id))
  const checked = selected.map((r) => r.shot)
  const selectedCues = [...new Set(selected.flatMap((r) => r.voice.map((v) => v.id)))]
  const missing = (selected.length ? selectedCues : data.voice.map((v) => v.id)).filter(
    (id) => !data.speech[id],
  )
  const ready = selected.filter(({ shot }) => ['待试制', '需重做'].includes(phase(data, shot)))
  const flags = rows.filter((r) => r.flags.length > 0 || b.failed[r.shot.id])
  const total = p.clock?.duration || duration
  const target = outline.target
  const outOfRange = target && (duration < target[0] || duration > target[1])
  const current = b.active?.id
  const search = query.trim().toLowerCase()
  const visible = blocks
    .map((block, i) => ({
      ...block,
      i,
      items: block.items.filter((r) => {
        if (focus === 'alerts' && !flags.includes(r)) return false
        if (focus === 'checked' && !b.scope.includes(r.shot.id)) return false
        return (
          !search ||
          [
            r.shot.title,
            r.shot.quote,
            r.shot.goal,
            r.shot.visual,
            r.shot.sound,
            ...r.shot.cues,
            ...r.related.map((g) => [g.title, g.ref, g.claim, g.check].join(' ')),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search)
        )
      }),
    }))
    .filter((block) => block.items.length)
  const available = visible.flatMap((g) => g.items.map((r) => r.shot.id))
  const toggle = (ids: string[]) => {
    const set = new Set(b.scope)
    const remove = ids.every((id) => set.has(id))
    for (const id of ids) remove ? set.delete(id) : set.add(id)
    b.setScope([...set])
    if (!set.size && focus === 'checked') setFocus('all')
  }
  const follow = (key: string) => {
    const row = rows.find((r) => r.shot.cues.includes(key))
    if (!row) return
    b.choose(row.shot.id)
    list.current?.querySelector('[data-row="' + row.index + '"]')?.scrollIntoView({ block: 'nearest' })
  }
  useEffect(() => {
    list.current?.querySelector('.overview-item.chosen')?.scrollIntoView({ block: 'nearest' })
  }, [])
  return (
    <div className="overview column">
      <div className="overview-top">
        <div className="line project-heading">
          <strong title={outline.title || data.origin}>{outline.title || data.origin}</strong>
          {target && (
            <span className={'deadline ' + (outOfRange ? 'outside' : '')}>
              {outOfRange ? '检查时长' : '时长达标'} · {fmt(duration)} / {target[0] / 60}–{target[1] / 60} 分
            </span>
          )}
          <div className="spacer" />
          {data.voice.length > 0 &&
            (missing.length ? (
              <button
                className="border"
                disabled={!!b.busy}
                title="本机离线识别，不上传音频"
                onClick={() => b.transcribe(missing)}
              >
                <ScanText />
                转写 {missing.length} 句
              </button>
            ) : (
              <small className="checked-label">
                <Check />
                {selected.length ? '所选已转写 ' + selectedCues.length : '已转写 ' + data.voice.length} 句
              </small>
            ))}
        </div>
        {outline.warning && <p className="failure">{outline.warning}</p>}
        {!!unlinked.length && <p className="outline-warning">未关联到分镜的段落　{unlinked.join('、')}</p>}
        {!!data.voice.length && !!p.clock && (
          <Rehearsal
            key={data.seed.basis}
            state={data}
            project={p.id}
            duration={total}
            selected={checked}
            follow={follow}
            notify={notify}
            seek={seek}
          />
        )}
      </div>
      <div className="overview-filter line">
        <label className="lookup line">
          <Search />
          <input
            type="search"
            aria-label="检索分镜"
            value={query}
            placeholder="搜索镜头、口播或公式编号"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="总览筛选"
          value={focus}
          onChange={(e) => setFocus(e.target.value as typeof focus)}
        >
          <option value="all">全部 {rows.length} 镜</option>
          <option value="alerts">待核对 {flags.length} 镜</option>
          <option value="checked">已选 {selected.length} 镜</option>
        </select>
        <div className="spacer" />
        <button
          disabled={!available.length}
          className="border"
          onClick={() => toggle(available)}
          title="切换可见镜头的选择"
        >
          <ListChecks />
          {available.length && available.every((id) => b.scope.includes(id)) ? '取消全选' : '全选可见'}
        </button>
      </div>
      <div className="scroll overview-list" ref={list}>
        {!visible.length && (
          <div className="board-zero">
            <Search />
            <strong>没有匹配的镜头</strong>
            <button
              className="border"
              onClick={() => {
                setQuery('')
                setFocus('all')
              }}
            >
              查看全部
            </button>
          </div>
        )}
        {visible.map(({ step, items, i, start, end }) => {
          const active = items.every((r) => b.scope.includes(r.shot.id))
          return (
            <section className="overview-block" key={i}>
              <div className="line step-head">
                <input
                  type="checkbox"
                  aria-label={'选中第 ' + (i + 1) + ' 组'}
                  checked={active}
                  onChange={() => toggle(items.map((r) => r.shot.id))}
                />
                <strong title={step?.title}>
                  {step?.title || '分镜 ' + (items[0].index + 1) + '–' + (items.at(-1)!.index + 1)}
                </strong>
                <small>
                  {fmt(start)} – {fmt(end)}
                </small>
                <div className="spacer" />
                {step && (
                  <button
                    className={reference === i ? 'on' : ''}
                    aria-expanded={reference === i}
                    onClick={() => setReference(reference === i ? null : i)}
                    title="展开本段依据"
                  >
                    <BookOpen />
                    {step.ref || '导演意图'}
                  </button>
                )}
              </div>
              {step && reference === i && <SourceNote step={step} board={b} />}
              {items.map(({ shot, index, voice, flags, notes }) => {
                const thumb = preview(shot)
                const first = voice.at(0)
                const chosen = current === shot.id
                const stage = phase(data, shot)
                const state = b.queue.includes(shot.id)
                  ? b.queue[0] === shot.id
                    ? '试制中'
                    : '队列中'
                  : b.failed[shot.id]
                    ? '试制失败'
                    : stage
                return (
                  <div
                    key={shot.id}
                    data-row={index}
                    className={
                      'overview-item ' +
                      (chosen ? 'chosen' : '') +
                      (b.scope.includes(shot.id) ? ' checked' : '')
                    }
                  >
                    <div className="row-line">
                      <input
                        type="checkbox"
                        aria-label={'选择镜头 ' + (index + 1)}
                        checked={b.scope.includes(shot.id)}
                        onChange={() => toggle([shot.id])}
                      />
                      <button
                        className="row-content"
                        onClick={() => {
                          b.choose(shot.id)
                          setOpen(open === shot.id ? '' : shot.id)
                        }}
                        aria-expanded={open === shot.id}
                      >
                        <span className="row-no">{String(index + 1).padStart(2, '0')}</span>
                        {thumb && <img alt="" src={thumb} />}
                        <span className="row-copy">
                          <span className="line">
                            <strong>{shot.title}</strong>
                            <small>{shot.duration.toFixed(1)} 秒</small>
                            {!!flags.length && <em title={flags.join('、')}>{flags[0]}</em>}
                          </span>
                          <span>{shot.quote || shot.visual || shot.goal || '暂未设计'}</span>
                        </span>
                      </button>
                      <span className={'take-state stage-' + state}>{state}</span>
                      {first && (
                        <button
                          className="audition-cue"
                          title={'从「' + shot.title + '」连听'}
                          onClick={() => {
                            b.choose(shot.id)
                            setSeek({ at: first.start, play: true })
                          }}
                        >
                          <CirclePlay />
                        </button>
                      )}
                      <button
                        className="open-shot"
                        title={'编辑「' + shot.title + '」'}
                        onClick={() => b.choose(shot.id, 'design')}
                      >
                        逐镜
                        <ChevronRight />
                      </button>
                    </div>
                    {open === shot.id && (
                      <div className="row-detail">
                        {p.video && data.stamp && shot.at !== null && shot.at + data.offset < data.seconds && (
                          <button
                            className="border watch-release"
                            title="按含片头的成片时间定位，在剪辑页核对画面"
                            disabled={plan.basis !== data.seed.basis}
                            onClick={() => {
                              b.choose(shot.id)
                              jump(shot.at!)
                            }}
                          >
                            <Film />定位成片 {fmt(shot.at + data.offset)}
                          </button>
                        )}
                        {!!shot.goal && (
                          <p>
                            <b>目标</b>
                            {shot.goal}
                          </p>
                        )}
                        {!!shot.visual && (
                          <p>
                            <b>画面</b>
                            {shot.visual}
                          </p>
                        )}
                        {!!shot.sound && (
                          <p>
                            <b>声音</b>
                            {shot.sound}
                          </p>
                        )}
                        {voice.map((v) => {
                          const pace = data.pacing.find((r) => r.id === v.id)
                          const result = data.speech[v.id]
                          return (
                            <div key={v.id} className="utterance">
                              <div className="line wrap">
                                <AudioLines />
                                <strong>{fmt(v.start)}</strong>
                                {pace && (
                                  <small>
                                    {pace.rate.toFixed(1)} 字/秒{' '}
                                    {pace.gap !== null && '· 与上句间隔 ' + pace.gap.toFixed(2) + ' 秒'}
                                  </small>
                                )}
                                <div className="spacer" />
                                {!result && (
                                  <button
                                    className="border"
                                    disabled={!!b.busy}
                                    onClick={() => b.transcribe([v.id])}
                                  >
                                    本地转写
                                  </button>
                                )}
                              </div>
                              <p>
                                <b>原稿</b>
                                {v.text}
                              </p>
                              {result && (
                                <>
                                  <p>
                                    <b>转写</b>
                                    {result.transcript || '未识别出文字'}
                                  </p>
                                  <small>
                                    {result.differences.length
                                      ? '以下为文字差异，点选可回听原句。'
                                      : '转写与原稿文字一致，读音须回听确认。'}
                                  </small>
                                  <div className="line wrap differences">
                                    {result.differences.map((d, k) => (
                                      <button
                                        key={k}
                                        title="按稿件位置回听前后文"
                                        onClick={() => {
                                          let chars = 0
                                          const word = v.words.find((w) => {
                                            chars += w.text.replace(/[^\p{L}\p{N}]/gu, '').length
                                            return chars > d.offset
                                          })
                                          setSeek({
                                            at: Math.max(v.start, (word?.start ?? v.start) - 0.45),
                                            play: true,
                                          })
                                        }}
                                      >
                                        {d.script || '∅'} → {d.heard || '∅'}
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          )
                        })}
                        {notes.map((note) => (
                          <p key={note.id}>
                            <b>批注</b>
                            {note.text}
                          </p>
                        ))}
                        {b.failed[shot.id] && <p className="failure">{b.failed[shot.id]}</p>}
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
      <div className="line overview-actions">
        {checked.length ? (
          <>
            <strong>{checked.length} 镜</strong>
            <small>{fmt(checked.reduce((n, s) => n + s.duration, 0))}</small>
            <button
              title="清空选择"
              onClick={() => {
                b.setScope([])
                setFocus('all')
              }}
            >
              <X />
            </button>
            <div className="spacer" />
            <button className="border" disabled={!!b.busy} onClick={edit}>
              <SlidersHorizontal />
              批量修改
            </button>
            <button
              className="border"
              disabled={!!b.busy || checked.length > 24}
              title={checked.length > 24 ? '每次至多讨论 24 镜' : '只准备问题，不自动发送'}
              onClick={() =>
                discuss('请检查选中镜头的前后衔接，指出观众可能跟不上的一步，并给出具体的画面修改建议。')
              }
            >
              <WandSparkles />
              问助手
            </button>
            <button
              className="primary"
              disabled={!ready.length || !!b.busy || plan.basis !== data.seed.basis}
              onClick={() => b.build(ready.map((row) => row.shot.id))}
            >
              试制 {ready.length} 镜
            </button>
          </>
        ) : (
          <small>
            {blocks.length} 组 · {rows.length} 镜　勾选镜头可批量修改、转写或试制。点标题查看设计与口播。
          </small>
        )}
      </div>
    </div>
  )
}
