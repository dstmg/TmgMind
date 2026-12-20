import type { Box, Topic, layout } from './layout.ts'

type Point = { x: number; y: number }
type Graph = ReturnType<typeof layout>
export type Grab = Point & {
  id: string
  pointer: number
  start: Point
  source: Box
  family: Set<string>
  excluded?: Set<string>
  moving: boolean
}

export function branchIds(topic: Topic) {
  const ids = new Set<string>()
  function visit(t: Topic) {
    ids.add(t.id)
    for (const c of t.c) if (!c.float) visit(c)
  }
  visit(topic)
  return ids
}

export function dragPosition(a: Grab, p: Point) {
  return { x: a.source.x + p.x - a.start.x, y: a.source.y + p.y - a.start.y }
}

export function previewGraph(graph: Graph, byID: Map<string, Box>, a: Grab | null, p: Point | null) {
  if (!a || !p) return { ...graph, byID }
  const { family, source } = a
  const dx = p.x - source.x,
    dy = p.y - source.y
  const moved = new Map<string, Box>()
  const nodes = graph.nodes.map((n) => {
    if (!family.has(n.topic.id)) return n
    const topic = n === source && n.canOffset ? { ...n.topic, offset: { x: dx, y: dy } } : n.topic
    const result = { ...n, topic, x: n.x + dx, y: n.y + dy }
    moved.set(n.topic.id, result)
    return result
  })
  const edges = graph.edges.map((e) => {
    const a = moved.get(e.a.topic.id)
    const b = moved.get(e.b.topic.id)
    return a || b ? { ...e, a: a || e.a, b: b || e.b } : e
  })
  const marks = graph.marks.map((m) =>
    m.owner && family.has(m.owner) ? { ...m, x: (m.x || 0) + dx, y: (m.y || 0) + dy } : m,
  )
  return { ...graph, marks, nodes, edges, byID: new Map(nodes.map((b) => [b.topic.id, b])) }
}
