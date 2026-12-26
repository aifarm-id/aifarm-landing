import { useRef, type PointerEvent } from "react"

const REACH = 38

/** A walking stick for thumbs. Keyboard and screen-reader users have the stops. */
export function ThumbStick({
  onMove,
}: {
  onMove: (x: number, y: number) => void
}) {
  const knob = useRef<HTMLSpanElement>(null)

  const push = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.getBoundingClientRect()
    let x = (event.clientX - box.left - box.width / 2) / REACH
    let y = (event.clientY - box.top - box.height / 2) / REACH
    const length = Math.hypot(x, y)
    if (length > 1) {
      x /= length
      y /= length
    }
    if (knob.current)
      knob.current.style.transform = `translate(${x * REACH}px, ${y * REACH}px)`
    onMove(x, -y)
  }
  const release = () => {
    if (knob.current) knob.current.style.transform = ""
    onMove(0, 0)
  }

  return (
    <div
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        push(event)
      }}
      onPointerMove={push}
      onPointerUp={release}
      onPointerCancel={release}
      className="pointer-events-auto grid size-28 shrink-0 touch-none place-items-center rounded-full border border-white/60 bg-black/25"
    >
      <span
        ref={knob}
        className="size-12 rounded-full border border-black/10 bg-white/90 shadow-md"
      />
    </div>
  )
}
