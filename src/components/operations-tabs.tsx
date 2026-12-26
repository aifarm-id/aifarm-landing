import {
  Check,
  Droplets,
  QrCode,
  Sprout,
  ThermometerSnowflake,
  Wheat,
} from "lucide-react"

import {
  CropPlan,
  FeedToday,
  GoatRecord,
  MilkBatch,
  MilkRanking,
} from "@/components/feature-visuals"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLanding } from "@/i18n/landing"

const FEATURES = [
  { id: "herd", icon: QrCode, Visual: GoatRecord },
  { id: "feed", icon: Wheat, Visual: FeedToday },
  { id: "milking", icon: Droplets, Visual: MilkRanking },
  { id: "supply", icon: ThermometerSnowflake, Visual: MilkBatch },
  { id: "grow", icon: Sprout, Visual: CropPlan },
] as const

export function OperationsTabs() {
  const t = useLanding().features

  return (
    <section
      id="operations"
      className="mx-auto max-w-7xl scroll-mt-16 px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
    >
      <p className="text-sm font-medium text-primary">{t.label}</p>
      <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
        {t.title}
      </h2>

      <Tabs defaultValue="herd" className="mt-8 gap-6">
        <TabsList className="grid w-full grid-cols-5 gap-1 p-1 group-data-horizontal/tabs:h-auto">
          {FEATURES.map(({ id, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="min-h-10 cursor-pointer flex-col gap-1 px-1 py-2 text-xs sm:flex-row sm:gap-2 sm:px-3 sm:text-sm"
            >
              <Icon className="size-4" aria-hidden="true" />
              {t[id].tab}
            </TabsTrigger>
          ))}
        </TabsList>

        {FEATURES.map(({ id, Visual }) => (
          <TabsContent key={id} value={id}>
            <div className="grid gap-6 lg:grid-cols-12 lg:gap-10">
              <div className="flex flex-col gap-4 lg:col-span-4 lg:justify-center">
                <h3 className="text-2xl font-semibold tracking-[-0.02em] text-balance">
                  {t[id].title}
                </h3>
                <p className="text-base text-pretty text-muted-foreground">
                  {t[id].text}
                </p>
                <ul className="flex flex-col gap-2.5">
                  {t[id].points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-8 lg:min-h-96">
                <Visual />
              </div>
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  )
}
