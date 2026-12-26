import { useLanguage } from "@/components/language-provider"
import { en } from "./landing.en"
import { id } from "./landing.id"

export const useLanding = () => ({ en, id })[useLanguage().language]
