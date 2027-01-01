import { formatTrainerNumber, type TrainerEntry } from "@/data/trainers";
import type { CardDetails } from "@/lib/local-store";

export type WhatsAppListKind = "missing" | "upgrade" | "trade";

export function buildWhatsAppListText(params: {
  kind: WhatsAppListKind;
  binderName: string;
  scopeLabel: string;
  trainerList: TrainerEntry[];
  collected: Record<string, CardDetails>;
}): string {
  const { kind, binderName, scopeLabel, trainerList, collected } = params;

  const matching = trainerList.filter((t) => {
    const d = collected[String(t.id)];
    if (kind === "missing") return !d;
    if (kind === "upgrade") return Boolean(d?.wantUpgrade);
    return Boolean(d?.forTrade);
  });

  const titles: Record<WhatsAppListKind, string> = {
    missing: `🔎 *Treinadoras Pokémon TCG — Faltantes (${scopeLabel})*`,
    upgrade: `⭐ *Treinadoras Pokémon TCG — Buscando Upgrade (${scopeLabel})*`,
    trade: `🔁 *Treinadoras Pokémon TCG — Repetidas para Troca (${scopeLabel})*`,
  };

  if (matching.length === 0) {
    return `${titles[kind]}\nFichário: ${binderName}\nNenhuma treinadora nesta categoria.`;
  }

  const lines: string[] = [
    titles[kind],
    `📁 Fichário: ${binderName} • Total: ${matching.length}`,
    "",
  ];

  for (const t of matching) {
    const d = collected[String(t.id)];
    const num = formatTrainerNumber(t.id);
    const extraParts: string[] = [];
    if (t.nameEn && t.nameEn !== t.name) extraParts.push(t.nameEn);
    if (kind === "missing" && t.variations.length > 0) {
      extraParts.push(`${t.variations.length} var.`);
    }
    if (kind !== "missing" && d) {
      if (d.language) extraParts.push(d.language);
      if (d.rarity) extraParts.push(d.rarity);
      if (d.setName) extraParts.push(d.setName);
      if (d.reverseHolo) extraParts.push("Reverse");
    }
    const suffix = extraParts.length > 0 ? ` _(${extraParts.join(" · ")})_` : "";
    lines.push(`• ${num} ${t.name}${suffix}`);
  }

  return lines.join("\n");
}
