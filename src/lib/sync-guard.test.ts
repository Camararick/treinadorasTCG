import { describe, expect, it } from "vitest";
import {
  DEFAULT_BINDER_ID,
  DEFAULT_BINDER_NAME,
  contarCartasTotais,
  decidirAcaoSync,
  resumoDados,
  temDadosLocais,
  validarPushManual,
  type SyncDataLike,
} from "./sync-guard";

function makeData(
  collected: Record<string, unknown>,
  opts?: { updatedAt?: string; id?: string; name?: string },
): SyncDataLike {
  const id = opts?.id ?? DEFAULT_BINDER_ID;
  const name = opts?.name ?? DEFAULT_BINDER_NAME;
  return {
    updatedAt: opts?.updatedAt,
    activeBinderId: id,
    binders: [{ id, name, collected }],
  };
}

describe("sync-guard (Treinadoras TCG)", () => {
  it("usa o fichário padrão independente minhas-treinadoras", () => {
    expect(DEFAULT_BINDER_ID).toBe("minhas-treinadoras");
    expect(DEFAULT_BINDER_NAME).toBe("Minhas Treinadoras");
  });

  it("detecta corretamente dados vazios vs preenchidos", () => {
    const empty = makeData({});
    const withCard = makeData({ "1": { language: "pt-BR" } });
    expect(temDadosLocais(empty)).toBe(false);
    expect(temDadosLocais(withCard)).toBe(true);
    expect(contarCartasTotais(withCard)).toBe(1);
    expect(resumoDados(withCard)).toContain("1 treinadora");
  });

  it("faz pull no primeiro acesso quando Drive tem dados e aparelho está vazio", () => {
    const decision = decidirAcaoSync({
      deviceInitialized: false,
      localData: makeData({}),
      remoteExists: true,
      remoteData: makeData({ "1": {}, "2": {} }, { updatedAt: "2026-01-01T10:00:00Z" }),
      pendingSync: false,
    });
    expect(decision.action).toBe("pull");
  });

  it("sinaliza conflito no primeiro acesso quando ambos têm dados", () => {
    const decision = decidirAcaoSync({
      deviceInitialized: false,
      localData: makeData({ "1": {} }),
      remoteExists: true,
      remoteData: makeData({ "2": {} }),
      pendingSync: false,
    });
    expect(decision.action).toBe("conflict_first_access");
  });

  it("bloqueia push manual quando aparelho está vazio e Drive tem dados", () => {
    const res = validarPushManual({
      deviceInitialized: true,
      localData: makeData({}),
      remoteExists: true,
      remoteData: makeData({ "1": {} }),
    });
    expect(res.allowed).toBe(false);
  });

  it("permite push manual quando aparelho tem dados mais novos", () => {
    const res = validarPushManual({
      deviceInitialized: true,
      localData: makeData({ "1": {} }, { updatedAt: "2026-05-02T10:00:00Z" }),
      remoteExists: true,
      remoteData: makeData({ "1": {} }, { updatedAt: "2026-05-01T10:00:00Z" }),
    });
    expect(res.allowed).toBe(true);
  });
});
