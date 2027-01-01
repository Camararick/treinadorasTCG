import { afterEach, describe, expect, it, vi } from "vitest";
import { matchTrainerFromOcrText, parseBottomCardMetadata } from "./card-scanner";
import {
  clearStoredGeminiApiKey,
  getDefaultGeminiApiKey,
  getStoredGeminiApiKey,
  parseGeminiCardResponse,
  restoreDefaultGeminiApiKey,
  setStoredGeminiApiKey,
} from "./gemini-card-vision";
import { isTcgPocketCard } from "./tcgdex";

describe("card-scanner (Treinadoras TCG)", () => {
  it("reconhece nomes localizados pt-BR e variações agrupadas", () => {
    const ionoHits = matchTrainerFromOcrText("Kissera", "Apoiador");
    expect(ionoHits[0]?.trainer.name).toBe("Iono");

    const zinniaHits = matchTrainerFromOcrText("Resolução da Zínia", "Apoiador");
    expect(zinniaHits[0]?.trainer.name).toBe("Zinnia");

    const sadaHits = matchTrainerFromOcrText("Vitalidade da Professora Arka", "Apoiador");
    expect(sadaHits[0]?.trainer.name).toBe("Professora Sada");

    const lillieHits = matchTrainerFromOcrText("Lillie's Determination", "Supporter");
    expect(lillieHits[0]?.trainer.name).toBe("Lílian");
  });

  it("extrai idioma pt-BR ou en-US do rodapé", () => {
    const pt = parseBottomCardMetadata("PAL PT 185/193", "Kissera Apoiador Compre");
    expect(pt.setCode).toBe("PAL");
    expect(pt.collectorNumber).toBe("185");
    expect(pt.totalInSet).toBe("193");
    expect(pt.detectedLanguage).toBe("pt-BR");

    const en = parseBottomCardMetadata("EVS EN 203/203", "Zinnia's Resolve Supporter Discard");
    expect(en.setCode).toBe("EVS");
    expect(en.detectedLanguage).toBe("en-US");
  });

  it("parseia resposta JSON do Gemini com language estrito pt-BR / en-US", () => {
    const parsed = parseGeminiCardResponse(
      JSON.stringify({
        trainerName: "Zinnia",
        cardTitle: "Zinnia's Resolve",
        setCode: "EVS",
        collectorNumber: "203/203",
        language: "en",
        isPromo: false,
      }),
    );
    expect(parsed?.trainerName).toBe("Zinnia");
    expect(parsed?.setCode).toBe("EVS");
    expect(parsed?.collectorNumber).toBe("203");
    expect(parsed?.totalInSet).toBe("203");
    expect(parsed?.language).toBe("en-US");
  });

  it("exclui cartas de Pokémon TCG Pocket", () => {
    expect(isTcgPocketCard({ setId: "A2a" })).toBe(true);
    expect(isTcgPocketCard({ setId: "B2a" })).toBe(true);
    expect(isTcgPocketCard({ setId: "P-A" })).toBe(true);
    expect(isTcgPocketCard({ setId: "sv02" })).toBe(false);
    expect(isTcgPocketCard({ setId: "me05" })).toBe(false);
  });
});

describe("gemini-card-vision storage helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("salva, limpa e restaura a chave Gemini no localStorage com fallback para o padrão", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    });

    expect(getStoredGeminiApiKey()).toBe(getDefaultGeminiApiKey());

    setStoredGeminiApiKey("  custom-test-key  ");
    expect(getStoredGeminiApiKey()).toBe("custom-test-key");

    clearStoredGeminiApiKey();
    expect(getStoredGeminiApiKey()).toBe("");

    restoreDefaultGeminiApiKey();
    expect(getStoredGeminiApiKey()).toBe(getDefaultGeminiApiKey());
  });
});
