import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  ArrowLeft,
  ArrowUpRight,
  CircleHelp,
  DoorOpen,
  Maximize,
  Minimize,
  PawPrint,
  QrCode,
  Signpost,
  Sprout,
  Store,
  ThermometerSnowflake,
  Warehouse,
  X,
} from "lucide-react"

import { AifarmLogo } from "@/components/brand"
import { FarmPicture } from "@/components/farm-picture"
import { usePageMeta } from "@/components/language-provider"
import { LanguageSwitch } from "@/components/language-switch"
import { ModeToggle } from "@/components/mode-toggle"
import { useTheme } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useCommon } from "@/i18n/common"
import { useExplore } from "@/i18n/explore"
import { whatsapp } from "@/lib/links"
import { cn } from "@/lib/utils"
import type { FarmWalk } from "./engine"
import { STOPS, type AnimalRecord, type StopId } from "./stops"
import { ThumbStick } from "./thumb-stick"

const ICONS = {
  herd: QrCode,
  field: Sprout,
  milk: ThermometerSnowflake,
  barn: Warehouse,
  inside: DoorOpen,
  qurban: Store,
  lane: Signpost,
} as const

type Status = "loading" | "ready" | "unsupported"

const canRun = () => "WebGL2RenderingContext" in window
const prefersCalm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches
/** Not on iPhones, where only videos may fill the screen. */
const canFill = () => document.fullscreenEnabled
const toggleFull = () => {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen({ navigationUI: "hide" })
  change.catch((error: unknown) => {
    console.warn("Full screen was refused.", error)
  })
}
const hasTouch = () => window.matchMedia("(pointer: coarse)").matches

/** `/explore/#milk` opens at the milk tank. */
const startStop = () =>
  STOPS.find((stop) => `#${stop.id}` === window.location.hash)?.id ?? null

/** Panels sit on the picture, so they stay solid enough to read over anything. */
const PANEL =
  "rounded-xl border border-border bg-background/92 text-foreground shadow-lg backdrop-blur-md"

export function ExplorePage() {
  const t = useExplore()
  usePageMeta(t.meta)
  const { signs } = t
  const signsRef = useRef(signs)
  const { theme } = useTheme()
  const dark = theme === "dark"
  const darkRef = useRef(dark)
  const hostRef = useRef<HTMLDivElement>(null)
  const walkRef = useRef<FarmWalk | null>(null)
  const [markers] = useState(() => new Map<StopId, HTMLElement>())
  const [status, setStatus] = useState<Status>(() =>
    canRun() ? "loading" : "unsupported"
  )
  const [progress, setProgress] = useState(0)
  const [near, setNear] = useState<StopId | null>(null)
  const [closed, setClosed] = useState<StopId | null>(null)
  const [record, setRecord] = useState<AnimalRecord | "cat" | null>(null)
  const [help, setHelp] = useState(true)
  const [touch] = useState(hasTouch)
  const [full, setFull] = useState(() => document.fullscreenElement !== null)

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement !== null)
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "KeyF" || event.repeat || !canFill()) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      toggleFull()
    }
    document.addEventListener("fullscreenchange", onChange)
    window.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("fullscreenchange", onChange)
      window.removeEventListener("keydown", onKey)
    }
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !canRun()) return
    const abort = new AbortController()
    // The picture and the controls show at once; the farm itself follows.
    import("./engine")
      .then(({ createFarmWalk }) =>
        createFarmWalk(
          {
            host,
            markers,
            dark: darkRef.current,
            signs: signsRef.current,
            calm: prefersCalm(),
            start: startStop(),
            onProgress: setProgress,
            onReady: () => setStatus("ready"),
            onStop: (id) => {
              setNear(id)
              setClosed(null)
              setRecord(null)
            },
            onRecord: setRecord,
            onCat: () => setRecord("cat"),
            onMoved: () => setHelp(false),
          },
          abort.signal
        )
      )
      .then((walk) => {
        if (abort.signal.aborted) {
          walk?.dispose()
          return
        }
        walkRef.current = walk
        walk?.setDark(darkRef.current)
        walk?.setSigns(signsRef.current)
      })
      .catch((error: unknown) => {
        console.warn("The 3D farm is unavailable.", error)
        if (!abort.signal.aborted) setStatus("unsupported")
      })
    return () => {
      abort.abort()
      walkRef.current?.dispose()
      walkRef.current = null
    }
  }, [markers])

  useEffect(() => {
    darkRef.current = dark
    walkRef.current?.setDark(dark)
  }, [dark])

  useEffect(() => {
    signsRef.current = signs
    walkRef.current?.setSigns(signs)
  }, [signs])

  // On phones the row of stops scrolls; keep the current one in sight.
  const navRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = navRef.current
    const here = nav?.querySelector<HTMLElement>("[aria-current]")
    if (!nav || !here) return
    const middle = here.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2
    nav.scrollTo({ left: middle, behavior: prefersCalm() ? "auto" : "smooth" })
  }, [near])

  const visit = (id: StopId) => {
    setRecord(null)
    setClosed(null)
    walkRef.current?.visit(id)
  }

  const ready = status === "ready"
  const stop = STOPS.find((one) => one.id === near && one.id !== closed)
  const words = stop && t.stops[stop.id]

  return (
    <div
      data-farm-explorer
      data-ready={ready}
      className="fixed inset-0 overflow-hidden bg-muted select-none"
    >
      <h1 className="sr-only">{t.heading}</h1>

      <FarmPicture dark={dark} className="absolute inset-0 size-full" />
      <div
        ref={hostRef}
        className={cn(
          "absolute inset-0 transition-opacity duration-1000",
          ready ? "opacity-100" : "opacity-0"
        )}
      />

      {/* Labels floating over each stop; the engine moves them every frame. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {STOPS.map(({ id }) => {
          const Icon = ICONS[id]
          return (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              ref={(element) => {
                if (element) markers.set(id, element)
                else markers.delete(id)
              }}
              onClick={() => visit(id)}
              className="pointer-events-auto invisible absolute top-0 left-0 flex cursor-pointer flex-col items-center opacity-0 transition-[opacity,visibility] duration-200 will-change-transform data-shown:visible data-shown:opacity-100"
            >
              <span className="flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background/92 px-3 text-sm font-medium whitespace-nowrap text-foreground shadow-md hover:bg-background max-sm:gap-1 max-sm:px-2 max-sm:text-[0.8rem]">
                <Icon className="size-4 text-primary" />
                {t.stops[id].label}
              </span>
              <span className="h-5 w-0.5 bg-background/90 shadow-sm" />
            </button>
          )
        })}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 p-3 sm:p-5">
        <a
          href="/"
          className={cn(
            PANEL,
            "pointer-events-auto flex h-11 items-center gap-2.5 pr-4 pl-3 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          )}
        >
          <ArrowLeft
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="sr-only">{t.back}</span>
          <AifarmLogo
            markClassName="size-5"
            className="[&>span]:text-base max-[22rem]:[&>span]:hidden"
          />
        </a>
        <div className={cn(PANEL, "pointer-events-auto flex items-center p-1")}>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label={t.showControls}
            aria-expanded={help}
            onClick={() => setHelp((open) => !open)}
          >
            <CircleHelp aria-hidden="true" />
          </Button>
          {canFill() && (
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              aria-label={full ? t.leaveFullScreen : t.fullScreen}
              onClick={toggleFull}
            >
              {full ? (
                <Minimize aria-hidden="true" />
              ) : (
                <Maximize aria-hidden="true" />
              )}
            </Button>
          )}
          <LanguageSwitch />
          <ModeToggle />
        </div>
      </header>

      {ready && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 p-3 sm:p-5">
          <div className="flex flex-col-reverse items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div aria-live="polite" className="w-full sm:w-88">
              {record === "cat" ? (
                <CatCard
                  onCall={() => {
                    setRecord(null)
                    setClosed(near)
                    walkRef.current?.callCat()
                  }}
                  onClose={() => setRecord(null)}
                />
              ) : record ? (
                <RecordCard record={record} onClose={() => setRecord(null)} />
              ) : (
                stop &&
                words && (
                  <InfoCard
                    title={words.title}
                    onClose={() => setClosed(stop.id)}
                    action={{
                      label: words.action,
                      href: stop.href ?? whatsapp(t.message),
                    }}
                    next={words.next}
                    onNext={() => stop.next && visit(stop.next)}
                  >
                    <p className="text-sm leading-relaxed text-foreground/80">
                      {words.text}
                    </p>
                    {words.points.length > 0 && (
                      <ul className="hidden flex-col gap-1.5 text-sm sm:flex">
                        {words.points.map((point) => (
                          <li key={point} className="flex gap-2">
                            <span
                              aria-hidden="true"
                              className="mt-2 size-1 shrink-0 rounded-full bg-primary"
                            />
                            {point}
                          </li>
                        ))}
                      </ul>
                    )}
                  </InfoCard>
                )
              )}
            </div>
            <div className="flex w-full items-end justify-between gap-3 sm:w-auto">
              {touch && (
                <ThumbStick
                  onMove={(x, y) => walkRef.current?.setStick(x, y)}
                />
              )}
              {help && <Controls touch={touch} />}
            </div>
          </div>

          <nav
            ref={navRef}
            aria-label={t.places}
            className={cn(
              PANEL,
              "pointer-events-auto max-w-full [scrollbar-width:none] self-center overflow-x-auto p-1"
            )}
          >
            <ul className="flex gap-1">
              {STOPS.map(({ id }) => {
                const Icon = ICONS[id]
                const here = id === near
                return (
                  <li key={id}>
                    <Button
                      type="button"
                      variant={here ? "default" : "ghost"}
                      aria-current={here ? "location" : undefined}
                      onClick={() => visit(id)}
                      className="h-10 px-3"
                    >
                      <Icon data-icon="inline-start" aria-hidden="true" />
                      {t.stops[id].label}
                    </Button>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      )}

      {!ready && (
        <div className="absolute inset-x-0 bottom-0 flex justify-center p-5 sm:p-8">
          <div className={cn(PANEL, "w-full max-w-sm p-5")}>
            {status === "loading" ? (
              <>
                <p className="text-sm font-medium" id="farm-progress">
                  {t.loading}
                </p>
                <div
                  role="progressbar"
                  aria-labelledby="farm-progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress * 100)}
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full origin-left rounded-full bg-primary transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.max(0.04, progress)})` }}
                  />
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-medium">{t.unsupported.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {t.unsupported.text}
                </p>
                <Button
                  size="lg"
                  nativeButton={false}
                  render={<a href="/" />}
                  className="mt-4 h-11 px-4"
                >
                  {t.backButton}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function InfoCard({
  title,
  badge,
  action,
  next,
  onNext,
  onClose,
  children,
}: {
  title: string
  badge?: string
  action?: { label: string; href: string }
  /** Somewhere on the farm this card leads on to. */
  next?: string
  onNext?: () => void
  onClose: () => void
  children: ReactNode
}) {
  const common = useCommon()
  return (
    <section
      className={cn(
        PANEL,
        "pointer-events-auto flex animate-in flex-col gap-3 bg-background/78 p-4 duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none sm:p-5"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col items-start gap-1.5">
          {badge && <Badge variant="secondary">{badge}</Badge>}
          <h2 className="text-lg leading-snug font-semibold tracking-[-0.015em]">
            {title}
          </h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          aria-label={common.close}
          onClick={onClose}
          className="-mt-1.5 -mr-1.5"
        >
          <X aria-hidden="true" />
        </Button>
      </div>
      {children}
      {(action || next) && (
        <div className="flex flex-wrap gap-2">
          {next && (
            <Button
              type="button"
              size="lg"
              onClick={onNext}
              className="h-10 px-4"
            >
              <DoorOpen data-icon="inline-start" aria-hidden="true" />
              {next}
            </Button>
          )}
          {action && (
            <Button
              size="lg"
              variant={next ? "outline" : "default"}
              nativeButton={false}
              render={<a href={action.href} target="_blank" rel="noreferrer" />}
              className="h-10 px-4"
            >
              {action.label}
              <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

/** What scanning an ear tag brings up. The animals are made up, and say so. */
function RecordCard({
  record,
  onClose,
}: {
  record: AnimalRecord
  onClose: () => void
}) {
  const common = useCommon()
  const t = useExplore().record
  const forSale = record.tag.startsWith("QF")
  const rows: [string, string][] = [
    [t.breed, t.breeds[record.breed]],
    [t.sex, t.sexes[record.sex]],
    [t.age, t.ageOf(record.age)],
    [t.weight, `${record.kilos} kg`],
    t.note(record.note),
  ]
  return (
    <InfoCard
      title={`${t.species[record.species]} ${record.tag}`}
      badge={t.badge}
      onClose={onClose}
      action={
        forSale
          ? {
              label: common.openQurbanfest,
              href: "https://qurbanfest.aifarm.id",
            }
          : { label: common.openAifarm, href: "https://app.aifarm.id" }
      }
    >
      <Facts rows={rows} />
    </InfoCard>
  )
}

function Facts({ rows }: { rows: [label: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-foreground/80">{label}</dt>
          <dd className="text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The one animal on the farm without a record. */
function CatCard({
  onCall,
  onClose,
}: {
  onCall: () => void
  onClose: () => void
}) {
  const t = useExplore().cat
  return (
    <InfoCard title={t.title} onClose={onClose}>
      <Facts rows={t.facts} />
      <Button
        type="button"
        size="lg"
        onClick={onCall}
        className="h-10 self-start px-4"
      >
        <PawPrint data-icon="inline-start" aria-hidden="true" />
        {t.call}
      </Button>
    </InfoCard>
  )
}

function Controls({ touch }: { touch: boolean }) {
  const t = useExplore().controls
  const rows = touch
    ? t.touch
    : [...t.mouse, ...(canFill() ? [[t.fullScreen, "F"]] : [])]
  return (
    <dl
      className={cn(
        PANEL,
        "grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 p-4 text-sm"
      )}
    >
      {rows.map(([name, how]) => (
        <div key={name} className="contents">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="font-medium">{how}</dd>
        </div>
      ))}
    </dl>
  )
}
