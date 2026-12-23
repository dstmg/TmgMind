import React, { useState, useRef, useEffect } from 'react'
import { shortcut } from './macInput'
import {
  ChevronRight,
  ChevronDown,
  Plus,
  IndentIncrease,
  IndentDecrease,
  Check,
  Trash2,
  CalendarDays,
  ArrowUp,
  ArrowDown,
  Focus,
} from 'lucide-react'
import type { Topic } from './layout'
import { all } from './data'
export type OutlineAction = 'save' | 'inside' | 'next' | 'indent' | 'outdent' | 'up' | 'down'
type Ops = {
  root: Topic
  target?: Topic
  focus: (id: string) => void
  update: (id: string, p: Partial<Topic>) => void
}
export function Outline({
  root,
  target,
  focus,
  update,
  perform,
  zoom,
}: {
  perform: (id: string, t: string, action: OutlineAction) => string | undefined
  zoom: (id: string) => void
} & Ops) {
  const list = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLInputElement | null>(null)
  const current = target || root
  const pending = useRef('')
  const visible: { topic: Topic; depth: number }[] = []
  function walk(topic: Topic, depth: number) {
    visible.push({ topic, depth })
    if (!topic.fold) topic.c.forEach((n) => walk(n, depth + 1))
  }
  walk(root, 0)
  function locate(id: string, edit = false) {
    const el = Array.from(list.current?.querySelectorAll<HTMLInputElement>('input') || []).find(
      (n) => n.dataset.row === id,
    )
    if (el) {
      el.scrollIntoView({ block: 'nearest' })
      if (edit) {
        el.focus({ preventScroll: true })
        el.select()
      }
    }
  }
  useEffect(() => {
    locate(pending.current || current.id, !!pending.current)
    pending.current = ''
  }, [current.id, root])
  function command(action: OutlineAction, n = current) {
    const el = active.current
    const name = el && el.dataset.row === n.id ? el.value : n.t
    if (el) active.current = null
    const id = perform(n.id, name.trim() || n.t, action)
    if (id) {
      pending.current = id
      requestAnimationFrame(() => {
        locate(id, true)
        pending.current = ''
      })
    }
  }
  const keys: Record<string, OutlineAction> = { Tab: 'indent', Enter: 'next' }
  return (
    <div className="ol25">
      <div className="ol-controls">
        {(
          [
            ['inside', '添加子主题', Plus],
            ['outdent', '提升一级', IndentDecrease],
            ['indent', '降低一级', IndentIncrease],
            ['up', '上移', ArrowUp],
            ['down', '下移', ArrowDown],
          ] as const
        ).map(([id, title, I]) => (
          <button
            key={id}
            title={title}
            disabled={current === root && id !== 'inside'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => command(id)}
          >
            <I size={16} />
          </button>
        ))}
        <button title="聚焦此分支" disabled={current === root} onClick={() => zoom(current.id)}>
          <Focus size={16} />
        </button>
      </div>
      <div className="ol-list" ref={list}>
        {visible.map(({ topic: n, depth }, i) => (
          <div
            key={n.id}
            className={'ol-row ' + (n.id === current.id ? 'ol-sel' : '')}
            style={{ paddingLeft: Math.min(depth * 13, 100) }}
            title={n.t}
          >
            <button
              title={n.fold ? '展开' : '折叠'}
              disabled={!n.c.length}
              onClick={() => update(n.id, { fold: !n.fold })}
            >
              {!n.c.length ? '·' : n.fold ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
            <input
              key={n.t}
              data-row={n.id}
              aria-label={'大纲 · ' + n.t}
              maxLength={10000}
              defaultValue={n.t}
              style={{ fontWeight: depth === 0 ? 600 : 400 }}
              onFocus={(e) => {
                active.current = e.currentTarget
                focus(n.id)
              }}
              onBlur={(e) => {
                if (active.current !== e.currentTarget) return
                active.current = null
                const v = e.target.value.trim()
                if (v && v !== n.t.replace(/[\r\n]/g, '').trim()) perform(n.id, v, 'save')
                else e.currentTarget.value = n.t
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  e.currentTarget.value = n.t
                  e.currentTarget.blur()
                  return
                }
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  if (e.altKey) command(e.key === 'ArrowDown' ? 'down' : 'up', n)
                  else {
                    const other = visible[i + (e.key === 'ArrowDown' ? 1 : -1)]?.topic
                    if (other) locate(other.id, true)
                  }
                  return
                }
                if (e.key === 'Enter' || e.key === 'Tab') {
                  e.preventDefault()
                  e.stopPropagation()
                  command(
                    e.key === 'Enter' && (e.ctrlKey || e.metaKey || n === root)
                      ? 'inside'
                      : e.key === 'Tab' && e.shiftKey
                        ? 'outdent'
                        : keys[e.key],
                    n,
                  )
                }
              }}
            />
          </div>
        ))}
      </div>
      <div className="ol-hint">
        {shortcut('Enter 同级 · Ctrl + Enter 下级')}
        <br />
        Tab 缩进 · Shift + Tab 提升
      </div>
    </div>
  )
}
export function Tasks({ root, target, focus, update }: {} & Ops) {
  const [filter, show] = useState('未完成'),
    [query, type] = useState('')
  const tasks = all(root).filter((n) => n.task != null)
  const now = new Date()
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  const overdue = (t: Topic) => !!t.due && t.due < today && !t.task
  const count = tasks.filter((t) => t.task).length
  const shown = tasks
    .filter(
      (n) =>
        (filter === '全部' || (filter === '已完成' ? n.task : filter === '已逾期' ? overdue(n) : !n.task)) &&
        (n.t + ' ' + (n.owner || '') + ' ' + (n.tag || ''))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(!!a.task) - Number(!!b.task) ||
        Number(overdue(b)) - Number(overdue(a)) ||
        (a.priority || 2) - (b.priority || 2) ||
        (a.due || '9999').localeCompare(b.due || '9999'),
    )
  const n = target || root
  const set = (p: Partial<Topic>) => update(n.id, p)
  return (
    <div className="task25">
      <div className="task-meter">
        <div>
          <b>
            {count} / {tasks.length} 已完成
          </b>
          <span>{tasks.filter(overdue).length} 项逾期</span>
        </div>
        <div>
          <i style={{ width: (tasks.length ? (100 * count) / tasks.length : 0) + '%' }} />
        </div>
      </div>
      <div className="task-fields">
        <div className="tf-title">
          <span title={n.t}>{n.t}</span>
          {n.task != null && (
            <button
              title="移除任务标记"
              onClick={() =>
                set({
                  task: undefined,
                  due: undefined,
                  owner: undefined,
                  priority: undefined,
                  progress: undefined,
                })
              }
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
        {n.task == null ? (
          <button className="chosen" onClick={() => set({ task: false, priority: 2, progress: 0 })}>
            <Plus size={15} />
            将此节点设为任务
          </button>
        ) : (
          <>
            <label>
              负责人
              <input
                key={n.id + ':' + n.owner}
                maxLength={60}
                defaultValue={n.owner}
                placeholder="可选"
                onBlur={(e) => {
                  if ((n.owner || '') !== e.target.value.trim())
                    set({ owner: e.target.value.trim() || undefined })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
                }}
              />
            </label>
            <label>
              截止日期
              <input
                className="yz-field"
                type="date"
                value={n.due || ''}
                onInput={(e) => set({ due: e.currentTarget.value || undefined })}
              />
            </label>
            <label>
              优先级
              <select
                className="yz-field"
                value={n.priority || 2}
                onChange={(e) => set({ priority: +e.target.value })}
              >
                <option value="1">高</option>
                <option value="2">中</option>
                <option value="3">低</option>
              </select>
            </label>
            <label>
              进度 {n.task ? 100 : n.progress || 0}%
              <input
                type="range"
                value={n.task ? 100 : n.progress || 0}
                min="0"
                max="100"
                step="5"
                onChange={(e) => set({ progress: +e.target.value, task: +e.target.value === 100 })}
              />
            </label>
            <button className="chosen" onClick={() => set({ task: !n.task, progress: n.task ? 0 : 100 })}>
              <Check size={15} />
              {n.task ? '重新打开任务' : '标记完成'}
            </button>
          </>
        )}
      </div>
      <div className="task-filters">
        {['全部', '未完成', '已逾期', '已完成'].map((s) => (
          <button key={s} className={filter === s ? 'chosen' : ''} onClick={() => show(s)}>
            {s}
          </button>
        ))}
      </div>
      <input
        className="task-find"
        placeholder="查任务、负责人或标签"
        value={query}
        onChange={(e) => type(e.target.value)}
      />
      {shown.map((t) => (
        <div key={t.id} className={'task-line ' + (n.id === t.id ? 'task-active' : '')}>
          <input
            type="checkbox"
            aria-label={'完成 ' + t.t}
            checked={!!t.task}
            onChange={() => update(t.id, { task: !t.task, progress: t.task ? 0 : 100 })}
          />
          <button onClick={() => focus(t.id)}>
            <strong>{t.t}</strong>
            <small className={overdue(t) ? 'late' : ''}>
              <CalendarDays size={12} />
              {t.due || '无截止日'} · {['', '高', '中', '低'][t.priority || 2]} ·{' '}
              {t.task ? 100 : t.progress || 0}% {t.owner}
            </small>
          </button>
        </div>
      ))}
      {!shown.length && (
        <p>{tasks.length ? '当前筛选下没有任务' : '选择节点后添加任务，可在此处集中跟进。'}</p>
      )}
    </div>
  )
}
