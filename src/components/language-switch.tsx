import { useLanguage } from "@/components/language-provider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useCommon } from "@/i18n/common"

const LANGUAGES = [
  { code: "id", name: "Bahasa Indonesia" },
  { code: "en", name: "English" },
] as const

export function LanguageSwitch() {
  const { language, setLanguage } = useLanguage()
  const t = useCommon()

  return (
    <ToggleGroup
      spacing={0}
      value={[language]}
      onValueChange={(values) => {
        // Pressing the current language again settles on it.
        const next = values[0] ?? language
        if (next === "id" || next === "en") setLanguage(next)
      }}
      aria-label={t.language}
    >
      {LANGUAGES.map(({ code, name }) => (
        <ToggleGroupItem
          key={code}
          value={code}
          size="lg"
          title={name}
          className="cursor-pointer rounded-lg! text-xs text-muted-foreground uppercase aria-pressed:text-foreground"
        >
          {code}
          <span className="sr-only" lang={code}>
            {name}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
