import { cn } from "@/lib/utils"

/** A still from the 3D farm, by day or by evening to match the theme. */
export function ScenePicture({
  name,
  alt,
  className,
}: {
  name: string
  alt: string
  className?: string
}) {
  const shared = {
    alt,
    width: 880,
    height: 560,
    loading: "lazy",
    decoding: "async",
  } as const
  const fit = "w-full object-cover"
  return (
    <>
      <img
        {...shared}
        src={`/scene/${name}-morning.webp`}
        className={cn(fit, "dark:hidden", className)}
      />
      <img
        {...shared}
        src={`/scene/${name}-dusk.webp`}
        className={cn(fit, "hidden dark:block", className)}
      />
    </>
  )
}
