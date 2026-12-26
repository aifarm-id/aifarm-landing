import type { Ref } from "react"

import { cn } from "@/lib/utils"

/**
 * The farm as a picture, rendered from the walk-around page's own 3D scene.
 * Phones get a crop around the herd instead of a scaled-down panorama.
 */
export function FarmPicture({
  dark,
  className,
  ref,
}: {
  dark: boolean
  className?: string
  ref?: Ref<HTMLImageElement>
}) {
  const still = `/scene/farm-${dark ? "dusk" : "morning"}`
  const wide = "(min-width: 30rem)"
  return (
    <picture>
      <source media={wide} type="image/avif" srcSet={`${still}.avif`} />
      <source media={wide} srcSet={`${still}.webp`} />
      <source type="image/avif" srcSet={`${still}-small.avif`} />
      <img
        ref={ref}
        src={`${still}-small.webp`}
        alt=""
        fetchPriority="high"
        className={cn(
          "object-cover object-[68%_50%] min-[30rem]:object-[71%_50%]",
          className
        )}
      />
    </picture>
  )
}
