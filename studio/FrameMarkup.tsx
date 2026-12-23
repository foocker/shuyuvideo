import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react'
import { bounds, boxStyle, type Area } from './boardModel'

const clamp = (n: number) => Math.max(0, Math.min(1, n))
type Point = { x: number; y: number }
export function FrameMarkup({
  video,
  value,
  change,
}: {
  video: RefObject<HTMLVideoElement | null>
  value: Area | null
  change: (box: Area | null) => void
}) {
  const [size, setSize] = useState<ReturnType<typeof bounds>>()
  const [start, setStart] = useState<Point>()
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = video.current!
    const resize = () => {
      if (el.videoWidth) setSize(bounds(el.getBoundingClientRect(), el.videoWidth, el.videoHeight))
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    el.addEventListener('loadedmetadata', resize)
    resize()
    return () => {
      observer.disconnect()
      el.removeEventListener('loadedmetadata', resize)
    }
  }, [video])
  function point(e: PointerEvent) {
    const r = container.current!.getBoundingClientRect()
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }
  }
  function move(e: PointerEvent, end = false) {
    if (!start) return
    const p = point(e)
    const rect = {
      x: Math.min(start.x, p.x),
      y: Math.min(start.y, p.y),
      w: Math.abs(start.x - p.x),
      h: Math.abs(start.y - p.y),
    }
    change(rect.w < 0.01 || rect.h < 0.01 ? null : rect)
    if (end) setStart(undefined)
  }
  return (
    <div
      ref={container}
      className="frame-markup"
      aria-label="在实际画幅内框选"
      style={size || { display: 'none' }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        setStart(point(e))
        change(null)
      }}
      onPointerMove={(e) => move(e)}
      onPointerUp={(e) => move(e, true)}
      onPointerCancel={() => setStart(undefined)}
    >
      {value ? (
        <div className="region" style={boxStyle(value)}>
          <span>
            {Math.round(value.w * 100)}% × {Math.round(value.h * 100)}%
          </span>
        </div>
      ) : (
        <div className="hint">拖动画框 · 也可以只记录时间点</div>
      )}
    </div>
  )
}
