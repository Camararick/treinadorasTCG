import trainerSetsIndexRaw from "@/data/trainer-sets-index.json";
import { TRAINERS, type TrainerCategoryKey, type TrainerRegionKey } from "@/data/trainers";
import type { CardDetails } from "@/lib/local-store";

export type RarityBucketIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type RarityCounts = [number, number, number, number, number, number];

export type SetEra = "me" | "sv" | "swsh" | "sm" | "xy" | "bw" | "hgss" | "dp" | "ex" | "base";
export type EraFilter = "all" | "recent" | "me" | "sv" | "swsh" | "sm" | "xy" | "bw" | "classic";
export type BuyMode = "packs" | "bulk";

interface RawTrainerSetEntry {
  id: string;
  name: string;
  code: string;
  era: string;
  releaseDate: string;
  cardsPerPack: number;
  pool: number[];
  trainers: number[][];
  hasSubset?: boolean;
}

interface RawTrainerSetsIndex {
  generatedAt: string;
  source: string;
  sets: RawTrainerSetEntry[];
}

export interface TrainerSetEntry {
  id: string;
  name: string;
  code: string;
  era: SetEra;
  releaseDate: string;
  releaseYear: string;
  cardsPerPack: number;
  hasSubset: boolean;
  pool: RarityCounts;
  trainerMap: Map<number, RarityCounts>;
}

export interface RarityBucketMeta {
  index: RarityBucketIndex;
  key: "c" | "u" | "r" | "dr" | "ir" | "sr";
  label: string;
  shortLabel: string;
}

export const RARITY_BUCKET_META: RarityBucketMeta[] = [
  { index: 0, key: "c", label: "Comum", shortLabel: "Comum" },
  { index: 1, key: "u", label: "Incomum", shortLabel: "Incomum" },
  { index: 2, key: "r", label: "Rara", shortLabel: "Rara" },
  { index: 3, key: "dr", label: "Especial / Prisma", shortLabel: "Especial" },
  { index: 4, key: "ir", label: "Ultra / Full Art", shortLabel: "Full Art" },
  { index: 5, key: "sr", label: "SIR / Secreta / Hiper", shortLabel: "SIR / Secreta" },
];

export const ERA_LABELS: Record<SetEra, string> = {
  me: "Megaevolução",
  sv: "Escarlate e Violeta",
  swsh: "Espada e Escudo",
  sm: "Sol e Lua",
  xy: "XY",
  bw: "Black & White",
  hgss: "HGSS",
  dp: "Diamante & Pérola",
  ex: "EX",
  base: "Clássica",
};

export const ERA_FILTER_OPTIONS: { value: EraFilter; label: string }[] = [
  { value: "all", label: "Todas as eras" },
  { value: "recent", label: "Recentes em loja (ME + EV)" },
  { value: "me", label: "Megaevolução" },
  { value: "sv", label: "Escarlate e Violeta" },
  { value: "swsh", label: "Espada e Escudo" },
  { value: "sm", label: "Sol e Lua" },
  { value: "xy", label: "XY" },
  { value: "bw", label: "Black & White" },
  { value: "classic", label: "Clássicas (Base – HGSS)" },
];

export interface QuantityPreset {
  value: number;
  label: string;
  shortLabel: string;
}

export const BR_PACK_PRESETS: QuantityPreset[] = [
  { value: 1, label: "1 Booster avulso (6 cartas)", shortLabel: "1 booster" },
  { value: 2, label: "Mini Lata (2 boosters)", shortLabel: "2 boosters" },
  { value: 3, label: "Blister Triplo (3 boosters)", shortLabel: "3 boosters" },
  { value: 4, label: "Blister Quádruplo (4 boosters)", shortLabel: "4 boosters" },
  { value: 6, label: "Combo de Boosters (6 boosters)", shortLabel: "6 boosters" },
  { value: 8, label: "Box / Coleção Especial (8 boosters)", shortLabel: "8 boosters" },
  { value: 20, label: "Treinador Avançado — ETB BR (20 boosters)", shortLabel: "20 boosters" },
  { value: 36, label: "Booster Box Brasil (36 boosters)", shortLabel: "36 boosters" },
];

export const BULK_CARD_PRESETS: QuantityPreset[] = [
  { value: 50, label: "Lote pequeno (50 cartas)", shortLabel: "50 cartas" },
  { value: 100, label: "Lote de 100 cartas", shortLabel: "100 cartas" },
  { value: 250, label: "Lote de 250 cartas", shortLabel: "250 cartas" },
  { value: 500, label: "Lote grande (500 cartas)", shortLabel: "500 cartas" },
  { value: 1000, label: "Lote gigante (1.000 cartas)", shortLabel: "1.000 cartas" },
];

function toRarityCounts(values: number[]): RarityCounts {
  return [
    values[0] ?? 0,
    values[1] ?? 0,
    values[2] ?? 0,
    values[3] ?? 0,
    values[4] ?? 0,
    values[5] ?? 0,
  ];
}

const rawIndex = trainerSetsIndexRaw as RawTrainerSetsIndex;

export const TRAINER_SETS: TrainerSetEntry[] = rawIndex.sets.map((s) => {
  const trainerMap = new Map<number, RarityCounts>();
  for (const row of s.trainers) {
    const tid = row[0];
    if (!Number.isInteger(tid) || tid < 1 || tid > TRAINERS.length) continue;
    trainerMap.set(tid, toRarityCounts(row.slice(1)));
  }
  return {
    id: s.id,
    name: s.name,
    code: s.code,
    era: s.era as SetEra,
    releaseDate: s.releaseDate,
    releaseYear: s.releaseDate ? s.releaseDate.slice(0, 4) : "—",
    cardsPerPack: s.cardsPerPack,
    hasSubset: Boolean(s.hasSubset),
    pool: toRarityCounts(s.pool),
    trainerMap,
  };
});

export const TRAINER_SETS_INDEX_META = {
  generatedAt: rawIndex.generatedAt,
  source: rawIndex.source,
  totalSets: TRAINER_SETS.length,
};

export interface BrazilianPackSlots {
  draws: RarityCounts;
  revDraws: number;
}

export function getBrazilianPackSlots(set: TrainerSetEntry): BrazilianPackSlots {
  let baseDraws: RarityCounts;
  let revDraws: number;

  if (set.era === "me" || set.era === "sv") {
    baseDraws = [3.0, 1.5, 0.5, 0.145, 0.075, 0.018];
    revDraws = 0.75;
  } else if (set.era === "swsh" || set.era === "sm") {
    baseDraws = [3.0, 1.6, 0.55, 0.14, set.hasSubset ? 0.12 : 0.06, 0.015];
    revDraws = 0.5;
  } else if (set.era === "xy" || set.era === "bw" || set.era === "hgss" || set.era === "dp") {
    baseDraws = [2.5, 1.4, 0.65, 0.1, 0.03, 0.01];
    revDraws = 0.3;
  } else if (set.era === "ex") {
    baseDraws = [5.0, 2.0, 1.0, 0.08, 0.0, 0.02];
    revDraws = 0.9;
  } else {
    baseDraws = [7.0, 3.0, 1.0, 0, 0, 0];
    revDraws = 0;
  }

  if (set.pool[0] === 0) {
    const weights: RarityCounts = [0, 0, 0, 0, 0, 0];
    let weightSum = 0;
    for (let i = 0; i < 6; i++) {
      if (set.pool[i] > 0) {
        const w = baseDraws[i] > 0 ? baseDraws[i] : 0.25;
        weights[i] = w;
        weightSum += w;
      }
    }
    if (weightSum <= 0) {
      return { draws: [0, 0, 0, 0, 0, 0], revDraws: 0 };
    }
    const scale = set.cardsPerPack / weightSum;
    return {
      draws: [
        weights[0] * scale,
        weights[1] * scale,
        weights[2] * scale,
        weights[3] * scale,
        weights[4] * scale,
        weights[5] * scale,
      ],
      revDraws: 0,
    };
  }

  const draws: RarityCounts = [...baseDraws] as RarityCounts;
  let redistributedToRare = 0;
  for (let b = 3; b <= 5; b++) {
    if (set.pool[b] === 0 && draws[b] > 0) {
      redistributedToRare += draws[b];
      draws[b] = 0;
    }
  }
  if (set.pool[1] === 0 && draws[1] > 0) {
    draws[0] += draws[1];
    draws[1] = 0;
  }
  if (set.pool[2] > 0) {
    draws[2] += redistributedToRare;
  } else if (set.pool[2] === 0 && draws[2] > 0) {
    draws[1] += set.pool[1] > 0 ? draws[2] : 0;
    if (set.pool[1] === 0) draws[0] += draws[2];
    draws[2] = 0;
  }

  return { draws, revDraws };
}

export function calcBucketHitProb(poolSize: number, count: number, draws: number): number {
  if (poolSize <= 0 || count <= 0 || draws <= 0) return 0;

  let miss = 1;
  let remPool = poolSize;
  const full = Math.floor(draws);

  for (let i = 0; i < full; i++) {
    if (remPool <= 0) break;
    if (count >= remPool) {
      miss = 0;
      break;
    }
    miss *= (remPool - count) / remPool;
    remPool -= 1;
  }

  const frac = draws - full;
  if (frac > 0 && miss > 0 && remPool > 0) {
    const pOne = Math.min(1, count / remPool);
    miss *= 1 - frac * pOne;
  }

  return Math.min(1, Math.max(0, 1 - miss));
}

export function getEasiestBucket(counts: RarityCounts): RarityBucketIndex | null {
  for (let i = 0; i < 6; i++) {
    if (counts[i] > 0) return i as RarityBucketIndex;
  }
  return null;
}

export function calcTrainerUnitProb(
  set: TrainerSetEntry,
  counts: RarityCounts,
  buyMode: BuyMode,
): number {
  const slots = getBrazilianPackSlots(set);

  if (buyMode === "bulk") {
    const hasC = set.pool[0] > 0 && counts[0] > 0;
    const hasU = set.pool[1] > 0 && counts[1] > 0;
    if (!hasC && !hasU) return 0;

    const availC = set.pool[0] > 0 ? Math.max(0, slots.draws[0]) : 0;
    const availU = set.pool[1] > 0 ? Math.max(0, slots.draws[1]) : 0;
    const totalW = availC + availU;
    if (totalW <= 0) return 0;

    const wC = availC / totalW;
    const wU = availU / totalW;
    const p =
      (set.pool[0] > 0 ? wC * (counts[0] / set.pool[0]) : 0) +
      (set.pool[1] > 0 ? wU * (counts[1] / set.pool[1]) : 0);
    return Math.min(1, Math.max(0, p));
  }

  let miss = 1;
  for (let b = 0; b < 6; b++) {
    const pBucket = calcBucketHitProb(set.pool[b], counts[b], slots.draws[b]);
    miss *= 1 - pBucket;
  }

  if (slots.revDraws > 0) {
    const revPool = set.pool[0] + set.pool[1] + set.pool[2];
    const revCount = counts[0] + counts[1] + counts[2];
    const pRev = calcBucketHitProb(revPool, revCount, slots.revDraws);
    miss *= 1 - pRev;
  }

  return Math.min(1, Math.max(0, 1 - miss));
}

export function matchesEraFilter(era: SetEra, filter: EraFilter): boolean {
  if (filter === "all") return true;
  if (filter === "recent") return era === "me" || era === "sv";
  if (filter === "classic") return era === "hgss" || era === "dp" || era === "ex" || era === "base";
  return era === filter;
}

function calcProbInQuantity(singleUnitProb: number, quantity: number): number {
  if (singleUnitProb <= 0 || quantity <= 0) return 0;
  if (singleUnitProb >= 1) return 1;
  return Math.min(1, Math.max(0, 1 - Math.pow(1 - singleUnitProb, quantity)));
}

export interface SingleTrainerSetResult {
  set: TrainerSetEntry;
  easiestBucket: RarityBucketIndex;
  easiestCount: number;
  totalPrintings: number;
  counts: RarityCounts;
  singleUnitProb: number;
  probInQty: number;
  expectedUnitsToFirst: number;
}

export function rankSetsForSingleTrainer(
  trainerId: number,
  options: { buyMode: BuyMode; quantity: number; era: EraFilter },
): SingleTrainerSetResult[] {
  const { buyMode, quantity, era } = options;
  const qty = Math.max(1, quantity);
  const results: SingleTrainerSetResult[] = [];

  for (const set of TRAINER_SETS) {
    if (!matchesEraFilter(set.era, era)) continue;
    const counts = set.trainerMap.get(trainerId);
    if (!counts) continue;

    const easiestBucket = getEasiestBucket(counts);
    if (easiestBucket === null) continue;

    const singleUnitProb = calcTrainerUnitProb(set, counts, buyMode);
    if (singleUnitProb <= 0) continue;

    const totalPrintings = counts[0] + counts[1] + counts[2] + counts[3] + counts[4] + counts[5];
    results.push({
      set,
      easiestBucket,
      easiestCount: counts[easiestBucket],
      totalPrintings,
      counts,
      singleUnitProb,
      probInQty: calcProbInQuantity(singleUnitProb, qty),
      expectedUnitsToFirst: 1 / singleUnitProb,
    });
  }

  results.sort((a, b) => {
    if (Math.abs(b.probInQty - a.probInQty) > 1e-9) return b.probInQty - a.probInQty;
    if (Math.abs(b.singleUnitProb - a.singleUnitProb) > 1e-9) {
      return b.singleUnitProb - a.singleUnitProb;
    }
    if (a.easiestBucket !== b.easiestBucket) return a.easiestBucket - b.easiestBucket;
    return b.set.releaseDate.localeCompare(a.set.releaseDate);
  });

  return results;
}

export interface MissingTrainerInSet {
  trainerId: number;
  easiestBucket: RarityBucketIndex;
  counts: RarityCounts;
  probInQty: number;
  expectedUnitsToFirst: number;
}

export interface MissingTrainerSetResult {
  set: TrainerSetEntry;
  expectedNew: number;
  rangeLow: number;
  rangeHigh: number;
  missingTotal: number;
  missingEasyCount: number;
  missingRareCount: number;
  missingTrainers: MissingTrainerInSet[];
}

export function rankSetsForMissingTrainers(
  collectedMap: Record<string, CardDetails>,
  options: {
    buyMode: BuyMode;
    quantity: number;
    era: EraFilter;
    regionFilter?: TrainerRegionKey | "all";
    categoryFilter?: TrainerCategoryKey | "all";
  },
): MissingTrainerSetResult[] {
  const { buyMode, quantity, era, regionFilter = "all", categoryFilter = "all" } = options;
  const qty = Math.max(1, quantity);

  const missingIds: number[] = [];
  for (const t of TRAINERS) {
    if (regionFilter !== "all" && t.region !== regionFilter) continue;
    if (categoryFilter !== "all" && t.category !== categoryFilter) continue;
    if (!collectedMap[String(t.id)]) {
      missingIds.push(t.id);
    }
  }

  if (missingIds.length === 0) return [];

  const results: MissingTrainerSetResult[] = [];

  for (const set of TRAINER_SETS) {
    if (!matchesEraFilter(set.era, era)) continue;

    let expectedNew = 0;
    let variance = 0;
    let missingTotal = 0;
    let missingEasyCount = 0;
    let missingRareCount = 0;
    const missingTrainers: MissingTrainerInSet[] = [];

    for (const trainerId of missingIds) {
      const counts = set.trainerMap.get(trainerId);
      if (!counts) continue;

      const easiestBucket = getEasiestBucket(counts);
      if (easiestBucket === null) continue;

      missingTotal += 1;
      const isEasy = counts[0] > 0 || counts[1] > 0;
      if (isEasy) missingEasyCount += 1;
      else missingRareCount += 1;

      const singleUnitProb = calcTrainerUnitProb(set, counts, buyMode);
      if (singleUnitProb <= 0) continue;

      const probInQty = calcProbInQuantity(singleUnitProb, qty);
      expectedNew += probInQty;
      variance += probInQty * (1 - probInQty);

      missingTrainers.push({
        trainerId,
        easiestBucket,
        counts,
        probInQty,
        expectedUnitsToFirst: 1 / singleUnitProb,
      });
    }

    if (expectedNew <= 0) continue;

    missingTrainers.sort((a, b) => {
      if (Math.abs(b.probInQty - a.probInQty) > 1e-9) return b.probInQty - a.probInQty;
      if (a.easiestBucket !== b.easiestBucket) return a.easiestBucket - b.easiestBucket;
      return a.trainerId - b.trainerId;
    });

    const stdDev = Math.sqrt(Math.max(0, variance));
    const maxObtainable = missingTrainers.length;
    const rangeLow = Math.max(0, Math.floor(expectedNew - stdDev));
    const rangeHigh = Math.min(maxObtainable, Math.ceil(expectedNew + stdDev));

    results.push({
      set,
      expectedNew,
      rangeLow,
      rangeHigh,
      missingTotal,
      missingEasyCount,
      missingRareCount,
      missingTrainers,
    });
  }

  results.sort((a, b) => {
    if (Math.abs(b.expectedNew - a.expectedNew) > 1e-9) return b.expectedNew - a.expectedNew;
    if (b.missingEasyCount !== a.missingEasyCount) return b.missingEasyCount - a.missingEasyCount;
    return b.set.releaseDate.localeCompare(a.set.releaseDate);
  });

  return results;
}

export function getLigaPokemonSetUrl(setName: string): string {
  return `https://www.ligapokemon.com.br/?view=cards/search&card=${encodeURIComponent(setName)}`;
}

export function formatExpectedUnits(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "—";
  if (value < 10) return value.toFixed(1).replace(".", ",");
  if (value < 1000) return String(Math.round(value));
  return `>${Math.round(value / 100) * 100}`;
}

export function formatPercent(prob: number): string {
  const pct = Math.min(100, Math.max(0, prob * 100));
  if (pct >= 99.95) return "99,9%";
  if (pct >= 10) return `${pct.toFixed(1).replace(".", ",")}%`;
  if (pct >= 1) return `${pct.toFixed(1).replace(".", ",")}%`;
  return `${pct.toFixed(2).replace(".", ",")}%`;
}
