/** Which language a visitor gets: Indonesian in Indonesia, English elsewhere. */

export type Language = "id" | "en"

const PICKED = "aifarm-lang"
const COUNTRY = "aifarm-country"
const INDONESIAN_ZONES =
  /^Asia\/(Jakarta|Pontianak|Makassar|Ujung_Pandang|Jayapura)$/

const asLanguage = (value: string | null): Language | null =>
  value === "id" || value === "en" ? value : null

/** What the visitor chose, with the switch or by opening a `?lang=` link. */
export function pickedLanguage(): Language | null {
  const asked = asLanguage(new URLSearchParams(location.search).get("lang"))
  if (asked) remember(asked)
  try {
    return asked ?? asLanguage(localStorage.getItem(PICKED))
  } catch {
    return asked
  }
}

function remember(language: Language) {
  try {
    localStorage.setItem(PICKED, language)
  } catch {
    // Ignore storage restrictions
  }
}

export function pickLanguage(language: Language) {
  remember(language)
  // A `?lang=` left in the address would undo this on the next visit.
  const url = new URL(location.href)
  if (!url.searchParams.has("lang")) return
  url.searchParams.set("lang", language)
  history.replaceState(history.state, "", url)
}

function rememberedCountry() {
  try {
    return sessionStorage.getItem(COUNTRY)
  } catch {
    return null
  }
}

function rememberCountry(country: string) {
  try {
    sessionStorage.setItem(COUNTRY, country)
  } catch {
    // Ignore storage restrictions
  }
}

/** Known at once: the device's time zone or language, or an earlier lookup. */
export const looksIndonesian = () =>
  INDONESIAN_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ||
  /^(id|in)\b/i.test(navigator.language) ||
  rememberedCountry() === "ID"

/**
 * The country of the visitor's IP address, such as "ID". Cloudflare answers
 * this on every site it serves, so nothing goes to an outside service. Other
 * hosts don't, and then it stays unknown.
 */
export async function countryFromIp(): Promise<string | null> {
  const known = rememberedCountry()
  if (known) return known
  try {
    const reply = await fetch("/cdn-cgi/trace", {
      signal: AbortSignal.timeout(4000),
    })
    const country = /^loc=(\w{2})$/m.exec(await reply.text())?.[1] ?? null
    if (country) rememberCountry(country)
    return country
  } catch {
    return null
  }
}
