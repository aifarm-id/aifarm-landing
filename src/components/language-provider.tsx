import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"

import {
  countryFromIp,
  looksIndonesian,
  pickedLanguage,
  pickLanguage,
  type Language,
} from "@/i18n/language"

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [picked, setPicked] = useState(pickedLanguage)
  const [inIndonesia, setInIndonesia] = useState(looksIndonesian)
  const language = picked ?? (inIndonesia ? "id" : "en")

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  // Ask for the country only when the device gave no hint of Indonesia.
  const unsure = !picked && !inIndonesia
  useEffect(() => {
    if (!unsure) return
    let live = true
    void countryFromIp().then((country) => {
      if (live && country === "ID") setInIndonesia(true)
    })
    return () => {
      live = false
    }
  }, [unsure])

  const setLanguage = (next: Language) => {
    pickLanguage(next)
    setPicked(next)
  }

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider")
  return ctx
}

/** The page's name in the browser tab, and the summary search engines show. */
export function usePageMeta({
  title,
  description,
}: {
  title: string
  description: string
}) {
  useEffect(() => {
    document.title = title
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", description)
  }, [title, description])
}
