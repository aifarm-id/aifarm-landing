import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { LanguageProvider } from "@/components/language-provider"
import { ThemeProvider } from "@/components/theme-provider"
import "@/index.css"
import { ExplorePage } from "./explore-page"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <LanguageProvider>
        <ExplorePage />
      </LanguageProvider>
    </ThemeProvider>
  </StrictMode>
)
