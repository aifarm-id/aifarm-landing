import { useEffect, useRef } from "react"

import { FarmPicture } from "@/components/farm-picture"
import { useTheme } from "@/components/theme-provider"
import type { Breeze } from "@/lib/breeze"

/** Leave the picture still for visitors who prefer less motion or less data. */
function wantsMotion() {
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection
  return (
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !connection?.saveData &&
    "WebGL2RenderingContext" in window
  )
}

/** Settles once the browser reports that something is on screen. */
const firstPaint = () =>
  new Promise<void>((resolve) => {
    // Safari before 14.1 and hidden tabs never report one.
    setTimeout(resolve, 3000)
    if (typeof PerformanceObserver === "undefined") return
    const observer = new PerformanceObserver((list) => {
      if (!list.getEntriesByName("first-contentful-paint").length) return
      observer.disconnect()
      resolve()
    })
    observer.observe({ type: "paint", buffered: true })
  })

const pageLoad = () =>
  new Promise<void>((resolve) => {
    if (document.readyState === "complete") resolve()
    else window.addEventListener("load", () => resolve(), { once: true })
  })

const idle = () =>
  new Promise<void>((resolve) => {
    if ("requestIdleCallback" in window)
      requestIdleCallback(() => resolve(), { timeout: 1200 })
    else setTimeout(resolve, 200)
  })

export function FarmingSceneLoader() {
  const { theme } = useTheme()
  const hostRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)

  // The picture is the hero. The breeze is a few kilobytes that come after.
  useEffect(() => {
    const host = hostRef.current
    const image = imageRef.current
    if (!host || !image || !wantsMotion()) return
    const abort = new AbortController()
    let breeze: Breeze | null = null
    const refresh = () => breeze?.show()
    image.addEventListener("load", refresh, { signal: abort.signal })
    const start = async () => {
      await Promise.all([pageLoad(), firstPaint()])
      await idle()
      if (abort.signal.aborted) return
      const { createBreeze } = await import("@/lib/breeze")
      const made = await createBreeze(host, image, abort.signal)
      if (abort.signal.aborted) made?.dispose()
      else breeze = made
      refresh()
    }
    start().catch((error: unknown) => {
      console.warn("The farm picture stays still.", error)
    })
    return () => {
      abort.abort()
      breeze?.dispose()
    }
  }, [])

  return (
    <div aria-hidden="true" className="relative h-full w-full">
      <div
        ref={hostRef}
        className="absolute inset-x-0 bottom-0 h-100 overflow-hidden lg:h-full"
      >
        <FarmPicture
          ref={imageRef}
          dark={theme === "dark"}
          className="absolute inset-0 size-full"
        />
      </div>
    </div>
  )
}
