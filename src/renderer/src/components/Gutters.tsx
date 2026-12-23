import { useLayoutEffect, useState, type RefObject } from 'react'

type Axis = 'cols' | 'rows'

interface Handle {
  axis: Axis
  /** Boundary index: between track i and i + 1. */
  index: number
  /** Center of the gap, in px from the container's content origin. */
  pos: number
}

interface Props {
  containerRef: RefObject<HTMLDivElement | null>
  cols: number
  rows: number
  /** Rows have a fixed height and scroll, so they are not resizable. */
  fixedRows: boolean
  /** Changes whenever the cards may have moved, to re-measure. */
  version: string
  onResize: (axis: Axis, sizes: number[]) => void
  onReset: (axis: Axis) => void
}

const MIN_PX = { cols: 160, rows: 110 }

function visiblePanes(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(':scope > .terminal-pane:not(.off)'))
}

/** The track sizes in px, measured from the cards themselves. */
function measure(container: HTMLElement, axis: Axis, cols: number, rows: number): DOMRect[] {
  const panes = visiblePanes(container)
  if (axis === 'cols') return panes.slice(0, cols).map((p) => p.getBoundingClientRect())
  const firsts: DOMRect[] = []
  for (let r = 0; r < rows; r++) {
    const p = panes[r * cols]
    if (p) firsts.push(p.getBoundingClientRect())
  }
  return firsts
}

/** Drag handles in the gaps between cards, to resize columns and rows. */
export default function Gutters({ containerRef, cols, rows, fixedRows, version, onResize, onReset }: Props) {
  const [handles, setHandles] = useState<Handle[]>([])
  const [extent, setExtent] = useState({ w: 0, h: 0 })

  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container) return
    const update = (): void => {
      const box = container.getBoundingClientRect()
      const next: Handle[] = []
      const colRects = measure(container, 'cols', cols, rows)
      for (let i = 0; i < colRects.length - 1; i++) {
        const pos = (colRects[i].right + colRects[i + 1].left) / 2 - box.left + container.scrollLeft
        next.push({ axis: 'cols', index: i, pos })
      }
      if (!fixedRows) {
        const rowRects = measure(container, 'rows', cols, rows)
        for (let i = 0; i < rowRects.length - 1; i++) {
          const pos = (rowRects[i].bottom + rowRects[i + 1].top) / 2 - box.top + container.scrollTop
          next.push({ axis: 'rows', index: i, pos })
        }
      }
      setHandles(next)
      setExtent({ w: container.scrollWidth, h: container.scrollHeight })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(container)
    return () => ro.disconnect()
  }, [containerRef, cols, rows, fixedRows, version])

  const startDrag = (e: React.PointerEvent, h: Handle): void => {
    const container = containerRef.current
    if (!container) return
    e.preventDefault()
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const startPx = measure(container, h.axis, cols, rows).map((r) =>
      h.axis === 'cols' ? r.width : r.height
    )
    const start = h.axis === 'cols' ? e.clientX : e.clientY
    document.body.classList.add(h.axis === 'cols' ? 'resizing-cols' : 'resizing-rows')

    const onMove = (ev: PointerEvent): void => {
      const delta = (h.axis === 'cols' ? ev.clientX : ev.clientY) - start
      const pair = startPx[h.index] + startPx[h.index + 1]
      const min = MIN_PX[h.axis]
      const a = Math.min(Math.max(startPx[h.index] + delta, min), pair - min)
      const sizes = [...startPx]
      sizes[h.index] = a
      sizes[h.index + 1] = pair - a
      const avg = sizes.reduce((s, v) => s + v, 0) / sizes.length
      onResize(h.axis, sizes.map((v) => Math.round((v / avg) * 1000) / 1000))
    }
    const onUp = (): void => {
      target.removeEventListener('pointermove', onMove)
      target.removeEventListener('pointerup', onUp)
      target.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('resizing-cols', 'resizing-rows')
    }
    target.addEventListener('pointermove', onMove)
    target.addEventListener('pointerup', onUp)
    target.addEventListener('pointercancel', onUp)
  }

  return (
    <>
      {handles.map((h) => (
        <div
          key={h.axis + h.index}
          className={'gutter gutter-' + h.axis}
          style={
            h.axis === 'cols'
              ? { left: h.pos, top: 0, height: extent.h }
              : { top: h.pos, left: 0, width: extent.w }
          }
          title="Drag to resize, double-click to reset"
          onPointerDown={(e) => startDrag(e, h)}
          onDoubleClick={() => onReset(h.axis)}
        />
      ))}
    </>
  )
}
