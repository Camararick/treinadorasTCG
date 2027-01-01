export type BinderLayoutPreset = "2x2" | "3x3" | "4x3" | "4x4";

export interface BinderLayoutSettings {
  preset: BinderLayoutPreset;
  /** 0 = contínuo (sem dividir em pastas físicas); ex.: 20 ou 40 páginas por pasta */
  pagesPerBinder: number;
  /** Mostra 2 páginas lado a lado em telas largas (frente/verso de pasta aberta) */
  spreadMode: boolean;
  /** Exibe a etiqueta de página/slot nos cartões normais */
  showSlotBadge: boolean;
}

const BINDER_LAYOUT_KEY = "treinadoras-tcg-binder-layout-v1";

export const DEFAULT_BINDER_LAYOUT: BinderLayoutSettings = {
  preset: "3x3",
  pagesPerBinder: 20,
  spreadMode: false,
  showSlotBadge: true,
};

export function loadBinderLayoutSettings(): BinderLayoutSettings {
  try {
    const raw = localStorage.getItem(BINDER_LAYOUT_KEY);
    if (!raw) return DEFAULT_BINDER_LAYOUT;
    const parsed = JSON.parse(raw) as Partial<BinderLayoutSettings>;
    const validPreset: BinderLayoutPreset =
      parsed.preset === "2x2" ||
      parsed.preset === "3x3" ||
      parsed.preset === "4x3" ||
      parsed.preset === "4x4"
        ? parsed.preset
        : "3x3";
    return {
      preset: validPreset,
      pagesPerBinder:
        typeof parsed.pagesPerBinder === "number" && parsed.pagesPerBinder >= 0
          ? Math.floor(parsed.pagesPerBinder)
          : DEFAULT_BINDER_LAYOUT.pagesPerBinder,
      spreadMode: Boolean(parsed.spreadMode),
      showSlotBadge: parsed.showSlotBadge !== false,
    };
  } catch {
    return DEFAULT_BINDER_LAYOUT;
  }
}

export function saveBinderLayoutSettings(settings: BinderLayoutSettings) {
  try {
    localStorage.setItem(BINDER_LAYOUT_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function getSlotsPerPage(preset: BinderLayoutPreset): number {
  if (preset === "2x2") return 4;
  if (preset === "4x3") return 12;
  if (preset === "4x4") return 16;
  return 9;
}

export function getColsPerPage(preset: BinderLayoutPreset): number {
  if (preset === "2x2") return 2;
  if (preset === "4x3" || preset === "4x4") return 4;
  return 3;
}

export interface CustomBinderPosition {
  binderNumber?: number;
  pageNumber?: number;
}

export interface BinderSlotPosition {
  binderNumber: number;
  pageInBinder: number;
  globalPage: number;
  slotInPage: number;
  row: number;
  col: number;
  isCustom: boolean;
  shortLabel: string;
  fullLabel: string;
}

function clampPositiveInt(value: unknown, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const intVal = Math.floor(value);
  if (intVal < 1 || intVal > max) return undefined;
  return intVal;
}

/**
 * Limpa uma posição personalizada e retorna `null` caso ambos os valores
 * estejam vazios ou idênticos à posição automática padrão.
 */
export function normalizeCustomBinderPosition(
  raw: CustomBinderPosition | null | undefined,
  defaultPos: Pick<BinderSlotPosition, "binderNumber" | "pageInBinder">,
  settings: BinderLayoutSettings,
): CustomBinderPosition | null {
  if (!raw) return null;
  const binderNumber = clampPositiveInt(raw.binderNumber, 999);
  const pageNumber = clampPositiveInt(raw.pageNumber, 9999);
  if (binderNumber === undefined && pageNumber === undefined) return null;

  const hasCustomBinder =
    binderNumber !== undefined &&
    (settings.pagesPerBinder === 0 || binderNumber !== defaultPos.binderNumber);
  const hasCustomPage =
    pageNumber !== undefined && pageNumber !== defaultPos.pageInBinder;

  if (!hasCustomBinder && !hasCustomPage) return null;

  const out: CustomBinderPosition = {};
  if (binderNumber !== undefined && (hasCustomBinder || settings.pagesPerBinder > 0)) {
    if (hasCustomBinder) {
      out.binderNumber = binderNumber;
    }
  }
  if (pageNumber !== undefined && hasCustomPage) {
    out.pageNumber = pageNumber;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Calcula a posição física (Pasta, Página, Linha, Coluna e Slot) de uma treinadora,
 * respeitando eventual sobrescrita manual de pasta/página.
 */
export function getTrainerBinderSlot(
  trainerId: number,
  settings: BinderLayoutSettings,
  customPosition?: CustomBinderPosition,
): BinderSlotPosition {
  const safeIdx = Math.max(0, trainerId - 1);
  const perPage = getSlotsPerPage(settings.preset);
  const cols = getColsPerPage(settings.preset);

  const defaultGlobalPage = Math.floor(safeIdx / perPage) + 1;
  const zeroSlot = safeIdx % perPage;
  const slotInPage = zeroSlot + 1;
  const row = Math.floor(zeroSlot / cols) + 1;
  const col = (zeroSlot % cols) + 1;

  const defaultBinderNumber =
    settings.pagesPerBinder > 0
      ? Math.floor((defaultGlobalPage - 1) / settings.pagesPerBinder) + 1
      : 1;
  const defaultPageInBinder =
    settings.pagesPerBinder > 0
      ? ((defaultGlobalPage - 1) % settings.pagesPerBinder) + 1
      : defaultGlobalPage;

  const customBinder = clampPositiveInt(customPosition?.binderNumber, 999);
  const customPage = clampPositiveInt(customPosition?.pageNumber, 9999);
  const hasCustomBinder =
    customBinder !== undefined &&
    (settings.pagesPerBinder === 0 || customBinder !== defaultBinderNumber);
  const hasCustomPage =
    customPage !== undefined && customPage !== defaultPageInBinder;
  const isCustom = hasCustomBinder || hasCustomPage;

  if (!isCustom) {
    if (settings.pagesPerBinder > 0) {
      return {
        binderNumber: defaultBinderNumber,
        pageInBinder: defaultPageInBinder,
        globalPage: defaultGlobalPage,
        slotInPage,
        row,
        col,
        isCustom: false,
        shortLabel: `P${defaultBinderNumber} · Pág ${defaultPageInBinder} · #${slotInPage}`,
        fullLabel: `Pasta ${defaultBinderNumber} · Pág. ${defaultPageInBinder} · Slot ${slotInPage} (L${row} C${col})`,
      };
    }

    return {
      binderNumber: 1,
      pageInBinder: defaultGlobalPage,
      globalPage: defaultGlobalPage,
      slotInPage,
      row,
      col,
      isCustom: false,
      shortLabel: `Pág ${defaultGlobalPage} · #${slotInPage}`,
      fullLabel: `Pág. ${defaultGlobalPage} · Slot ${slotInPage} (L${row} C${col})`,
    };
  }

  const binderNumber = customBinder ?? defaultBinderNumber;
  const pageInBinder = customPage ?? defaultPageInBinder;
  const globalPage =
    settings.pagesPerBinder > 0
      ? (binderNumber - 1) * settings.pagesPerBinder + pageInBinder
      : pageInBinder;

  if (settings.pagesPerBinder > 0 || customBinder !== undefined) {
    return {
      binderNumber,
      pageInBinder,
      globalPage,
      slotInPage,
      row,
      col,
      isCustom: true,
      shortLabel: `P${binderNumber} · Pág ${pageInBinder}`,
      fullLabel: `Pasta ${binderNumber} · Pág. ${pageInBinder} (personalizado)`,
    };
  }

  return {
    binderNumber: 1,
    pageInBinder,
    globalPage,
    slotInPage,
    row,
    col,
    isCustom: true,
    shortLabel: `Pág ${pageInBinder}`,
    fullLabel: `Pág. ${pageInBinder} (personalizado)`,
  };
}
