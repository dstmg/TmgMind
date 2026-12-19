import { useMemo, useRef, useState } from 'react'
import { Search, PenLine, ChevronUp, ChevronDown, X } from 'lucide-react'
import { all, type Page } from './data'
import type { Topic } from './layout'
import { replaceRuns } from './rich'

type Props = {
  pages: Page[]
  root: Topic
  selected: string
  jump: (id: string) => void
  replaceTitles: (changes: Map<string, Pick<Topic, 't' | 'runs'>>) => void
}
function snippet(text: string, q: string) {
  const at = text.indexOf(q),
    start = Math.max(0, at - 10)
  return (
    <>
      {start > 0 ? '…' : ''}
      {text.slice(start, at)}
      <mark>{text.slice(at, at + Math.min(q.length, 42))}</mark>
      {q.length > 42 ? '…' : text.slice(at + q.length, at + q.length + 26)}
    </>
  )
}

export function FindPanel({ pages, root, selected, jump, replaceTitles }: Props) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [across, setAcross] = useState(false)
  const [notes, setNotes] = useState(false)
  // Bound result rendering even when Shift+Enter jumps to the last of thousands of hits.
  const pageSize = 80
  const [offset, setOffset] = useState(0)
  const [issue, warn] = useState('')
  const list = useRef<HTMLDivElement>(null)
  const multi = across && pages.length > 1
  const matches = useMemo(() => {
    const hits: { node: Topic; label: string; noteOnly: boolean }[] = []
    if (!query) return hits
    for (const [i, page] of pages.entries()) {
      if (!multi && page.root !== root) continue
      const label = page.title || page.root.t || '画布 ' + (i + 1)
      for (const node of all(page.root)) {
        const hit = node.t.includes(query)
        if (hit || (notes && node.note?.includes(query))) hits.push({ node, label, noteOnly: !hit })
      }
    }
    return hits
  }, [pages, root, query, multi, notes])
  const count = matches.filter((r) => !r.noteOnly).length
  const start = Math.min(offset, Math.max(0, Math.floor((matches.length - 1) / pageSize) * pageSize))
  const active = matches.findIndex((r) => r.node.id === selected)
  function restart() {
    warn('')
    setOffset(0)
    if (list.current) list.current.scrollTop = 0
  }
  function go(step: number) {
    if (!matches.length) return
    const n =
      active < 0 ? (step > 0 ? 0 : matches.length - 1) : (active + step + matches.length) % matches.length
    const id = matches[n].node.id
    const first = Math.floor(n / pageSize) * pageSize
    setOffset(first)
    jump(id)
    requestAnimationFrame(() => list.current?.children[n - first]?.scrollIntoView({ block: 'nearest' }))
  }
  function replace() {
    if (multi || !query || query === replacement) return
    const updates = new Map<string, Pick<Topic, 't' | 'runs'>>()
    for (const { node, noteOnly } of matches) {
      if (noteOnly) continue
      const parts = node.t.split(query)
      const length = node.t.length + (parts.length - 1) * (replacement.length - query.length)
      if (length > 10000) {
        warn('替换后有标题超过 10000 字，未改动任何节点。')
        return
      }
      const t = parts.join(replacement) || '未命名'
      if (t !== node.t)
        updates.set(node.id, { t, runs: replaceRuns(node.runs, node.t, query, replacement, t) })
    }
    if (updates.size) replaceTitles(updates)
  }
  return (
    <>
      {pages.length > 1 && (
        <div className="seg scope291" role="group" aria-label="查找范围">
          {['当前画布', '全部画布'].map((name, i) => (
            <button
              key={name}
              aria-pressed={multi === !!i}
              className={multi === !!i ? 'on' : ''}
              onClick={() => {
                restart()
                setAcross(!!i)
              }}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="find">
        <Search size={16} />
        <input
          id="find291"
          autoFocus
          placeholder="输入关键词"
          aria-label="查找关键词"
          value={query}
          onChange={(e) => {
            restart()
            setQuery(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              e.stopPropagation()
              go(e.shiftKey ? -1 : 1)
            }
          }}
        />
        {query && (
          <button
            aria-label="清空关键词"
            onClick={() => {
              setQuery('')
              restart()
              document.getElementById('find291')?.focus()
            }}
          >
            <X size={15} />
          </button>
        )}
      </div>
      <div className="tools291">
        <label>
          <input
            type="checkbox"
            checked={notes}
            onChange={(e) => {
              restart()
              setNotes(e.target.checked)
            }}
          />
          含备注
        </label>
        <span aria-live="polite">
          {active < 0 ? '共 ' + matches.length + ' 项' : active + 1 + ' / ' + matches.length}
        </span>
        <button disabled={!matches.length} title="上一项（Shift + Enter）" onClick={() => go(-1)}>
          <ChevronUp size={15} />
        </button>
        <button disabled={!matches.length} title="下一项（Enter）" onClick={() => go(1)}>
          <ChevronDown size={15} />
        </button>
      </div>
      {multi ? (
        <small className="find-tip291">点击结果跳转。切回「当前画布」可替换标题。</small>
      ) : (
        <>
          <div className="find">
            <PenLine size={16} />
            <input
              value={replacement}
              placeholder="替换为"
              maxLength={10000}
              onChange={(e) => {
                warn('')
                setReplacement(e.target.value)
              }}
            />
          </div>
          <button className="new" disabled={!count || query === replacement} onClick={replace}>
            替换当前画布标题{count ? '（' + count + '）' : ''}
          </button>
          {issue && (
            <small className="find-tip291" role="alert">
              {issue}
            </small>
          )}
        </>
      )}
      {matches.length > pageSize && (
        <div className="tools291">
          <button
            aria-label="上一页结果"
            disabled={!start}
            onClick={() => {
              setOffset(start - pageSize)
              list.current?.scrollTo(0, 0)
            }}
          >
            <ChevronUp size={15} />
          </button>
          <span>
            {start + 1}–{Math.min(start + pageSize, matches.length)} / {matches.length}
          </span>
          <button
            aria-label="下一页结果"
            disabled={start + pageSize >= matches.length}
            onClick={() => {
              setOffset(start + pageSize)
              list.current?.scrollTo(0, 0)
            }}
          >
            <ChevronDown size={15} />
          </button>
        </div>
      )}
      <div className="scroll outline results291" ref={list}>
        {matches.slice(start, start + pageSize).map(({ node, label, noteOnly }) => (
          <button
            key={node.id}
            className={selected === node.id ? 'chosen' : ''}
            onClick={() => jump(node.id)}
            title={node.t}
          >
            {(multi || noteOnly) && (
              <small>
                {multi ? label : ''}
                {multi && noteOnly ? ' · ' : ''}
                {noteOnly ? '备注 · ' + node.t : ''}
              </small>
            )}
            <span>{snippet(noteOnly ? node.note! : node.t, query)}</span>
          </button>
        ))}
        {!matches.length && (
          <small className="find-tip291">
            {query ? '没有找到匹配内容' : '输入标题关键词，按 Enter 定位到匹配节点。'}
          </small>
        )}
      </div>
    </>
  )
}
