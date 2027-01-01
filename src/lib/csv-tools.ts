import {
  TRAINER_CATEGORIES,
  TRAINER_REGIONS,
  TRAINERS,
} from "@/data/trainers";
import type { CustomBinderPosition } from "@/lib/binder-layout";
import type { CardDetails } from "@/lib/local-store";
import { normalizeCardLanguage } from "@/lib/tcg-options";

function csvEscape(value: string): string {
  if (/[",\n\r;]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportBinderToCsv(
  collected: Record<string, CardDetails>,
  customPositions?: Record<string, CustomBinderPosition>,
): string {
  const header = [
    "Numero",
    "Nome_ptBR",
    "Nome_Original",
    "Nome_Carta_PT",
    "Letra",
    "Regiao",
    "Categoria",
    "Variacoes",
    "Possui",
    "Idioma",
    "Raridade",
    "Reverse_Holo",
    "Primeira_Edicao",
    "Quero_Upgrade",
    "Para_Troca",
    "Colecao_Set",
    "Carta_TCG_ID",
    "Carta_TCG_Imagem",
    "Observacoes",
    "Pasta_Personalizada",
    "Pagina_Personalizada",
  ];
  const lines = [header.join(",")];

  for (const t of TRAINERS) {
    const details = collected[String(t.id)];
    const customPos = customPositions?.[String(t.id)];
    const has = Boolean(details);
    const regionLabel = TRAINER_REGIONS[t.region]?.label ?? t.region;
    const catLabel = TRAINER_CATEGORIES[t.category]?.label ?? t.category;
    const variationsText = t.variations.map((v) => v.label).join(" | ");
    lines.push(
      [
        String(t.id).padStart(3, "0"),
        t.name,
        t.nameEn,
        t.cardNamePt ?? "",
        t.letter,
        regionLabel,
        catLabel,
        variationsText,
        has ? "Sim" : "Não",
        normalizeCardLanguage(details?.language),
        details?.rarity ?? "",
        details?.reverseHolo ? "Sim" : "",
        details?.firstEdition ? "Sim" : "",
        details?.wantUpgrade ? "Sim" : "",
        details?.forTrade ? "Sim" : "",
        details?.setName ?? "",
        details?.cardId ?? "",
        details?.cardImage ?? "",
        details?.notes ?? "",
        customPos?.binderNumber ? String(customPos.binderNumber) : "",
        customPos?.pageNumber ? String(customPos.pageNumber) : "",
      ]
        .map(csvEscape)
        .join(","),
    );
  }

  return "\uFEFF" + lines.join("\r\n");
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isTruthyCell(v: string | undefined): boolean {
  if (!v) return false;
  const norm = v.trim().toLowerCase();
  return ["sim", "yes", "true", "1", "x", "checked", "collected", "ok"].includes(norm);
}

function normLookup(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Importa CSV exportado por este app (aceita busca por Número ou Nome).
 */
export function parseCsvToCollected(csvText: string): Record<string, CardDetails> {
  const clean = csvText.replace(/^\uFEFF/, "").trim();
  const rawLines = clean.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    throw new Error("O arquivo CSV está vazio ou não possui registros.");
  }

  const delimiter = rawLines[0].includes(";") && !rawLines[0].includes(",") ? ";" : ",";
  const headers = parseCsvLine(rawLines[0], delimiter).map((h) =>
    h
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ""),
  );

  const findCol = (aliases: string[]) =>
    headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const colId = findCol(["numero", "number", "id"]);
  const colNamePt = findCol(["nomeptbr", "nome", "treinadora"]);
  const colNameEn = findCol(["nomeoriginal", "nameen", "english"]);
  const colHas = findCol(["possui", "collected", "checked", "owned", "status", "tenho"]);
  const colLang = findCol(["idioma", "language", "lang"]);
  const colRarity = findCol(["raridade", "rarity"]);
  const colRev = findCol(["reverseholo", "reverse"]);
  const colFirst = findCol(["primeiraedicao", "1stedition", "firstedition", "1ed"]);
  const colUpgrade = findCol(["queroupgrade", "upgrade"]);
  const colTrade = findCol(["paratroca", "troca", "fortrade", "trade"]);
  const colSet = findCol(["colecao", "set"]);
  const colCardId = findCol(["cartatcgid", "cardid"]);
  const colCardImg = findCol(["cartatcgimagem", "cardimage"]);
  const colNotes = findCol(["observacoes", "notes", "nota"]);

  if (colId === -1 && colNamePt === -1 && colNameEn === -1) {
    throw new Error(
      'Coluna de identificação não encontrada (ex.: "Numero", "Nome_ptBR" ou "Nome_Original").',
    );
  }

  const byName = new Map<string, number>();
  for (const t of TRAINERS) {
    byName.set(normLookup(t.name), t.id);
    byName.set(normLookup(t.nameEn), t.id);
    if (t.cardNamePt) byName.set(normLookup(t.cardNamePt), t.id);
  }

  const out: Record<string, CardDetails> = {};
  const nowIso = new Date().toISOString();

  for (let i = 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i], delimiter);
    let id: number | null = null;

    if (id === null && colNamePt !== -1 && cols[colNamePt]) {
      id = byName.get(normLookup(cols[colNamePt])) ?? null;
    }
    if (id === null && colNameEn !== -1 && cols[colNameEn]) {
      id = byName.get(normLookup(cols[colNameEn])) ?? null;
    }

    if (id === null && colId !== -1) {
      const numMatch = (cols[colId] ?? "").match(/\d+/);
      if (numMatch) {
        const parsed = parseInt(numMatch[0], 10);
        if (Number.isFinite(parsed) && parsed >= 1 && parsed <= TRAINERS.length) {
          id = parsed;
        }
      }
    }

    if (id === null) continue;

    if (colHas !== -1 && !isTruthyCell(cols[colHas])) {
      continue;
    }

    const details: CardDetails = { collectedAt: nowIso };
    if (colLang !== -1 && cols[colLang]) {
      const normLang = normalizeCardLanguage(cols[colLang]);
      if (normLang) details.language = normLang;
    }
    if (colRarity !== -1 && cols[colRarity]) details.rarity = cols[colRarity];
    if (colRev !== -1 && isTruthyCell(cols[colRev])) details.reverseHolo = true;
    if (colFirst !== -1 && isTruthyCell(cols[colFirst])) details.firstEdition = true;
    if (colUpgrade !== -1 && isTruthyCell(cols[colUpgrade])) details.wantUpgrade = true;
    if (colTrade !== -1 && isTruthyCell(cols[colTrade])) details.forTrade = true;
    if (colSet !== -1 && cols[colSet]) details.setName = cols[colSet];
    if (colCardId !== -1 && cols[colCardId]) details.cardId = cols[colCardId];
    if (colCardImg !== -1 && cols[colCardImg]?.startsWith("https://")) {
      details.cardImage = cols[colCardImg];
    }
    if (colNotes !== -1 && cols[colNotes]) details.notes = cols[colNotes];

    out[String(id)] = details;
  }

  return out;
}

export function downloadTextFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
