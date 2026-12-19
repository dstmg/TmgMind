import React, { useLayoutEffect, useRef, useState } from 'react'
import { X, ArrowUpRight, History, RefreshCw, Plus, RotateCcw, Check } from 'lucide-react'
import { all, type Doc, type Page } from './data'
import type { RefreshPlan } from './workflow28'
import { useControls } from './controls'
export type Version = { time: number; reason: string; doc: Doc }
export type Overlay = { kind: 'history' } | { kind: 'jump' } | { kind: 'refresh'; preview: RefreshPlan }
type Props = {
  box: Overlay
  close: () => void
  versions: Version[]
  snap: () => void
  restore: (v: Version) => void
  pages: Page[]
  id: string
  link?: string
  assign: (id?: string) => void
  apply: (plan: RefreshPlan) => void
}
export function Dialog28({ box, close, versions, snap, restore, pages, id, link, assign, apply }: Props) {
  const dlg = useRef<HTMLDialogElement>(null)
  const inner = useControls<HTMLDivElement>(box.kind)
  const [needle, find] = useState('')
  const [pick, select] = useState(link || '')
  const [filter, setFilter] = useState('')
  const [confirm, confirmRestore] = useState<Version>()
  const Icon = box.kind === 'history' ? History : box.kind === 'jump' ? ArrowUpRight : RefreshCw
  const name = box.kind === 'history' ? '历史版本' : box.kind === 'jump' ? '设置节点跳转' : '刷新当前画布'
  const rows =
    box.kind === 'jump'
      ? pages.flatMap((p, i) =>
          filter && p.root.id !== filter
            ? []
            : all(p.root)
                .filter((n) => n.id !== id && n.t.toLowerCase().includes(needle.trim().toLowerCase()))
                .map((n) => ({ id: n.id, t: n.t, page: p.title || '画布 ' + (i + 1) })),
        )
      : []
  useLayoutEffect(() => {
    const d = dlg.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={dlg}
      className="modal28"
      aria-label={name}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div ref={inner}>
        <div className="cap28">
          <Icon size={18} />
          <strong>{name}</strong>
          <button title="关闭窗口" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {box.kind === 'history' && (
          <>
            <div className="intro28">
              本机保留最近 10 份快照，大文件会减少份数。删除分支和刷新数据前自动留档，恢复后可撤销。
            </div>
            <div className="list28">
              {!versions.length && <p>还没有快照，点击下方按钮保存当前版本。</p>}
              {versions.map((v, i) => (
                <div className="ver28" key={v.time + '-' + i}>
                  <div>
                    <b>{v.doc.root.t}</b>
                    <small>
                      {new Date(v.time).toLocaleString('zh-CN', { hour12: false })} · {v.reason} ·{' '}
                      {(v.doc.pages?.length || 0) + 1} 张画布
                    </small>
                  </div>
                  <button
                    className={confirm === v ? 'blue' : ''}
                    onClick={() => (confirm === v ? restore(v) : confirmRestore(v))}
                  >
                    <RotateCcw size={14} />
                    {confirm === v ? '确认恢复' : '恢复'}
                  </button>
                </div>
              ))}
            </div>
            <div className="foot28">
              <button onClick={close}>关闭</button>
              <button
                className="blue"
                onClick={() => {
                  confirmRestore(undefined)
                  snap()
                }}
              >
                <Plus size={16} />
                保存当前版本
              </button>
            </div>
          </>
        )}
        {box.kind === 'jump' && (
          <>
            <div className="filters28">
              <select
                className="yz-field"
                aria-label="目标画布"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">全部画布</option>
                {pages.map((p, i) => (
                  <option key={p.root.id} value={p.root.id}>
                    {p.title || '画布 ' + (i + 1)}
                  </option>
                ))}
              </select>
              <input value={needle} onChange={(e) => find(e.target.value)} placeholder="查找目标节点" />
            </div>
            <div className="list28">
              {rows.slice(0, 120).map((r) => (
                <button
                  key={r.id}
                  className={'row28 ' + (pick === r.id ? 'chosen' : '')}
                  onClick={() => select(r.id)}
                >
                  <span>{r.page}</span>
                  <b>{r.t}</b>
                  {pick === r.id && <Check size={16} />}
                </button>
              ))}
              {!rows.length && <p>没有可选的节点</p>}
              {rows.length > 120 && <p>显示前 120 项，请输入关键词缩小范围。</p>}
            </div>
            <div className="foot28">
              {link && <button onClick={() => assign()}>取消跳转</button>}
              <button onClick={close}>关闭</button>
              <button
                className="blue"
                onClick={() => assign(pick)}
                disabled={!pick || !rows.some((r) => r.id === pick)}
              >
                保存跳转
              </button>
            </div>
          </>
        )}
        {box.kind === 'refresh' && (
          <>
            <div className="intro28">
              仅更新本画布中唯一匹配的商品编号或同名数据节点，保留原有标题、分析备注、样式和任务。未匹配的行不会新增。
            </div>
            <div className="metrics28">
              {[
                ['来源明细', box.preview.count],
                ['可以更新', box.preview.changes],
                ['未匹配', box.preview.missing],
                ['匹配冲突', box.preview.ambiguous],
                ['旧期或缺日期', box.preview.stale],
              ].map(([label, n]) => (
                <div key={label}>
                  {label}
                  <b>{n}</b>
                </div>
              ))}
            </div>
            <div className="intro28">
              请核对报表来源、日期和计量口径。刷新时将保留最近 30 个历史日期的指标，并先保存整图快照。
            </div>
            <div className="foot28">
              <button onClick={close}>返回核对</button>
              <button className="blue" onClick={() => apply(box.preview)} disabled={!box.preview.changes}>
                确认刷新
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
