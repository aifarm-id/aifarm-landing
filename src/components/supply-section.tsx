import { ArrowUpRight, Footprints } from "lucide-react"

import { ScenePicture } from "@/components/scene-picture"
import { Button } from "@/components/ui/button"
import { useLanding } from "@/i18n/landing"
import { whatsapp } from "@/lib/links"

/** Each step opens the 3D farm at the place its picture was taken. */
const STEPS = [
  { stop: "field", picture: "step-grow" },
  { stop: "inside", picture: "step-milk" },
  { stop: "milk", picture: "step-chill" },
  { stop: "qurban", picture: "step-sell" },
] as const

export function SupplySection() {
  const t = useLanding().supply

  return (
    <section
      id="supply"
      className="scroll-mt-16 bg-primary text-primary-foreground"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-medium">{t.label}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
              {t.title}
            </h2>
          </div>
          <Button
            size="lg"
            variant="secondary"
            nativeButton={false}
            render={
              <a href={whatsapp(t.message)} target="_blank" rel="noreferrer" />
            }
            className="self-start sm:self-auto"
          >
            {t.partner}
            <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        </div>

        <ol className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.stop}>
              <a
                href={`/explore/#${step.stop}`}
                className="group flex h-full flex-col overflow-hidden rounded-xl bg-background text-foreground focus-visible:ring-3 focus-visible:ring-primary-foreground focus-visible:outline-none"
              >
                <span className="relative block overflow-hidden">
                  <ScenePicture
                    name={step.picture}
                    alt={t[step.stop].alt}
                    className="aspect-16/10 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                  />
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-md bg-background/90 px-2 py-1 text-xs font-medium">
                    <Footprints
                      className="size-3.5 text-primary"
                      aria-hidden="true"
                    />
                    {t.see}
                  </span>
                </span>
                <span className="flex flex-col gap-1 p-3 sm:p-4">
                  <span className="text-base font-semibold">
                    {i + 1}. {t[step.stop].title}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t[step.stop].text}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
