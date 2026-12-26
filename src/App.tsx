import {
  ArrowUpRight,
  Footprints,
  Globe,
  Mail,
  MapPin,
  Smartphone,
} from "lucide-react"

import {
  AifarmGrowLogo,
  AifarmLogo,
  QurbanfestLogo,
  WhatsAppIcon,
} from "@/components/brand"
import { FarmingSceneLoader } from "@/components/farming-scene-loader"
import { Footer } from "@/components/footer"
import { usePageMeta } from "@/components/language-provider"
import { OperationsTabs } from "@/components/operations-tabs"
import { PressSection } from "@/components/press-section"
import { PricingSection } from "@/components/pricing-section"
import { ProductsSection } from "@/components/products-section"
import { RecognitionStrip } from "@/components/recognition-strip"
import { SiteHeader } from "@/components/site-header"
import { SupplySection } from "@/components/supply-section"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { useCommon } from "@/i18n/common"
import { useLanding } from "@/i18n/landing"
import { GOOGLE_PLAY_URL, whatsapp } from "@/lib/links"

const HERO_LOGO = "gap-1.5 whitespace-nowrap max-sm:[&>span]:text-sm sm:gap-2"
const HERO_LINKS = [
  {
    id: "aifarm",
    href: "https://app.aifarm.id",
    logo: <AifarmLogo markClassName="size-4 sm:size-5" className={HERO_LOGO} />,
  },
  {
    id: "grow",
    href: "https://grow.aifarm.id",
    logo: (
      <AifarmGrowLogo markClassName="size-4 sm:size-5" className={HERO_LOGO} />
    ),
  },
  {
    id: "qurbanfest",
    href: "https://qurbanfest.aifarm.id",
    logo: (
      <QurbanfestLogo markClassName="size-4 sm:size-5" className={HERO_LOGO} />
    ),
  },
] as const

export function App() {
  const common = useCommon()
  const { meta, hero, contact } = useLanding()
  usePageMeta(meta)

  return (
    <div id="top" className="min-h-screen overflow-x-clip bg-background">
      <SiteHeader />

      <main>
        {/* Full-Bleed 3D Farming Hero */}
        <section className="relative isolate overflow-hidden border-b border-border bg-muted/40">
          <div className="pointer-events-none absolute inset-0 -z-10">
            <FarmingSceneLoader />
          </div>
          <div
            aria-hidden="true"
            className="hero-veil pointer-events-none absolute inset-0 -z-10"
          />

          <div className="mx-auto max-w-7xl px-4 pt-20 pb-96 sm:px-6 lg:px-8 lg:py-28">
            <div className="flex max-w-xl flex-col gap-6">
              <h1 className="text-4xl leading-[1.06] font-semibold tracking-[-0.035em] text-balance text-foreground sm:text-5xl lg:text-[3.5rem]">
                {hero.title}
              </h1>

              <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                {hero.text}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={
                    <a
                      href="https://app.aifarm.id"
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="h-11 px-5"
                >
                  {hero.start}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href={whatsapp(hero.message)}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="h-11 px-5 text-foreground"
                >
                  <WhatsAppIcon
                    data-icon="inline-start"
                    className="text-[#16a34a] dark:text-[#25D366]"
                  />
                  {common.chat}
                </Button>
              </div>

              <div className="mt-4 flex max-w-lg justify-between gap-3 border-t border-border/80 pt-6 sm:grid sm:grid-cols-3 sm:gap-6">
                {HERO_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    target="_blank"
                    rel="noreferrer"
                    className="flex flex-col gap-1 rounded-md py-1 transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {link.logo}
                    <span className="text-xs text-muted-foreground sm:text-sm">
                      {hero[link.id]}
                    </span>
                  </a>
                ))}
              </div>
            </div>
          </div>

          <div className="absolute inset-x-0 bottom-4 lg:bottom-6">
            <div className="mx-auto flex max-w-7xl px-4 sm:px-6 lg:justify-end lg:px-8">
              <Button
                size="lg"
                variant="outline"
                nativeButton={false}
                render={<a href="/explore/" />}
                className="h-11 bg-background px-5 text-foreground shadow-md dark:bg-background dark:hover:bg-muted"
              >
                <Footprints
                  data-icon="inline-start"
                  className="text-primary"
                  aria-hidden="true"
                />
                {hero.explore}
              </Button>
            </div>
          </div>
        </section>

        {/* Who backs Aifarm, and what the press wrote */}
        <RecognitionStrip />
        <PressSection />

        <ProductsSection />
        <OperationsTabs />
        <SupplySection />
        <PricingSection />

        <Separator />

        {/* Direct Contact & Yogyakarta HQ */}
        <section
          id="contact"
          className="mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6 lg:px-8 lg:py-24"
        >
          <Card className="gap-0 overflow-hidden py-0">
            <div className="grid lg:grid-cols-12">
              <div className="flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-7">
                <div className="flex flex-col gap-3">
                  <p className="text-sm font-medium text-primary">
                    {contact.label}
                  </p>
                  <h2 className="text-3xl font-semibold tracking-[-0.025em] text-balance">
                    {contact.title}
                  </h2>
                  <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {contact.text}
                  </p>
                </div>

                <div className="flex items-start gap-2.5 text-sm text-muted-foreground">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <address className="not-italic">
                    <strong className="block font-medium text-foreground">
                      PT Aifarm Teknologi Agrikultur
                    </strong>
                    Mayungan B6 RT.07 Salakan, Potorono, Banguntapan, Bantul,
                    D.I. Yogyakarta, Indonesia 55196
                  </address>
                </div>
              </div>

              <div className="flex flex-col justify-center gap-3 border-t border-border bg-muted/40 p-6 sm:p-8 lg:col-span-5 lg:border-t-0 lg:border-l">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={
                    <a
                      href="https://wa.me/6282323294488"
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="h-11 justify-between px-4"
                >
                  <span className="inline-flex items-center gap-2">
                    <WhatsAppIcon />
                    WhatsApp · +62 823-2329-4488
                  </span>
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>

                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<a href="mailto:admin@aifarm.id" />}
                  className="h-11 justify-between px-4"
                >
                  <span className="inline-flex items-center gap-2">
                    <Mail aria-hidden="true" />
                    Email · admin@aifarm.id
                  </span>
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>

                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href={GOOGLE_PLAY_URL}
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="h-11 justify-between px-4"
                >
                  <span className="inline-flex items-center gap-2">
                    <Smartphone aria-hidden="true" />
                    Google Play · {contact.android}
                  </span>
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>

                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href="https://app.aifarm.id"
                      target="_blank"
                      rel="noreferrer"
                    />
                  }
                  className="h-11 justify-between px-4"
                >
                  <span className="inline-flex items-center gap-2">
                    <Globe aria-hidden="true" />
                    {contact.web} · app.aifarm.id
                  </span>
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            </div>
          </Card>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default App
