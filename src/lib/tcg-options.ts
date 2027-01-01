export interface SelectOption {
  value: string;
  label: string;
}

export type CardLanguageCode = "pt-BR" | "en-US";

export const CARD_LANGUAGES: SelectOption[] = [
  { value: "", label: "Não especificado" },
  { value: "pt-BR", label: "🇧🇷 Português (pt-BR)" },
  { value: "en-US", label: "🇺🇸 Inglês (en-US)" },
];

export const CARD_RARITIES: SelectOption[] = [
  { value: "", label: "Não especificada" },
  { value: "Comum", label: "Comum (●)" },
  { value: "Incomum", label: "Incomum (◆)" },
  { value: "Rara", label: "Rara (★)" },
  { value: "Holo Rara", label: "Holo Rara" },
  { value: "Dupla Rara", label: "Dupla Rara / Estrela Prisma (★★ / ◇)" },
  { value: "Ultra Rara", label: "Ultra Rara (Full Art)" },
  { value: "IR", label: "Ilustração Rara (IR / AR)" },
  { value: "SIR", label: "Ilustração Rara Especial (SIR / SAR)" },
  { value: "Hiper Rara", label: "Hiper Rara (Dourada / Rainbow)" },
  { value: "Secreta", label: "Secreta Rara" },
  { value: "Promo", label: "Promo" },
  { value: "Radiante / Incrível", label: "ACE SPEC / Especial" },
];

export const LANGUAGE_LABELS: Record<string, string> = Object.fromEntries(
  CARD_LANGUAGES.filter((l) => l.value).map((l) => [l.value, l.label]),
);

/**
 * Restringe o idioma da carta estritamente a `pt-BR` ou `en-US` (ou vazio).
 */
export function normalizeCardLanguage(raw?: string | null): "" | CardLanguageCode {
  if (!raw) return "";
  const norm = raw.trim().toLowerCase();
  if (
    norm === "pt-br" ||
    norm === "pt" ||
    norm === "pt_br" ||
    norm.includes("portugu")
  ) {
    return "pt-BR";
  }
  if (
    norm === "en-us" ||
    norm === "en" ||
    norm === "en_us" ||
    norm.includes("ingl") ||
    norm.includes("english")
  ) {
    return "en-US";
  }
  return "";
}
