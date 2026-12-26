import { useState } from "react"
import { ArrowUpRight, Menu } from "lucide-react"

import { AifarmLogo } from "@/components/brand"
import { LanguageSwitch } from "@/components/language-switch"
import { ModeToggle } from "@/components/mode-toggle"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useCommon } from "@/i18n/common"
import { useLanding } from "@/i18n/landing"

const NAV_LINKS = [
  "press",
  "products",
  "operations",
  "pricing",
  "contact",
] as const

export function SiteHeader() {
  const [open, setOpen] = useState(false)
  const common = useCommon()
  const t = useLanding().header

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="#top"
          aria-label={t.home}
          className="inline-flex min-h-11 shrink-0 items-center rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <AifarmLogo />
        </a>

        <nav
          aria-label={t.primary}
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((id) => (
            <Button
              key={id}
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<a href={`#${id}`} />}
              className="h-9 px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              {t.links[id]}
            </Button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <LanguageSwitch />
          <ModeToggle />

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
            className="hidden sm:inline-flex"
          >
            {common.openAifarm}
            <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-lg"
                  className="lg:hidden"
                  aria-label={t.openMenu}
                />
              }
            >
              <Menu aria-hidden="true" />
            </SheetTrigger>
            <SheetContent
              side="right"
              closeLabel={common.close}
              className="w-72"
            >
              <SheetHeader>
                <SheetTitle>
                  <AifarmLogo />
                </SheetTitle>
                <SheetDescription>{t.about}</SheetDescription>
              </SheetHeader>
              <Separator />
              <nav aria-label={t.mobile} className="flex flex-col gap-1 px-4">
                {NAV_LINKS.map((id) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {t.links[id]}
                  </a>
                ))}
              </nav>
              <div className="mt-auto flex flex-col gap-2 p-4">
                <Button
                  size="lg"
                  nativeButton={false}
                  render={
                    <a
                      href="https://app.aifarm.id"
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setOpen(false)}
                    />
                  }
                  className="w-full"
                >
                  {common.openAifarm}
                  <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
