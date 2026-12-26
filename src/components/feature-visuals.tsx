import type { ReactNode } from "react"
import {
  Check,
  CloudOff,
  QrCode,
  Thermometer,
  TriangleAlert,
  Wallet,
} from "lucide-react"

import { ScenePicture } from "@/components/scene-picture"
import { Badge } from "@/components/ui/badge"
import { useLanding } from "@/i18n/landing"
import { cn } from "@/lib/utils"

/**
 * Small pictures of what each app shows. All figures are made up, and every
 * panel says so.
 */
function Panel({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  const { badge } = useLanding().examples
  return (
    <figure className="flex h-full flex-col gap-5 rounded-xl bg-card p-5 text-card-foreground ring-1 ring-foreground/10 sm:p-6">
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-base font-semibold">{title}</span>
        {note && (
          <span className="text-sm text-muted-foreground tabular-nums max-sm:order-last max-sm:w-full">
            {note}
          </span>
        )}
        <Badge variant="outline" className="ml-auto text-muted-foreground">
          {badge}
        </Badge>
      </figcaption>
      {children}
    </figure>
  )
}

/** One bar on a faint track; the value sits beside it as text. */
function Bar({ share, className }: { share: number; className?: string }) {
  return (
    <span className="block h-3 w-full rounded-r-[4px] bg-muted">
      <span
        className={cn("block h-full rounded-r-[4px] bg-primary", className)}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  )
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-800 dark:text-amber-300">
      <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
      {children}
    </span>
  )
}

function Fine({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
      {children}
    </span>
  )
}

function Relative({
  role,
  tag,
  self,
}: {
  role: string
  tag: string
  self?: boolean
}) {
  return (
    <span
      className={cn(
        "flex min-w-28 flex-col rounded-lg border border-border px-3 py-2 text-center",
        self && "border-primary bg-primary/10"
      )}
    >
      <span className="text-xs text-muted-foreground">{role}</span>
      <span className="text-sm font-medium tabular-nums">{tag}</span>
    </span>
  )
}

export function GoatRecord() {
  const t = useLanding().examples.goat
  return (
    <Panel title={t.title} note={t.note}>
      <div className="grid flex-1 gap-5 sm:grid-cols-[2fr_3fr] sm:gap-6">
        <div className="relative overflow-hidden rounded-lg">
          <ScenePicture
            name="goat"
            alt={t.alt}
            className="aspect-4/3 h-full origin-[45%_40%] scale-[1.25] object-[14%_50%] sm:absolute sm:aspect-auto"
          />
          <span className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-md bg-amber-300 px-2 py-1 text-xs font-semibold text-neutral-950">
            <QrCode className="size-4" aria-hidden="true" />
            {t.scan}
          </span>
        </div>

        <div className="flex flex-col justify-between gap-6">
          <dl className="grid grid-cols-3 gap-3">
            {t.facts.map(([name, value]) => (
              <div key={name} className="flex flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="text-base font-semibold sm:text-lg">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-1 flex-col items-center justify-center">
            <div className="grid w-full max-w-80 grid-cols-2 gap-6">
              <Relative role={t.mother} tag="AF-0107" />
              <Relative role={t.father} tag="AF-0100" />
            </div>
            <Fork />
            <Relative role={t.self} tag="AF-0142" self />
            <span className="h-7 w-px bg-foreground/30" />
            <Relative role={t.kid} tag="AF-0231" />
          </div>
        </div>
      </div>
    </Panel>
  )
}

/** Lines from two parents down to one child. */
function Fork() {
  return (
    <svg
      viewBox="0 0 100 20"
      preserveAspectRatio="none"
      className="h-7 w-1/2 max-w-43 text-foreground/30"
      aria-hidden="true"
    >
      <path
        d="M0.5 0V10H99.5V0M50 10V20"
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

const CAGES = [
  { given: 12, left: 1 },
  { given: 12, left: 4 },
  { given: 10, left: 0.5 },
  { given: 14, left: 2 },
]
const MOST_FED = Math.max(...CAGES.map((cage) => cage.given))

export function FeedToday() {
  const t = useLanding().examples.feed
  return (
    <Panel title={t.title} note={t.note}>
      <div className="flex flex-col gap-4">
        <div className="flex gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-primary" />
            {t.eaten}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="feed-left size-2.5 rounded-xs" />
            {t.leftOver}
          </span>
        </div>
        <ul className="flex flex-col gap-3.5">
          {CAGES.map((cage, i) => (
            <li
              key={i}
              className="grid grid-cols-[4.75rem_1fr_5.5rem] items-center gap-3 text-sm"
            >
              <span>
                {t.cage} {i + 1}
              </span>
              <span
                className="flex h-4 gap-0.5"
                style={{ width: `${(cage.given / MOST_FED) * 100}%` }}
              >
                <span
                  className="bg-primary"
                  style={{ flexGrow: cage.given - cage.left }}
                />
                <span
                  className="feed-left rounded-r-[4px]"
                  style={{ flexGrow: cage.left }}
                />
              </span>
              <span className="text-right text-muted-foreground tabular-nums">
                {t.left(cage.left)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <ul className="mt-auto divide-y divide-border border-t border-border">
        <li className="flex items-center justify-between gap-3 py-2.5">
          <span className="text-sm">{t.corn[0]}</span>
          <Fine>{t.corn[1]}</Fine>
        </li>
        <li className="flex items-center justify-between gap-3 py-2.5">
          <span className="text-sm">{t.salt[0]}</span>
          <Warning>{t.salt[1]}</Warning>
        </li>
        <li className="flex items-center justify-between gap-3 pt-2.5">
          <span className="text-sm">{t.vaccine[0]}</span>
          <Warning>{t.vaccine[1]}</Warning>
        </li>
      </ul>
    </Panel>
  )
}

const MILK = [
  ["AF-0185", 2.4],
  ["AF-0184", 2.2],
  ["AF-0183", 2],
  ["AF-0182", 1.8],
  ["AF-0181", 1.6],
  ["AF-0180", 1.4],
] as const

export function MilkRanking() {
  const t = useLanding().examples.milk
  return (
    <Panel title={t.title} note={t.note}>
      <ol className="flex flex-1 flex-col justify-between gap-3.5">
        {MILK.map(([tag, litres], i) => (
          <li
            key={tag}
            className="grid grid-cols-[1.25rem_4.5rem_1fr_3rem] items-center gap-3 text-sm tabular-nums"
          >
            <span className="text-muted-foreground">{i + 1}</span>
            <span className="font-medium">{tag}</span>
            <Bar share={litres / MILK[0][1]} />
            <span className="text-right font-medium">{t.litres(litres)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

const COLDEST = 0
const WARMEST = 12
const onScale = (celsius: number) =>
  `${((celsius - COLDEST) / (WARMEST - COLDEST)) * 100}%`

export function MilkBatch() {
  const t = useLanding().examples.batch
  return (
    <Panel title={t.title} note={t.note}>
      <div className="flex flex-1 flex-col justify-center">
        <div className="flex items-center gap-2 text-sm">
          <Thermometer className="size-4 text-primary" aria-hidden="true" />
          {t.temperature}
          <span className="ml-auto text-lg font-semibold">{t.now}</span>
        </div>
        <div className="relative mt-3 h-3 rounded-full bg-muted">
          <span
            className="absolute inset-y-0 bg-primary"
            style={{ left: onScale(4), right: `calc(100% - ${onScale(7)})` }}
          />
          <span
            className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-4 border-card bg-foreground"
            style={{ left: onScale(4.8) }}
          />
        </div>
        <div className="relative mt-2 h-4 text-xs text-muted-foreground">
          <span className="absolute left-0">0 °C</span>
          <span
            className="absolute -translate-x-1/2 font-medium whitespace-nowrap text-foreground"
            style={{ left: onScale(5.5) }}
          >
            {t.range}
          </span>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: onScale(10) }}
          >
            {t.alert}
          </span>
        </div>
      </div>

      <div className="grid items-center gap-5 border-t border-border pt-5 sm:grid-cols-[1fr_auto]">
        <ul className="flex flex-col gap-2.5">
          {t.tests.map(([name, value, limit]) => (
            <li
              key={name}
              className="grid grid-cols-[1rem_4rem_4rem_1fr] items-center gap-2 text-sm"
            >
              <Check className="size-4 text-primary" aria-hidden="true" />
              <span>{name}</span>
              <span className="font-medium tabular-nums">{value}</span>
              <span className="text-xs text-muted-foreground">{limit}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-4 rounded-lg bg-primary/10 px-5 py-4 sm:flex-col sm:gap-1">
          <span className="text-4xl leading-none font-semibold text-primary">
            A
          </span>
          <span className="flex flex-col text-sm sm:items-center">
            <span className="font-medium">{t.grade}</span>
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Wallet className="size-3.5" aria-hidden="true" />
              {t.paid}
            </span>
          </span>
        </div>
      </div>
    </Panel>
  )
}

const STAGES = [{ days: 14 }, { days: 41 }, { days: 20 }, { days: 25 }]
const SEASON = STAGES.reduce((sum, stage) => sum + stage.days, 0)
const TODAY = 34
/** Share of the budget spent on seed, labour and fertiliser. */
const SPENT = [0.6, 0.45, 0.92]

export function CropPlan() {
  const t = useLanding().examples.crop
  return (
    <Panel title={t.title} note={t.day(TODAY, SEASON)}>
      <div>
        <div className="relative flex gap-0.5">
          {STAGES.map((stage, i) => (
            <span
              key={i}
              className="flex flex-col gap-1.5"
              style={{ flexGrow: stage.days, flexBasis: 0 }}
            >
              <span
                className={cn(
                  "h-3",
                  i === 0 && "rounded-l-[4px]",
                  i === STAGES.length - 1 && "rounded-r-[4px]",
                  i === 0
                    ? "bg-primary/45"
                    : i === 1
                      ? "bg-primary"
                      : "bg-muted"
                )}
              />
              <span
                className={cn(
                  "text-xs",
                  i === 1
                    ? "font-medium text-foreground"
                    : "text-muted-foreground"
                )}
              >
                {t.stages[i]}
              </span>
            </span>
          ))}
          <span
            className="absolute top-1.5 size-5 -translate-1/2 rounded-full border-4 border-card bg-foreground"
            style={{ left: `${(TODAY / SEASON) * 100}%` }}
          />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium">{t.toDo}</span>
          <span className="flex items-center gap-2 text-sm text-muted-foreground line-through">
            <span className="grid size-4 shrink-0 place-items-center rounded-sm bg-primary text-primary-foreground">
              <Check className="size-3" aria-hidden="true" />
            </span>
            {t.done}
          </span>
          {t.tasks.map((task) => (
            <span key={task} className="flex items-center gap-2 text-sm">
              <span className="size-4 shrink-0 rounded-sm border border-foreground/40" />
              {task}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-sm font-medium">{t.budget}</span>
          {SPENT.map((share, i) => (
            <span
              key={i}
              className="grid grid-cols-[4.25rem_1fr_3.25rem] items-center gap-2 text-sm"
            >
              <span>{t.costs[i]}</span>
              <Bar share={share} />
              <span className="inline-flex items-center justify-end gap-1 tabular-nums">
                {share >= 0.9 && (
                  <TriangleAlert
                    className="size-3.5 text-amber-700 dark:text-amber-300"
                    aria-label={t.almostSpent}
                  />
                )}
                {Math.round(share * 100)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      <p className="mt-auto flex items-center gap-2 rounded-lg bg-muted px-3 py-2.5 text-sm">
        <CloudOff className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {t.offline}
      </p>
    </Panel>
  )
}
