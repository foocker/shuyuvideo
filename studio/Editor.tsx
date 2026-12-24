import { useEffect, useRef, useState } from 'react'
import { Check, Save, History, FileOutput, ChevronDown, Play, Code, PanelsTopLeft } from 'lucide-react'
import { api, labels, type Project, type Doc, type Kind, type View } from './types'
import { Lessons } from './Lessons'

export function Editor({
  p,
  kind,
  view,
  doc,
  text,
  dirty,
  onText,
  choose,
  save,
  importDoc,
  exportDoc,
  onSelect,
  notify,
  jump,
  locate,
  showBoard,
}: {
  p: Project
  kind: Kind
  view: View
  doc: Doc
  text: string
  dirty: boolean
  onText: (s: string) => void
  choose: (k: Kind) => void
  save: () => void
  importDoc: () => void
  exportDoc: () => void
  onSelect: (v: [number, number]) => void
  notify: (s: string) => void
  jump: (t: number) => void
  locate: string
  showBoard?: () => void
}) {
  const [source, setSource] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const marked = kind === 'script' && text.startsWith('<!-- shuyu-script/v1 -->')
  const lines = marked
    ? [...text.matchAll(/^<!-- shuyu-line (.+?) -->\n([\s\S]*?)\n<!-- \/shuyu-line -->/gm)]
    : []
  const tabs: Kind[] =
    view === 'ideas' ? ['ideas', 'brief'] : view === 'script' ? ['script', 'direction'] : ['review']
  useEffect(() => {
    if (!locate || kind !== 'script') return
    if (marked) {
      const el = container.current?.querySelector<HTMLTextAreaElement>(
        '[aria-label="口播 ' + CSS.escape(locate) + '"]',
      )
      el?.focus()
      el?.select()
      el?.scrollIntoView({ block: 'center' })
    } else {
      const input = container.current?.querySelector<HTMLTextAreaElement>('.paper')
      const head = [...text.matchAll(/^## (?:.+? )?\{#([a-zA-Z0-9_-]+)\}\s*\n/gm)].find(
        (m) => m[1] === locate,
      )
      if (!head || !input) return
      const at = head.index! + head[0].length,
        quote = text.slice(at).split(/^## /m)[0].trimEnd()
      input.focus()
      input.setSelectionRange(at, at + quote.length)
      // Chromium doesn't scroll a programmatic selection inside a textarea into view.
      const ghost = input.cloneNode(false) as HTMLTextAreaElement
      ghost.style.cssText =
        'position:absolute;visibility:hidden;height:1px;min-height:0;flex:none;width:' +
        input.clientWidth +
        'px'
      ghost.value = text.slice(0, at)
      input.after(ghost)
      input.scrollTop = ghost.scrollHeight - input.clientHeight * 0.42
      ghost.remove()
      onSelect([at, at + quote.length])
    }
  }, [locate, kind])
  function revision(version: string) {
    if (!version || (dirty && !confirm('放弃未保存的更改并载入这版草稿？'))) return
    api<string>('revision', { id: p.id, kind, version })
      .then((t) => {
        onText(t)
        notify('旧版本已载入草稿，保存后生效')
      })
      .catch((e) => notify(String(e)))
  }
  return (
    <div className="document" ref={container}>
      <div className="line doc-head">
        {tabs.map(
          (k) =>
            p.docs[k] && (
              <button key={k} className={kind === k ? 'on' : ''} onClick={() => choose(k)}>
                {labels[k]}
              </button>
            ),
        )}
        <div className="spacer" />
        {showBoard && (
          <button className="border" title="转到对应分镜" disabled={dirty} onClick={showBoard}>
            <PanelsTopLeft />
            对应分镜
          </button>
        )}
        {marked && (
          <button className={source ? 'on' : ''} onClick={() => setSource(!source)}>
            <Code />
            {source ? '分句' : '源码'}
          </button>
        )}
        {doc.versions.length > 0 && (
          <label className="select history">
            <History />
            <select aria-label="历史版本" value="" onChange={(e) => revision(e.target.value)}>
              <option value="">历史</option>
              {doc.versions.map((s) => (
                <option key={s} value={s}>
                  {s.slice(0, 8)} {s.slice(9, 11)}:{s.slice(11, 13)}:{s.slice(13, 15)}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        )}
        {!doc.locked && (
          <button className="primary" disabled={!dirty} onClick={save}>
            <Save />
            保存
          </button>
        )}
      </div>
      {(kind === 'direction' || kind === 'review') && (
        <Lessons key={p.id + kind} id={p.id} review={kind === 'review'} />
      )}
      {doc.locked && (
        <div className="notice line">
          旧稿由构建脚本管理，导入后可独立编辑。<button onClick={importDoc}>导入旧稿</button>
        </div>
      )}
      {marked && !source && lines.length ? (
        <div className="lines">
          {lines.map((m, i) => {
            let id = ''
            try {
              id = JSON.parse(m[1]).id
            } catch {}
            const cue = p.clock?.tracks.voice.find((c) => c.id === id)
            const a = m.index! + m[0].indexOf('\n') + 1
            return (
              <div className="speech" key={i}>
                <button title="定位到成片" disabled={!cue || !p.video} onClick={() => cue && jump(cue.start)}>
                  {cue && <Play />}
                  {id || i + 1}
                </button>
                <textarea
                  value={m[2]}
                  rows={Math.max(1, Math.ceil(m[2].length / 30))}
                  aria-label={'口播 ' + id}
                  onSelect={(e) =>
                    onSelect([a + e.currentTarget.selectionStart, a + e.currentTarget.selectionEnd])
                  }
                  onChange={(e) => onText(text.slice(0, a) + e.target.value + text.slice(a + m[2].length))}
                />
              </div>
            )
          })}
        </div>
      ) : (
        <textarea
          aria-label={labels[kind]}
          className={'paper ' + (source ? 'source' : '')}
          readOnly={doc.locked}
          value={text}
          spellCheck={false}
          placeholder={
            kind === 'ideas'
              ? '记下一条灵感、一个问题，或粘贴参考材料…'
              : kind === 'review'
                ? '哪一步讲得好？哪里需要换个方法？下次想验证什么？'
                : '开始写作…'
          }
          onSelect={(e) => onSelect([e.currentTarget.selectionStart, e.currentTarget.selectionEnd])}
          onChange={(e) => onText(e.target.value)}
        />
      )}
      <footer className="line">
        <small>
          {doc.name}　{text.replace(/<!--.*?-->|^#.*$|\s/gm, '').length} 字
        </small>
        <div className="spacer" />
        {dirty ? (
          <small>尚未保存</small>
        ) : (
          <small className="line">
            <Check />
            {doc.locked ? '只读' : '与本地一致'}
          </small>
        )}
        {kind === 'script' && !doc.locked && (
          <button disabled={dirty} onClick={exportDoc}>
            <FileOutput />
            同步配音稿
          </button>
        )}
      </footer>
    </div>
  )
}
