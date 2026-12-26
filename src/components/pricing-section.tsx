import { useState } from "react"
import { ArrowUpRight, Check, Gauge, Milk, QrCode } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useLanding } from "@/i18n/landing"
import { whatsapp } from "@/lib/links"
import { cn } from "@/lib/utils"

type Plan = {
  slug: "starter" | "pro" | "enterprise"
  name: string
  /** Left out for the free plan. */
  price?: { monthly: string; annual: string; annualByMonth: string }
  highlighted?: boolean
}

const SOFTWARE_PLANS: Plan[] = [
  { slug: "starter", name: "Starter" },
  {
    slug: "pro",
    name: "Pro",
    price: {
      monthly: "Rp 62.500",
      annual: "Rp 600.000",
      annualByMonth: "Rp 50.000",
    },
    highlighted: true,
  },
  {
    slug: "enterprise",
    name: "Enterprise",
    price: {
      monthly: "Rp 104.167",
      annual: "Rp 1.000.000",
      annualByMonth: "Rp 83.333",
    },
  },
]

const ADDONS = [
  { id: "tag", icon: QrCode },
  { id: "sensor", icon: Gauge },
  { id: "milk", icon: Milk },
] as const

export function PricingSection() {
  const [cycle, setCycle] = useState<"monthly" | "annual">("annual")
  const annual = cycle === "annual"
  const t = useLanding().pricing

  return (
    <section
      id="pricing"
      className="mx-auto max-w-7xl scroll-mt-16 px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
    >
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div className="max-w-xl">
          <p className="text-sm font-medium text-primary">{t.label}</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
            {t.title}
          </h2>
        </div>

        <ToggleGroup
          variant="outline"
          spacing={0}
          value={[cycle]}
          onValueChange={(values) => {
            const next = values[0]
            if (next === "monthly" || next === "annual") setCycle(next)
          }}
          aria-label={t.cycle}
          className="self-start md:self-auto"
        >
          <ToggleGroupItem
            value="monthly"
            className="min-h-10 cursor-pointer px-4 text-sm"
          >
            {t.monthly}
          </ToggleGroupItem>
          <ToggleGroupItem
            value="annual"
            className="min-h-10 cursor-pointer px-4 text-sm"
          >
            {t.annual}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        {SOFTWARE_PLANS.map((plan) => {
          const { price } = plan
          const { limits, features, action } = t[plan.slug]
          const href =
            plan.slug === "enterprise"
              ? whatsapp(t.enterprise.message)
              : "https://app.aifarm.id"

          return (
            <Card
              key={plan.slug}
              className={cn(
                "flex flex-col justify-between",
                plan.highlighted && "ring-2 ring-primary"
              )}
            >
              <CardHeader>
                <CardTitle className="text-xl">{plan.name}</CardTitle>
                <CardDescription>{limits}</CardDescription>
                {plan.highlighted && (
                  <CardAction>
                    <Badge>{t.recommended}</Badge>
                  </CardAction>
                )}
              </CardHeader>

              <CardContent className="flex flex-1 flex-col gap-5">
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-semibold tracking-[-0.03em] text-foreground">
                      {price ? price[cycle] : t.free}
                    </span>
                    {price && (
                      <span className="text-sm text-muted-foreground">
                        {annual ? t.perYear : t.perMonth}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 min-h-5 text-xs text-muted-foreground">
                    {annual && price && t.billedYearly(price.annualByMonth)}
                  </p>
                </div>

                <Separator />

                <ul className="flex flex-col gap-2.5">
                  {features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground"
                    >
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>

              <CardFooter>
                <Button
                  size="lg"
                  variant={plan.highlighted ? "default" : "outline"}
                  nativeButton={false}
                  render={<a href={href} target="_blank" rel="noreferrer" />}
                  className="w-full"
                >
                  {action}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      <h3 className="mt-12 text-xl font-semibold tracking-[-0.015em]">
        {t.addOns}
      </h3>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {ADDONS.map(({ id, icon: Icon }) => (
          <li
            key={id}
            className="flex gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Icon className="size-6" aria-hidden="true" />
            </span>
            <span className="flex flex-col items-start gap-1">
              <span className="text-base font-medium">{t[id].name}</span>
              <span className="text-sm text-muted-foreground">
                {t[id].detail}
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
                {t[id].price !== t[id].action && (
                  <span className="font-medium">{t[id].price}</span>
                )}
                <Button
                  variant="link"
                  nativeButton={false}
                  render={
                    <a
                      href={whatsapp(t[id].message)}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="px-0"
                >
                  {t[id].action}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
