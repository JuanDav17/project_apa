import type { SupportedLanguage } from "@/types";
import { publicEnv } from "./env";

export const appConfig = {
  name: publicEnv.appName,
  description: publicEnv.appDescription,
  defaultLanguage: publicEnv.defaultLanguage,
  maxUploadSizeMb: publicEnv.maxUploadSizeMb,
  apiRoutes: {
    analyzeDocument: "/api/analyze-document",
    validateReference: "/api/validate-reference",
    checkGrammar: "/api/check-grammar",
    formatApa: "/api/format-apa"
  },
  supportedLanguages: [
    { code: "es", label: "Español" },
    { code: "en-US", label: "Inglés (EE. UU.)" },
    { code: "pt", label: "Português" },
    { code: "auto", label: "Detectar automáticamente" }
  ] satisfies SupportedLanguage[]
} as const;
