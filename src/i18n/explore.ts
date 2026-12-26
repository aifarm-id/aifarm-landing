import { useLanguage } from "@/components/language-provider"
import { en } from "./explore.en"
import { id } from "./explore.id"

export const useExplore = () => ({ en, id })[useLanguage().language]
