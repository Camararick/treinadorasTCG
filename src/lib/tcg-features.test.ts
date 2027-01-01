import { describe, expect, it } from "vitest";
import { TRAINERS, TRAINER_LETTERS, getTrainerDefaultImage } from "@/data/trainers";
import {
  DEFAULT_BINDER_LAYOUT,
  getColsPerPage,
  getSlotsPerPage,
  getTrainerBinderSlot,
} from "./binder-layout";
import { exportBinderToCsv, parseCsvToCollected } from "./csv-tools";
import { CARD_LANGUAGES, normalizeCardLanguage } from "./tcg-options";
import { buildWhatsAppListText } from "./whatsapp-list";

describe("catálogo de treinadoras", () => {
  it("não tem IDs ou nomes duplicados e está ordenado alfabeticamente", () => {
    const ids = TRAINERS.map((t) => t.id);
    const names = TRAINERS.map((t) => t.name);
    expect(new Set(ids).size).toBe(TRAINERS.length);
    expect(new Set(names).size).toBe(TRAINERS.length);
    expect(ids[0]).toBe(1);
    expect(ids[ids.length - 1]).toBe(TRAINERS.length);
    expect(TRAINER_LETTERS.length).toBeGreaterThanOrEqual(20);
  });

  it("inclui treinadoras enviadas pelo usuário e agrupa variações no mesmo espaço", () => {
    const find = (name: string) => TRAINERS.find((t) => t.name === name);
    const zinnia = find("Zinnia");
    expect(zinnia).toBeDefined();
    expect(zinnia?.searchNamesEn).toContain("Zinnia");
    expect(zinnia?.searchNamesEn).toContain("Zinnia's Resolve");

    const iono = find("Iono");
    expect(iono).toBeDefined();
    expect(iono?.searchNamesPt).toContain("Kissera");

    const acerola = find("Acerola");
    expect(acerola).toBeDefined();
    expect(acerola?.searchNamesEn).toContain("Acerola's Premonition");
    expect(acerola?.searchNamesEn).toContain("Acerola's Mischief");

    const lillie = find("Lílian");
    expect(lillie).toBeDefined();
    expect(lillie?.searchNamesEn).toContain("Lillie's Determination");

    const misty = find("Misty");
    expect(misty).toBeDefined();
    expect(misty?.searchNamesEn).toContain("Misty's Favor");
    expect(misty?.searchNamesEn).toContain("Misty & Lorelei");

    expect(find("Recruta do Clã Corrosão")).toBeDefined();
    expect(find("Cíntia")).toBeDefined();
    expect(find("Professora Sada")).toBeDefined();
  });

  it("inclui treinadoras extras adicionadas automaticamente", () => {
    const added = TRAINERS.filter((t) => t.isAdded);
    expect(added.length).toBeGreaterThanOrEqual(20);
    expect(TRAINERS.some((t) => t.nameEn === "Anthea & Concordia")).toBe(true);
    expect(TRAINERS.some((t) => t.nameEn === "Bonnie")).toBe(true);
    expect(TRAINERS.some((t) => t.nameEn === "Raifort")).toBe(true);
  });
});

describe("idiomas restritos a pt-BR e en-US", () => {
  it("expõe apenas opção vazia, pt-BR e en-US em CARD_LANGUAGES", () => {
    const values = CARD_LANGUAGES.map((l) => l.value);
    expect(values).toEqual(["", "pt-BR", "en-US"]);
  });

  it("normaliza corretamente pt-BR/en-US e descarta outros idiomas", () => {
    expect(normalizeCardLanguage("pt")).toBe("pt-BR");
    expect(normalizeCardLanguage("pt-BR")).toBe("pt-BR");
    expect(normalizeCardLanguage("en")).toBe("en-US");
    expect(normalizeCardLanguage("en-US")).toBe("en-US");
    expect(normalizeCardLanguage("ja")).toBe("");
    expect(normalizeCardLanguage("es")).toBe("");
    expect(normalizeCardLanguage("fr")).toBe("");
  });
});

describe("binder-layout", () => {
  it("suporta layouts 2x2, 3x3, 4x3 e 4x4", () => {
    expect(getSlotsPerPage("2x2")).toBe(4);
    expect(getColsPerPage("2x2")).toBe(2);
    expect(getSlotsPerPage("3x3")).toBe(9);
    expect(getSlotsPerPage("4x3")).toBe(12);
    expect(getSlotsPerPage("4x4")).toBe(16);
  });

  it("calcula slot padrão e personalizado corretamente", () => {
    const def = getTrainerBinderSlot(1, DEFAULT_BINDER_LAYOUT);
    expect(def.binderNumber).toBe(1);
    expect(def.pageInBinder).toBe(1);
    expect(def.slotInPage).toBe(1);

    const custom = getTrainerBinderSlot(1, DEFAULT_BINDER_LAYOUT, {
      binderNumber: 2,
      pageNumber: 5,
    });
    expect(custom.isCustom).toBe(true);
    expect(custom.binderNumber).toBe(2);
    expect(custom.pageInBinder).toBe(5);
  });
});

describe("CSV e WhatsApp list", () => {
  it("exporta e reimporta CSV preservando idioma pt-BR/en-US e descartando ja", () => {
    const zinnia = TRAINERS.find((t) => t.name === "Zinnia")!;
    const iono = TRAINERS.find((t) => t.name === "Iono")!;
    const collected = {
      [String(zinnia.id)]: {
        language: "en-US",
        rarity: "Ultra Rara",
        setName: "Céus em Evolução (EVS · 203/203)",
        reverseHolo: false,
      },
      [String(iono.id)]: {
        language: "pt-BR",
        rarity: "SIR",
        wantUpgrade: true,
        forTrade: true,
      },
    };
    const csv = exportBinderToCsv(collected);
    const parsed = parseCsvToCollected(csv);
    expect(parsed[String(zinnia.id)]?.language).toBe("en-US");
    expect(parsed[String(zinnia.id)]?.rarity).toBe("Ultra Rara");
    expect(parsed[String(iono.id)]?.language).toBe("pt-BR");
    expect(parsed[String(iono.id)]?.wantUpgrade).toBe(true);
    expect(parsed[String(iono.id)]?.forTrade).toBe(true);
  });

  it("gera lista WhatsApp formatada para faltantes", () => {
    const zinnia = TRAINERS.find((t) => t.name === "Zinnia")!;
    const text = buildWhatsAppListText({
      kind: "missing",
      binderName: "Minhas Treinadoras",
      scopeLabel: "Letra Z",
      trainerList: [zinnia],
      collected: {},
    });
    expect(text).toContain("Treinadoras Pokémon TCG");
    expect(text).toContain("Zinnia");
  });
});

describe("cobertura completa de versões e fallbacks de imagem", () => {
  it("inclui todas as variações adicionais de treinadoras na lista", () => {
    const find = (name: string) => TRAINERS.find((t) => t.name === name);
    expect(find("Mary")?.searchNamesEn).toContain("Mary");
    expect(find("Érika")?.searchNamesEn).toContain("Erika's Maids");
    expect(find("Érika")?.searchNamesEn).toContain("Erika's Kindness");
    expect(find("Érika")?.searchNamesEn).toContain("Erika's Perfume");
    expect(find("Misty")?.searchNamesEn).toContain("Misty's Tears");
    expect(find("Misty")?.searchNamesEn).toContain("Misty's Duel");
    expect(find("Misty")?.searchNamesEn).toContain("Misty's Wish");
    expect(find("Misty")?.searchNamesEn).toContain("Misty's Wrath");
    expect(find("Misty")?.searchNamesEn).toContain("Misty's Cerulean City Gym");
    expect(find("Sabrina")?.searchNamesEn).toContain("Sabrina's Gaze");
    expect(find("Sabrina")?.searchNamesEn).toContain("Sabrina's ESP");
    expect(find("Sabrina")?.searchNamesEn).toContain("Sabrina's Psychic Control");
    expect(find("Lílian")?.searchNamesEn).toContain("Lillie's Poké Doll");
    expect(find("Lílian")?.searchNamesEn).toContain("Lillie's Pearl");
    expect(find("Cíntia")?.searchNamesEn).toContain("Cynthia's Power Weight");
    expect(find("Dawn")?.searchNamesEn).toContain("Friends in Sinnoh");
    expect(find("Glória")?.searchNamesEn).toContain("Friends in Galar");
    expect(find("Irida")?.searchNamesEn).toContain("Friends in Hisui");
    expect(find("Juliana")?.searchNamesEn).toContain("Paldean Student");
    expect(find("Professora Sada")?.extraCardIds).toContain("sv09-155");
    expect(find("Professora Sada")?.extraCardIds).not.toContain("sv08.5-125");
    expect(find("Professora Magnólia")?.extraCardIds).toContain("svp-223");
    expect(find("Lílian")?.searchNamesPt).toContain("Pokéboneco da Lílian");

    // Variações adicionadas em treinadoras existentes
    expect(find("Jessie")?.searchNamesEn).toContain("Here Comes Team Rocket!");
    expect(find("Recruta da Equipe Yell")?.searchNamesEn).toContain("Team Yell's Cheer");
    expect(find("Érika")?.searchNamesEn).toContain("Charity");
    expect(find("Érika")?.searchNamesEn).toContain("Good Manners");
    expect(find("Cíntia")?.searchNamesEn).toContain("Friends in Sinnoh");
    expect(find("Marnie")?.searchNamesEn).toContain("Friends in Galar");
    expect(find("Penny")?.searchNamesEn).toContain("Friends in Paldea");

    // Novas treinadoras / duplas / grupos adicionados na auditoria completa TCGdex
    expect(find("Abílio e Onara")?.searchNamesEn).toContain("Billy & O'Nare");
    expect(find("Emcee")?.searchNamesEn).toContain("Emcee's Hype");
    expect(find("Emcee")?.searchNamesEn).toContain("Emcee's Chatter");
    expect(find("Trabalhadora")?.searchNamesEn).toContain("Worker");
    expect(find("Akari")?.searchNamesEn).toContain("Friends in Hisui");
    expect(find("Pokémon Ranger")?.searchNamesEn).toContain("Pokémon Ranger");
    expect(find("Expedição Subterrânea")?.searchNamesEn).toContain("Underground Expedition");
    expect(find("Fã Clube Pokémon")?.searchNamesEn).toContain("Pokémon Fan Club");
    expect(find("Repórter de TV")?.searchNamesEn).toContain("TV Reporter");
    expect(find("Técnicos de Treinador")?.searchNamesEn).toContain("Coach Trainer");
    expect(find("Treinador de Ginásio")?.searchNamesEn).toContain("Gym Trainer");
    expect(find("Ultraesquadrão de Reconhecimento")?.searchNamesEn).toContain("Ultra Recon Squad");
    expect(find("Recruta da Equipe Rocket")?.searchNamesEn).toContain("Rocket's Sneak Attack");
    expect(find("Recruta da Equipe Aqua")?.searchNamesEn).toContain("Team Aqua Grunt");
    expect(find("Recruta da Equipe Magma")?.searchNamesEn).toContain("Team Magma Grunt");
    expect(find("Recruta da Equipe Galáctica")?.searchNamesEn).toContain("Team Galactic's Wager");
    expect(find("Recruta da Equipe Plasma")?.searchNamesEn).toContain("Team Plasma Grunt");
  });

  it("gera fallbacks reais de imagem para subcoleções e cartas sem scan direto", async () => {
    const { buildCardImageCandidates } = await import("./tcgdex");

    const tg24 = buildCardImageCandidates({
      setId: "swsh9tg",
      localId: "TG24",
      serie: "swsh",
      preferPt: true,
      quality: "low",
    });
    expect(tg24.some((u) => u.includes("assets.tcgdex.net/pt/swsh/swsh9/TG24/low.webp"))).toBe(true);
    expect(tg24.some((u) => u.includes("images.pokemontcg.io/swsh9tg/TG24.png"))).toBe(true);

    const gg60 = buildCardImageCandidates({
      setId: "swsh12.5gg",
      localId: "GG60",
      serie: "swsh",
      preferPt: true,
      quality: "low",
    });
    expect(gg60.some((u) => u.includes("assets.tcgdex.net/en/swsh/swsh12.5/GG60/low.webp"))).toBe(true);
    expect(gg60.some((u) => u.includes("images.pokemontcg.io/swsh12pt5gg/GG60.png"))).toBe(true);

    const sm75 = buildCardImageCandidates({
      setId: "sm7.5",
      localId: "70",
      serie: "sm",
      preferPt: false,
      quality: "low",
    });
    expect(sm75.some((u) => u.includes("images.pokemontcg.io/sm75/70.png"))).toBe(true);

    const sm246 = buildCardImageCandidates({
      setId: "smp",
      localId: "SM246",
      serie: "sm",
      preferPt: false,
      quality: "low",
    });
    expect(sm246.some((u) => u.includes("images.pokemontcg.io/smp/SM246.png"))).toBe(true);
  });
});

describe("somente treinadoras com carta oficial", () => {
  it("garante 100% de cobertura de imagem oficial para todas as treinadoras restantes", () => {
    expect(TRAINERS.length).toBe(180);
    const missing = TRAINERS.filter((t) => !getTrainerDefaultImage(t.id));
    expect(missing).toEqual([]);
  });

  it("removeu todas as 19 treinadoras sem carta oficial ocidental", () => {
    const removed = [
      "Allie",
      "Anabel",
      "Clair",
      "Cogita",
      "Delia Ketchum",
      "Greta",
      "Júpiter",
      "Kris",
      "Lenora",
      "Liko",
      "Lucy",
      "Lyra",
      "Mai",
      "Malva",
      "Mira",
      "Moça dos Contos de Fadas",
      "Selene",
      "Valerie",
      "Vaqueira",
    ];
    for (const name of removed) {
      expect(TRAINERS.some((t) => t.name === name)).toBe(false);
    }
    const lorelei = TRAINERS.find((t) => t.name === "Lorelei");
    expect(lorelei?.variations.some((v) => v.label.includes("antiga/JP"))).toBe(false);
  });
});

describe("migração automática de catálogo v1 -> v2", () => {
  it("remapeia IDs legados v1 (157 treinadoras) para os novos IDs v2 e é idempotente", async () => {
    const { normalizarDados } = await import("./local-store");
    const acerola = TRAINERS.find((t) => t.name === "Acerola")!;
    const zisu = TRAINERS.find((t) => t.name === "Zisu")!;
    expect(acerola.id).toBe(2);
    expect(zisu.id).toBe(180);

    const legacyPayload = {
      version: 1,
      activeBinderId: "minhas-treinadoras",
      binders: [
        {
          id: "minhas-treinadoras",
          name: "Minhas Treinadoras",
          collected: {
            "1": { language: "en-US" },
            "157": { language: "pt-BR" },
          },
          customPositions: {
            "1": { binderNumber: 1, pageNumber: 1 },
            "157": { binderNumber: 2, pageNumber: 9 },
          },
        },
      ],
    };

    const migrated = normalizarDados(legacyPayload);
    expect(migrated.catalogVersion).toBe(2);
    expect(migrated.binders[0].collected[String(acerola.id)]?.language).toBe("en-US");
    expect(migrated.binders[0].collected[String(zisu.id)]?.language).toBe("pt-BR");
    expect(migrated.binders[0].collected["1"]).toBeUndefined();
    expect(migrated.binders[0].collected["157"]).toBeUndefined();
    expect(migrated.binders[0].customPositions?.[String(acerola.id)]).toEqual({
      binderNumber: 1,
      pageNumber: 1,
    });
    expect(migrated.binders[0].customPositions?.[String(zisu.id)]).toEqual({
      binderNumber: 2,
      pageNumber: 9,
    });

    // Idempotência: ao normalizar novamente com catalogVersion: 2, mantém os mesmos IDs
    const secondPass = normalizarDados(migrated);
    expect(secondPass.catalogVersion).toBe(2);
    expect(secondPass.binders[0].collected[String(acerola.id)]?.language).toBe("en-US");
    expect(secondPass.binders[0].collected[String(zisu.id)]?.language).toBe("pt-BR");
  });

  it("importa CSV legado priorizando o nome sobre o número antigo", () => {
    const acerola = TRAINERS.find((t) => t.name === "Acerola")!;
    const zisu = TRAINERS.find((t) => t.name === "Zisu")!;
    const csv = [
      "Numero,Nome_ptBR,Nome_Original,Possui,Idioma",
      "001,Acerola,Acerola,Sim,en-US",
      "157,Zisu,Zisu,Sim,pt-BR",
    ].join("\n");
    const parsed = parseCsvToCollected(csv);
    expect(parsed[String(acerola.id)]?.language).toBe("en-US");
    expect(parsed[String(zisu.id)]?.language).toBe("pt-BR");
    expect(parsed["1"]).toBeUndefined();
    expect(parsed["157"]).toBeUndefined();
  });
});
