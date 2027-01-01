import { describe, expect, it } from "vitest";
import { TRAINERS } from "@/data/trainers";
import {
  TRAINER_SETS,
  calcBucketHitProb,
  rankSetsForMissingTrainers,
  rankSetsForSingleTrainer,
} from "./set-recommender";

describe("set-recommender (Treinadoras TCG)", () => {
  it("carrega índice real de coleções gerado da TCGdex", () => {
    expect(TRAINER_SETS.length).toBeGreaterThanOrEqual(50);
  });

  it("calcula probabilidade entre 0 e 1", () => {
    expect(calcBucketHitProb(40, 2, 3)).toBeGreaterThan(0);
    expect(calcBucketHitProb(40, 2, 3)).toBeLessThan(1);
    expect(calcBucketHitProb(0, 1, 3)).toBe(0);
  });

  it("ranqueia coleções para treinadoras faltantes", () => {
    const res = rankSetsForMissingTrainers({}, {
      buyMode: "packs",
      quantity: 10,
      era: "all",
    });
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].expectedNew).toBeGreaterThan(0);
  });

  it("encontra coleções específicas para Iono (Kissera)", () => {
    const iono = TRAINERS.find((t) => t.name === "Iono")!;
    const res = rankSetsForSingleTrainer(iono.id, {
      buyMode: "packs",
      quantity: 6,
      era: "sv",
    });
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].probInQty).toBeGreaterThan(0);
  });
});
