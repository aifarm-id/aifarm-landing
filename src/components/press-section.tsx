import { ArrowUpRight, Play } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useLanding } from "@/i18n/landing"

const LEAD_LINKS = [
  {
    id: "telkomsel",
    href: "https://www.telkomsel.com/about-us/blogs/aifarm-raih-best-best-di-9th-nextdev-smartcoop-jadi-runner-inovasi-digital-untuk",
  },
  {
    id: "nextdev",
    href: "https://nextdev.co.id/revolusi-peternakan-dengan-teknologi-aifarm-menjadi-best-of-the-best-startup-di-9th-nextdev/",
  },
  {
    id: "europe",
    href: "https://nextdev.co.id/benchmarking-winner-9th-nextdev-aifarm-dan-smartcoop-menjelajah-tren-teknologi-eropa/",
  },
] as const

const ARTICLES = [
  {
    id: "kumparan",
    source: "KumparanTECH",
    image: "/press/aifarm-dairy-booth.webp",
    href: "https://kumparan.com/kumparantech/aifarm-jadi-startup-terbaik-di-telkomsel-nextdev-summit-2024-22l5rDCA7Tv",
  },
  {
    id: "radar",
    source: "Radar Purworejo, Jawa Pos",
    image: "/press/aifarm-mobile-app.webp",
    href: "https://radarpurworejo.jawapos.com/jogjakarta/2309050012/aifarm-manajemen-pendataan-ternak-berbasis-aplikasi",
  },
  {
    id: "ugm",
    source: "Universitas Gadjah Mada",
    image: "/press/ugm-livestock.webp",
    href: "https://ugm.ac.id/id/berita/tingkatkan-produksi-daging-dan-susu-nasional-teknologi-inseminasi-buatan-dan-transfer-embrio-perlu-digalakkan/",
  },
  {
    id: "rbtv",
    source: "RBTV Jogja, Startup Klinik",
    image: "/press/rbtv-startup-klinik.webp",
    href: "https://www.youtube.com/watch?v=FARKHnwTtcw",
  },
] as const

export function PressSection() {
  const t = useLanding().press

  return (
    <section
      id="press"
      className="mx-auto max-w-7xl scroll-mt-16 px-4 py-14 sm:px-6 lg:px-8 lg:py-16"
    >
      <p className="text-sm font-medium text-primary">{t.label}</p>
      <h2 className="mt-2 max-w-3xl text-3xl font-semibold tracking-[-0.025em] text-balance sm:text-4xl">
        {t.title}
      </h2>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card className="gap-0 py-0">
          <img
            src="/press/nextdev-best-of-the-best.webp"
            alt={t.alt}
            width={690}
            height={460}
            loading="lazy"
            className="aspect-3/2 w-full object-cover lg:aspect-auto lg:min-h-0 lg:flex-1"
          />
          <div className="flex flex-col gap-4 p-5">
            <p className="text-base">{t.text}</p>
            <div className="flex flex-wrap gap-2">
              {LEAD_LINKS.map((link, i) => (
                <Button
                  key={link.href}
                  size="lg"
                  variant={i === 0 ? "default" : "outline"}
                  nativeButton={false}
                  render={
                    <a href={link.href} target="_blank" rel="noreferrer" />
                  }
                >
                  {t[link.id]}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              ))}
            </div>
          </div>
        </Card>

        <ul className="grid grid-cols-2 gap-3 sm:gap-5">
          {ARTICLES.map((article) => {
            const { title, alt } = t.articles[article.id]
            const video = article.id === "rbtv"
            return (
              <li key={article.href}>
                <a
                  href={article.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex h-full flex-col overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 transition-shadow hover:ring-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="relative block aspect-video overflow-hidden bg-muted">
                    <img
                      src={article.image}
                      alt={alt}
                      loading="lazy"
                      className={
                        video
                          ? "size-full object-cover"
                          : "size-full object-cover object-[50%_20%]"
                      }
                    />
                    {video && (
                      <span className="absolute inset-0 grid place-items-center">
                        <span className="grid size-11 place-items-center rounded-full bg-background/90 text-primary">
                          <Play
                            className="size-5 translate-x-px fill-current"
                            aria-hidden="true"
                          />
                        </span>
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
                    <span className="text-xs text-muted-foreground">
                      {article.source}
                    </span>
                    <span className="text-sm leading-snug font-medium text-pretty group-hover:text-primary sm:text-base sm:leading-snug">
                      {title}
                    </span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
