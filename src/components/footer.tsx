import {
  AifarmGrowLogo,
  AifarmLogo,
  QurbanfestLogo,
} from "@/components/brand"
import { Separator } from "@/components/ui/separator"

export function Footer() {
  return (
    <footer className="border-t border-border bg-muted/40">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="https://app.aifarm.id"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-md transition-opacity hover:opacity-75 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <AifarmLogo className="text-foreground" />
          </a>
          <Separator orientation="vertical" className="hidden h-5 sm:block" />
          <a
            href="https://grow.aifarm.id"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-md transition-opacity hover:opacity-75 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <AifarmGrowLogo className="text-foreground" />
          </a>
          <Separator orientation="vertical" className="hidden h-5 sm:block" />
          <a
            href="https://qurbanfest.aifarm.id"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center rounded-md transition-opacity hover:opacity-75 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <QurbanfestLogo className="text-foreground" />
          </a>
        </div>
        <p className="text-sm text-muted-foreground">
          © {new Date().getFullYear()} PT Aifarm Teknologi Agrikultur · Bantul,
          D.I. Yogyakarta
        </p>
      </div>
    </footer>
  )
}
