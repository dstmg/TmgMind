export const isMac =
  !!(globalThis as typeof globalThis & { __TMG_MAC__?: boolean }).__TMG_MAC__ ||
  /^Mac/i.test(globalThis.navigator?.platform || '')

// Only format the editor's own hints. Imported map text always stays verbatim.
export function shortcut(label: string) {
  if (!isMac) return label
  return label
    .replace('Ctrl + Z / Y', '⌘Z / ⇧⌘Z')
    .replace('Ctrl Y', '⇧⌘Z')
    .replace(/Ctrl\s*\+?\s*Shift\s*\+?\s*/g, '⇧⌘')
    .replace(/Ctrl(?:\s*\+\s*| (?=[A-Z0-9]))?/g, '⌘')
    .replace('Alt', 'Option')
    .replace(/^Del$/, 'Delete')
}

type Position = { x: number; y: number; z: number }
type Pinch = Event & { scale: number; clientX?: number; clientY?: number }

// Bind directly to the drawing so scrolling an inspector or editing text stays native.
export function macTrackpad(
  drawing: SVGSVGElement,
  move: (update: (p: Position) => Position) => void,
  busy: () => boolean,
) {
  let lastScale = 0
  const zoom = (factor: number, e: Pinch | WheelEvent) => {
    const box = drawing.getBoundingClientRect()
    const x = e.clientX == null ? box.width / 2 : e.clientX - box.left
    const y = e.clientY == null ? box.height / 2 : e.clientY - box.top
    move((p) => {
      const z = Math.max(0.015, Math.min(5, p.z * factor))
      return { x: x - ((x - p.x) * z) / p.z, y: y - ((y - p.y) * z) / p.z, z }
    })
  }
  function scroll(e: WheelEvent) {
    e.preventDefault()
    if (busy() || lastScale) return
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? drawing.clientHeight : 1
    const dx = e.deltaX * unit
    const dy = e.deltaY * unit
    // Chromium reports trackpad pinch as Ctrl+wheel. WebKit uses GestureEvent below.
    if (e.ctrlKey || e.metaKey) return zoom(Math.exp(dy * (e.ctrlKey ? -0.01 : -0.003)), e)
    if (e.shiftKey && !dx) move((p) => ({ ...p, x: p.x - dy }))
    else move((p) => ({ ...p, x: p.x - dx, y: p.y - dy }))
  }
  function pinch(e: Event) {
    e.preventDefault()
    const gesture = e as Pinch
    if (e.type === 'gesturestart') lastScale = 1
    if (e.type === 'gesturechange' && lastScale && Number.isFinite(gesture.scale) && gesture.scale > 0) {
      if (!busy()) zoom(gesture.scale / lastScale, gesture)
      lastScale = gesture.scale
    }
    if (e.type === 'gestureend') lastScale = 0
  }
  const reset = () => {
    lastScale = 0
  }
  const gestures = ['gesturestart', 'gesturechange', 'gestureend']
  drawing.addEventListener('wheel', scroll, { passive: false })
  for (const type of gestures) drawing.addEventListener(type, pinch, { passive: false })
  window.addEventListener('blur', reset)
  return () => {
    drawing.removeEventListener('wheel', scroll)
    for (const type of gestures) drawing.removeEventListener(type, pinch)
    window.removeEventListener('blur', reset)
  }
}
