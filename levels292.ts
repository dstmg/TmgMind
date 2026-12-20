import type { Topic } from './layout'

// Change only the current sheet's cloned tree. Hidden children also need a
// consistent state so opening one "+" reveals exactly one more level.
export function setMapLevel(root: Topic, level: number | 'all'): void {
  function visit(node: Topic, depth: number) {
    if (level !== 'all' && depth >= level && node.c.length) node.fold = true
    else delete node.fold
    for (const child of node.c) visit(child, depth + 1)
  }
  visit(root, 0)
}
