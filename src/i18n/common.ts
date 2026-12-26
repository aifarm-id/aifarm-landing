import { useLanguage } from "@/components/language-provider"

/** Words both pages use. */

const en = {
  language: "Language",
  theme: "Toggle light and dark theme",
  close: "Close",
  openAifarm: "Open Aifarm",
  openGrow: "Open Aifarm Grow",
  openQurbanfest: "Open QurbanFest",
  chat: "Chat on WhatsApp",
}

const id: typeof en = {
  language: "Bahasa",
  theme: "Ganti tema terang dan gelap",
  close: "Tutup",
  openAifarm: "Buka Aifarm",
  openGrow: "Buka Aifarm Grow",
  openQurbanfest: "Buka QurbanFest",
  chat: "Chat di WhatsApp",
}

export const useCommon = () => ({ en, id })[useLanguage().language]
