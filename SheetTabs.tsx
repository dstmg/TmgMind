import React, { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Page } from './data'

export function SheetTabs({
  pages,
  active,
  onSelect,
}: {
  pages: Page[]
  active: string
  onSelect: (page: Page) => void
}) {
  const rail = useRef<HTMLDivElement>(null)
  const [ends, setEnds] = useState({ left: false, right: false })
  function measure() {
    const el = rail.current
    if (!el) return
    const left = el.scrollLeft > 1,
      right = el.scrollWidth > el.clientWidth + el.scrollLeft + 1
    setEnds((old) => (old.left === left && old.right === right ? old : { left, right }))
  }
  const titles = pages.map((p) => p.title).join('\n')
  useLayoutEffect(() => {
    const el = rail.current!
    const ensureVisible = () => {
      const b = el.querySelector<HTMLButtonElement>('.chosen')
      if (b) {
        const gap = b.getBoundingClientRect().left - el.getBoundingClientRect().left
        if (gap < 1) el.scrollLeft += gap - 6
        else if (gap + b.offsetWidth > el.clientWidth)
          el.scrollLeft += gap + b.offsetWidth - el.clientWidth + 6
      }
      measure()
    }
    ensureVisible()
    const ro = new ResizeObserver(ensureVisible)
    ro.observe(el)
    return () => ro.disconnect()
  }, [active, titles])
  const step = (d: number) =>
    rail.current?.scrollBy({ left: d * Math.max(100, rail.current.clientWidth * 0.72) })
  const arrows = ends.left || ends.right
  return (
    <div className="sheet29" aria-label="画布导航">
      {arrows && (
        <button title="向左滚动画布列表" disabled={!ends.left} onClick={() => step(-1)}>
          <ChevronLeft size={15} />
        </button>
      )}
      <div
        className="pages"
        ref={rail}
        onScroll={measure}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {pages.map((p, i) => {
          const title = p.title || '画布 ' + (i + 1)
          return (
            <button
              key={p.root.id}
              className={p.root.id === active ? 'chosen' : ''}
              title={title}
              aria-current={p.root.id === active ? 'page' : undefined}
              onClick={() => onSelect(p)}
            >
              {title}
            </button>
          )
        })}
      </div>
      {arrows && (
        <button title="向右滚动画布列表" disabled={!ends.right} onClick={() => step(1)}>
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  )
}
