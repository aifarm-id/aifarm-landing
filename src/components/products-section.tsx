import type { ReactNode } from "react"
import {
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  CalendarCheck,
  CloudSun,
  QrCode,
  ReceiptText,
  Truck,
  Users,
  Wheat,
  type LucideIcon,
} from "lucide-react"

import { AifarmGrowLogo, AifarmLogo, QurbanfestLogo } from "@/components/brand"
import { ScenePicture } from "@/components/scene-picture"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { useCommon } from "@/i18n/common"
import { useLanding } from "@/i18n/landing"
import { GOOGLE_PLAY_URL } from "@/lib/links"

type Product = {
  id: "aifarm" | "grow" | "qurbanfest"
  logo: ReactNode
  picture: string
  /** One for each point in the text. */
  icons: LucideIcon[]
  href: string
  googlePlay?: string
}

const PRODUCTS: Product[] = [
  {
    id: "aifarm",
    logo: <AifarmLogo />,
    picture: "goat",
    icons: [QrCode, Wheat, Banknote],
    href: "https://app.aifarm.id",
    googlePlay: GOOGLE_PLAY_URL,
  },
  {
    id: "grow",
    logo: <AifarmGrowLogo />,
    picture: "corn",
    icons: [CalendarCheck, CloudSun, ReceiptText],
    href: "https://grow.aifarm.id",
  },
  {
    id: "qurbanfest",
    logo: <QurbanfestLogo />,
    picture: "qurban",
    icons: [BadgeCheck, Users, Truck],
    href: "https://qurbanfest.aifarm.id",
  },
]

export function ProductsSection() {
  const common = useCommon()
  const t = useLanding().products
  const open = {
    aifarm: t.openWeb,
    grow: common.openGrow,
    qurbanfest: common.openQurbanfest,
  }

  return (
    <section
      id="products"
      className="scroll-mt-16 border-t border-border bg-muted/35"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <p className="text-sm font-medium text-primary">{t.label}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
          {t.title}
        </h2>

        <div className="mt-8 grid gap-5 lg:grid-cols-3">
          {PRODUCTS.map((product) => (
            <Card
              key={product.id}
              className="sm:max-lg:grid sm:max-lg:grid-cols-[2fr_3fr] sm:max-lg:gap-0"
            >
              <ScenePicture
                name={product.picture}
                alt={t[product.id].alt}
                className="aspect-2/1 sm:max-lg:row-span-2 sm:max-lg:aspect-auto sm:max-lg:h-full lg:aspect-16/10"
              />
              <CardContent className="flex flex-1 flex-col gap-3 sm:max-lg:py-5">
                <h3>{product.logo}</h3>
                <p className="text-base">{t[product.id].text}</p>
                <ul className="mt-1 flex flex-col gap-2.5">
                  {product.icons.map((Icon, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 text-sm text-muted-foreground"
                    >
                      <Icon
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {t[product.id].points[i]}
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter className="gap-2">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={
                    <a href={product.href} target="_blank" rel="noreferrer" />
                  }
                  className="flex-1"
                >
                  {open[product.id]}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
                {product.googlePlay && (
                  <Button
                    size="lg"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <a
                        href={product.googlePlay}
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                    className="flex-1"
                  >
                    Google Play
                    <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                  </Button>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
