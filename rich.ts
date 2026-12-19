// Formatting offsets use UTF-16, the same coordinate system as textarea.selectionStart.
export type Run = {
  start: number
  end: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  size?: number
  ink?: string
}
export type RunStyle = Omit<Run, 'start' | 'end'>
const flags = ['bold', 'italic', 'underline'] as const

function styleOf(value: RunStyle) {
  const out: RunStyle = {}
  for (const name of flags) if (typeof value[name] === 'boolean') out[name] = value[name]
  if (typeof value.ink === 'string' && /^#[a-f0-9]{6}$/i.test(value.ink)) out.ink = value.ink
  if (typeof value.size === 'number' && Number.isInteger(value.size) && value.size >= 10 && value.size <= 48)
    out.size = value.size
  return out
}
function push(result: Run[], start: number, end: number, style: RunStyle) {
  if (start >= end) return
  const next = styleOf(style)
  if (!Object.keys(next).length) return
  const prev = result.at(-1)
  if (
    prev?.end === start &&
    prev.size === next.size &&
    prev.ink === next.ink &&
    flags.every((k) => prev[k] === next[k])
  )
    prev.end = end
  else result.push({ start, end, ...next })
}

const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' })
export function cleanRuns(input: unknown, text: string): Run[] | undefined {
  if (!text || !Array.isArray(input) || !input.length) return
  const ranges = input
    .slice(0, 10000)
    .filter(
      (r) =>
        Number.isInteger(r?.start) &&
        Number.isInteger(r.end) &&
        r.start >= 0 &&
        r.start < r.end &&
        r.start < text.length,
    )
  if (!ranges.length) return
  ranges.sort((a, b) => a.start - b.start)
  const result: Run[] = []
  // Keep surrogate pairs, joined emoji, combining characters and CRLF intact.
  const edges = new Int32Array(text.length + 1)
  const ends = new Int32Array(text.length + 1)
  for (const { index, segment } of segmenter.segment(text)) {
    edges.fill(index, index, index + segment.length)
    ends.fill(index + segment.length, index + 1, index + segment.length + 1)
  }
  for (const { start, end, ...style } of ranges) {
    const from = Math.max(edges[start], result.at(-1)?.end ?? 0)
    push(result, from, ends[Math.min(text.length, end)], style)
  }
  return result.length ? result : undefined
}

// Include unstyled gaps for preview and for partially overlapping style changes.
export function pieces(runs: Run[] | undefined, length: number) {
  const segments: Run[] = []
  let offset = 0
  for (const r of runs ?? []) {
    if (offset < r.start) segments.push({ start: offset, end: r.start })
    segments.push(r)
    offset = r.end
  }
  if (offset < length) segments.push({ start: offset, end: length })
  return segments
}

export function applyStyle(
  runs: Run[] | undefined,
  text: string,
  start: number,
  end: number,
  style: RunStyle | null,
) {
  if (start >= end) return runs
  const result: Run[] = []
  for (const r of pieces(runs, text.length)) {
    if (r.end <= start || r.start >= end) {
      push(result, r.start, r.end, r)
      continue
    }
    push(result, r.start, start, r)
    if (style) push(result, Math.max(start, r.start), Math.min(end, r.end), { ...r, ...style })
    push(result, end, r.end, r)
  }
  return cleanRuns(result, text)
}

// Preserve styles on both sides of a text edit. An insertion inherits its left side.
export function remapRuns(
  runs: Run[] | undefined,
  oldText: string,
  newText: string,
  selection?: [number, number],
) {
  if (!runs?.length || !newText) return
  if (oldText === newText) return runs
  let a = 0,
    tail = 0
  if (selection) {
    const [start, end] = selection
    if (
      newText.startsWith(oldText.slice(0, start)) &&
      newText.endsWith(oldText.slice(end)) &&
      start + oldText.length - end <= newText.length
    ) {
      a = start
      tail = oldText.length - end
    }
  }
  if (!a && !tail) {
    while (a < Math.min(oldText.length, newText.length) && oldText[a] === newText[a]) a++
    while (
      tail < Math.min(oldText.length, newText.length) - a &&
      oldText[oldText.length - 1 - tail] === newText[newText.length - 1 - tail]
    )
      tail++
  }
  const b = oldText.length - tail,
    shift = newText.length - oldText.length
  const result: Run[] = []
  for (const r of runs) {
    push(result, r.start, Math.min(r.end, a), r)
    if (a === b ? r.start < a && r.end >= a : r.start <= a && r.end >= b) push(result, a, b + shift, r)
    push(result, Math.max(b, r.start) + shift, r.end + shift, r)
  }
  return cleanRuns(result, newText)
}

// Multiple replacements must not treat the styled text *between* matches as edited.
// Move monotonically through the old runs and the literal, non-overlapping matches.
export function replaceRuns(
  runs: Run[] | undefined,
  original: string,
  query: string,
  replacement: string,
  text: string,
) {
  if (
    !runs?.length ||
    !query ||
    !text ||
    (text === '未命名' && original.split(query).join(replacement) === '')
  )
    return
  const output: Run[] = []
  let cursor = 0,
    delta = 0,
    i = 0
  function keep(end: number) {
    while (i < runs!.length) {
      const run = runs![i]
      if (run.start >= end) break
      push(output, Math.max(cursor, run.start) + delta, Math.min(run.end, end) + delta, run)
      if (run.end > end) break
      i++
    }
  }
  for (let at = original.indexOf(query); at !== -1; at = original.indexOf(query, cursor)) {
    keep(at)
    const run = runs[i]
    cursor = at + query.length
    if (run && run.start <= at && run.end >= cursor)
      push(output, at + delta, at + delta + replacement.length, run)
    delta += replacement.length - query.length
  }
  keep(original.length)
  return cleanRuns(output, text)
}
