import { useLayoutEffect, useRef, useState } from 'react'
import { shortcut } from './macInput'
import { Bold, Italic, Underline, RemoveFormatting, Check, X } from 'lucide-react'
import { nodeFontFamily, nodeSize, nodeWeight, type Topic } from './layout'
import { applyStyle, pieces, remapRuns, type Run, type RunStyle } from './rich'

type Value = { t: string; runs?: Run[] }
type Selection = [number, number]
type Snapshot = { value: Value; selection: Selection }
const marks = [
  ['bold', '加粗', Bold, 'B'],
  ['italic', '斜体', Italic, 'I'],
  ['underline', '下划线', Underline, 'U'],
] as const
const colors = ['#D83A50', '#C46513', '#2369EB', '#00836B']

export function RichEditor({
  node,
  left,
  top,
  onClose,
  depth = 2,
  baseSize = nodeSize(node, depth),
}: {
  node: Topic
  left: number
  top: number
  onClose: (value?: Value) => void
  depth?: number
  baseSize?: number
}) {
  const wrap = useRef<HTMLDivElement>(null),
    edit = useRef<HTMLTextAreaElement>(null)
  // Textareas use LF. Preserve the original endings on formatting-only changes.
  const [initial] = useState(() => normalize(node))
  const [value, setValue] = useState<Value>(initial.value),
    [selection, select] = useState<Selection>([0, value.t.length])
  const [start, end] = selection
  const undo = useRef<Snapshot[]>([]),
    redo = useRef<Snapshot[]>([])
  const closed = useRef(false),
    typing = useRef(0)
  const parts = pieces(value.runs, value.t.length)
  const selected = parts.filter((r) => r.start < end && r.end > start)
  const disabled = start === end
  const active = (key: 'bold' | 'italic' | 'underline') =>
    !!selected.length && selected.every((r) => r[key] ?? node[key] ?? (key === 'bold' && depth < 2))
  const size = selected[0]?.size
  const ink = selected[0]?.ink || node.ink || '#2369eb'
  function normalize(n: Topic) {
    const t = n.t.replace(/\r\n?/g, '\n')
    if (t === n.t) return { value: { t, runs: n.runs } }
    const raw = [0],
      lf = [0]
    for (let i = 0; i < n.t.length; i++) {
      if (n.t[i] === '\r' && n.t[i + 1] === '\n') i++
      lf[i + 1] = raw.length
      raw.push(i + 1)
    }
    return { value: { t, runs: n.runs?.map((r) => ({ ...r, start: lf[r.start], end: lf[r.end] })) }, raw }
  }
  useLayoutEffect(() => {
    const el = edit.current!
    el.focus()
    el.select()
  }, [])
  useLayoutEffect(() => {
    const panel = wrap.current!,
      canvas = panel.parentElement!
    const position = () => {
      panel.style.left =
        Math.max(
          6,
          Math.min(canvas.clientWidth - panel.offsetWidth - 6, left + 115 - panel.offsetWidth / 2),
        ) + 'px'
      panel.style.top = Math.max(6, Math.min(canvas.clientHeight - panel.offsetHeight - 6, top - 42)) + 'px'
    }
    const observer = new ResizeObserver(position)
    position()
    observer.observe(panel)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [left, top])

  function finish(cancel = false) {
    if (closed.current) return
    closed.current = true
    if (cancel || !value.t.trim() || JSON.stringify(value) === JSON.stringify(initial.value)) return onClose()
    const raw = initial.raw
    if (raw && initial.value.t === value.t)
      return onClose({
        t: node.t,
        runs: value.runs?.map((r) => ({ ...r, start: raw[r.start], end: raw[r.end] })),
      })
    onClose(value)
  }
  function remember(isTyping = false) {
    if (!isTyping || Date.now() - typing.current > 650) {
      undo.current.push({ value, selection })
      if (undo.current.length > 40) undo.current.shift()
    }
    redo.current = []
    typing.current = isTyping ? Date.now() : 0
  }
  function restore(range: Selection) {
    edit.current!.focus({ preventScroll: true })
    edit.current!.setSelectionRange(...range)
    select(range)
  }
  function history(back: boolean) {
    const a = back ? undo : redo,
      b = back ? redo : undo
    const previous = a.current.pop()
    if (!previous) return
    b.current.push({ value, selection })
    typing.current = 0
    edit.current!.value = previous.value.t
    setValue(previous.value)
    restore(previous.selection)
  }
  function format(style: RunStyle | null, focus = true) {
    if (disabled) return
    remember()
    setValue({ ...value, runs: applyStyle(value.runs, value.t, start, end, style) })
    if (focus) restore(selection)
  }

  return (
    <div
      ref={wrap}
      className="rich-editor"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) finish()
      }}
      onWheel={(e) => e.stopPropagation()}
      onPaste={(e) => e.stopPropagation()}
      onMouseDown={(e) => {
        if (
          (e.target as HTMLElement).closest('button') ||
          !(e.target as HTMLElement).closest('input,select,textarea')
        )
          e.preventDefault()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        if (e.key === 'Escape') {
          e.preventDefault()
          finish(true)
          return
        }
        if (e.key === 'Enter' && !e.shiftKey && e.target === edit.current) {
          e.preventDefault()
          finish()
          return
        }
        if (!e.ctrlKey && !e.metaKey) return
        const key = e.key.toUpperCase()
        const mark = marks.find((m) => m[3] === key)
        if (mark) {
          e.preventDefault()
          format({ [mark[0]]: !active(mark[0]) })
        }
        if (key === 'Z' || key === 'Y') {
          e.preventDefault()
          history(key === 'Z' && !e.shiftKey)
        }
      }}
    >
      <div className="rich-tools" role="toolbar" aria-label="选中文字格式">
        {marks.map(([key, name, Icon, hotkey]) => (
          <button
            key={key}
            disabled={disabled}
            aria-label={name}
            aria-pressed={active(key)}
            title={name + '  ' + shortcut('Ctrl+' + hotkey)}
            onClick={() => format({ [key]: !active(key) })}
          >
            <Icon size={16} />
          </button>
        ))}
        <select
          disabled={disabled}
          title="选区字号"
          aria-label="选区字号"
          value={size ?? ''}
          onChange={(e) => format({ size: +e.target.value || undefined })}
        >
          <option value="">默认</option>
          {[10, 12, 14, 15, 16, 17, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {colors.map((color) => (
          <button
            className="rich-swatch"
            key={color}
            disabled={disabled}
            title={'选区颜色 ' + color}
            onClick={() => format({ ink: color })}
          >
            <span style={{ background: color }} />
          </button>
        ))}
        <input
          disabled={disabled}
          type="color"
          title="自定义选区颜色"
          aria-label="自定义选区颜色"
          value={ink}
          onChange={(e) => format({ ink: e.target.value }, false)}
        />
        <button disabled={disabled} title="清除选区格式" onClick={() => format(null)}>
          <RemoveFormatting size={16} />
        </button>
      </div>
      <textarea
        className="edit"
        style={{
          fontFamily: nodeFontFamily(node.font),
          fontSize: baseSize,
          fontWeight: nodeWeight(node, depth),
          fontStyle: node.italic ? 'italic' : undefined,
          minHeight: Math.max(65, Math.ceil(baseSize * 1.5) + 20),
        }}
        ref={edit}
        aria-label="编辑节点文字"
        maxLength={10000}
        defaultValue={initial.value.t}
        spellCheck={false}
        onSelect={(e) => select([e.currentTarget.selectionStart, e.currentTarget.selectionEnd])}
        onChange={(e) => {
          const el = e.currentTarget,
            t = el.value
          remember(true)
          setValue({ t, runs: remapRuns(value.runs, value.t, t, selection) })
          select([el.selectionStart, el.selectionEnd])
        }}
      />
      {!!value.runs?.length && (
        <div
          className="rich-preview"
          title="局部格式预览"
          style={{
            fontFamily: nodeFontFamily(node.font),
            color: node.ink || (!depth ? '#fff' : depth === 1 ? '#1658bd' : '#243958'),
            backgroundColor: node.fill || (!depth ? '#2878f8' : depth === 1 ? '#e6f0ff' : '#f5f8fc'),
          }}
        >
          {parts.map((r) => (
            <span
              key={r.start}
              style={{
                color: r.ink,
                fontSize: r.size ?? baseSize,
                fontWeight: nodeWeight(node, depth, r),
                textDecoration: (r.underline ?? node.underline) ? 'underline' : undefined,
                fontStyle: (r.italic ?? node.italic) ? 'italic' : undefined,
              }}
            >
              {value.t.slice(r.start, r.end)}
            </span>
          ))}
        </div>
      )}
      <div className="rich-footer">
        <span>
          {disabled ? '选中文字调整格式' : '已选 ' + Array.from(value.t.slice(start, end)).length + ' 字'} ·
          Shift+Enter 换行
        </span>
        <button title="取消编辑（Esc）" onClick={() => finish(true)}>
          <X size={15} />
        </button>
        <button title="保存编辑（Enter）" onClick={() => finish()}>
          <Check size={16} />
        </button>
      </div>
    </div>
  )
}
