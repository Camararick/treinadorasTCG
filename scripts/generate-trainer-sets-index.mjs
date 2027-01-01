import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const TARBALL_URL = "https://codeload.github.com/tcgdex/cards-database/tar.gz/refs/heads/master";
const SETS_OUTPUT_PATH = path.join(ROOT, "src", "data", "trainer-sets-index.json");
const IMAGES_OUTPUT_PATH = path.join(ROOT, "src", "data", "trainer-default-images.json");
const TRAINERS_PATH = path.join(ROOT, "src", "data", "trainers.ts");

const EXCLUDED_SET_IDS = new Set([
  "smp",
  "swshp",
  "svp",
  "mep",
  "xyp",
  "bwp",
  "dpp",
  "hgssp",
  "basep",
  "np",
  "fut2020",
  "miscp",
  "sve",
  "mee",
  "xy0",
]);

const SUBSET_PARENT_MAP = {
  sma: "sm115",
  "swsh4.5sv": "swsh4.5",
  cel25cc: "cel25",
  swsh9tg: "swsh9",
  swsh10tg: "swsh10",
  swsh11tg: "swsh11",
  swsh12tg: "swsh12",
  "swsh12.5gg": "swsh12.5",
  "30th-c": "30th",
};

const EXCLUDED_NAME_RE = /promo|mcdonald|trainer kit|my first battle|\bpop\s/i;
const ALLOWED_ERAS = new Set(["me", "sv", "swsh", "sm", "xy", "bw", "hgss", "dp", "ex", "base"]);
const TCGP_SET_RE = /^(a\d+[a-z]?|b\d+[a-z]?|p-[a-z])$/i;

const KNOWN_ABBRS = {
  me01: "MEG", me02: "PFL", "me02.5": "ASC", me03: "POR", me04: "CRI", me05: "PBL", me06: "DLR", mep: "MEP",
  sv01: "SVI", sv02: "PAL", sv03: "OBF", "sv03.5": "MEW", sv04: "PAR", "sv04.5": "PAF",
  sv05: "TEF", sv06: "TWM", "sv06.5": "SFA", sv07: "SCR", sv08: "SSP", "sv08.5": "PRE",
  sv09: "JTG", sv10: "DRI", "sv10.5b": "BLK", "sv10.5w": "WHT", svp: "SVP",
  swsh1: "SSH", swsh2: "RCL", swsh3: "DAA", "swsh3.5": "CPA", swsh4: "VIV", "swsh4.5": "SHF",
  swsh5: "BST", swsh6: "CRE", swsh7: "EVS", swsh8: "FST", swsh9: "BRS", swsh10: "ASR",
  "swsh10.5": "PGO", swsh11: "LOR", swsh12: "SIT", "swsh12.5": "CRZ", cel25: "CEL",
  sm1: "SUM", sm2: "GRI", sm3: "BUS", "sm3.5": "SLG", sm4: "CIN", sm5: "UPR", sm6: "FLI",
  sm7: "CES", "sm7.5": "DRM", sm8: "LOT", sm9: "TEU", det1: "DET", sm10: "UNB", sm11: "UNM",
  sm115: "HIF", sm12: "CEC",
  xy1: "XY", xy2: "FLF", xy3: "FFI", xy4: "PHF", xy5: "PRC", dc1: "DCR", xy6: "ROS",
  xy7: "AOR", xy8: "BKT", xy9: "BKP", g1: "GEN", xy10: "FCO", xy11: "STS", xy12: "EVO",
  bw1: "BLW", bw2: "EPO", bw3: "NVI", bw4: "NXD", bw5: "DEX", bw6: "DRX", bw7: "BCR",
  bw8: "PLS", bw9: "PLF", bw10: "PLB", bw11: "LTR",
  base1: "BS", base2: "JU", base3: "FO", base5: "TR",
};

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’`]/g, "'")
    .replace(/[^a-z0-9&'◇\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getPropertyKeyName(prop) {
  if (!prop.name) return null;
  if (ts.isIdentifier(prop.name)) return prop.name.text;
  if (ts.isStringLiteral(prop.name) || ts.isNoSubstitutionTemplateLiteral(prop.name)) {
    return prop.name.text;
  }
  return null;
}

function unwrapExpression(expr) {
  let cur = expr;
  while (
    cur &&
    (ts.isParenthesizedExpression(cur) ||
      ts.isAsExpression(cur) ||
      ts.isSatisfiesExpression?.(cur) ||
      ts.isNonNullExpression(cur))
  ) {
    cur = cur.expression;
  }
  return cur;
}

function getExportedObjectLiteral(sourceText, fileName) {
  const sf = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const constObjects = new Map();
  let defaultExpr = null;

  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const unwrapped = unwrapExpression(decl.initializer);
          if (unwrapped && ts.isObjectLiteralExpression(unwrapped)) {
            constObjects.set(decl.name.text, unwrapped);
          }
        }
      }
    } else if (ts.isExportAssignment(stmt) && !stmt.isExportEquals) {
      defaultExpr = unwrapExpression(stmt.expression);
    }
  }

  if (!defaultExpr) return null;
  if (ts.isObjectLiteralExpression(defaultExpr)) return defaultExpr;
  if (ts.isIdentifier(defaultExpr)) return constObjects.get(defaultExpr.text) ?? null;
  return null;
}

function getProp(obj, key) {
  if (!obj) return undefined;
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    if (getPropertyKeyName(prop) === key) {
      return unwrapExpression(prop.initializer);
    }
  }
  return undefined;
}

function getStringValue(expr) {
  const u = unwrapExpression(expr);
  if (!u) return undefined;
  if (ts.isStringLiteral(u) || ts.isNoSubstitutionTemplateLiteral(u)) {
    return u.text;
  }
  return undefined;
}

function getStringArray(expr) {
  const u = unwrapExpression(expr);
  if (!u || !ts.isArrayLiteralExpression(u)) return [];
  const out = [];
  for (const el of u.elements) {
    const s = getStringValue(el);
    if (s) out.push(s);
  }
  return out;
}

function getLocalizedString(obj, key, lang) {
  const sub = getProp(obj, key);
  if (!sub) return undefined;
  if (ts.isObjectLiteralExpression(sub)) {
    return getStringValue(getProp(sub, lang));
  }
  return getStringValue(sub);
}

function rarityToBucket(rawRarity) {
  const r = normalizeText(rawRarity);
  if (!r) return 1; // most trainers are Uncommon
  if (r.includes("special illustration") || r.includes("hyper") || r.includes("secret") || r.includes("gold") || r.includes("rainbow")) return 5;
  if (r.includes("illustration") || r.includes("ultra") || r.includes("full art")) return 4;
  if (r.includes("double") || r.includes("prism") || r.includes("holo rare v") || r.includes("ace spec")) return 3;
  if (r.includes("rare") || r.includes("promo")) return 2;
  if (r.includes("common") && !r.includes("uncommon")) return 0;
  return 1;
}

function loadTrainersFromSource() {
  const source = fs.readFileSync(TRAINERS_PATH, "utf8");
  const sf = ts.createSourceFile(TRAINERS_PATH, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

  let rawArray = null;
  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === "RAW_TRAINERS") {
        rawArray = unwrapExpression(decl.initializer);
      }
    }
  }
  if (!rawArray || !ts.isArrayLiteralExpression(rawArray)) {
    throw new Error("Could not find RAW_TRAINERS array in src/data/trainers.ts");
  }

  const computeLetter = (name) => {
    const first = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().charAt(0).toUpperCase();
    return /^[A-Z]$/.test(first) ? first : "#";
  };

  const entries = [];
  for (const el of rawArray.elements) {
    const obj = unwrapExpression(el);
    if (!obj || !ts.isObjectLiteralExpression(obj)) continue;
    entries.push({
      name: getStringValue(getProp(obj, "name")) ?? "",
      nameEn: getStringValue(getProp(obj, "nameEn")) ?? "",
      searchNamesEn: getStringArray(getProp(obj, "searchNamesEn")),
      searchNamesPt: getStringArray(getProp(obj, "searchNamesPt")),
      extraCardIds: getStringArray(getProp(obj, "extraCardIds")),
    });
  }

  entries.sort((a, b) => {
    const la = computeLetter(a.name);
    const lb = computeLetter(b.name);
    if (la !== lb) return la.localeCompare(lb);
    return a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });
  });

  return entries.map((e, idx) => ({ ...e, id: idx + 1 }));
}

function buildLookup(trainers) {
  const byEn = new Map();
  const byPt = new Map();
  const byExtraId = new Map();

  const addTo = (map, key, id) => {
    const k = normalizeText(key);
    if (!k) return;
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(id);
  };

  for (const t of trainers) {
    for (const en of t.searchNamesEn) addTo(byEn, en, t.id);
    for (const pt of t.searchNamesPt) addTo(byPt, pt, t.id);
    for (const cid of t.extraCardIds) {
      const k = cid.toLowerCase();
      if (!byExtraId.has(k)) byExtraId.set(k, new Set());
      byExtraId.get(k).add(t.id);
    }
  }

  return { byEn, byPt, byExtraId };
}

function matchCardToTrainerIds(cardId, nameEn, namePt, lookup) {
  const ids = new Set();
  const extra = lookup.byExtraId.get(cardId.toLowerCase());
  if (extra) {
    for (const id of extra) ids.add(id);
  }
  const nEn = normalizeText(nameEn);
  if (nEn && lookup.byEn.has(nEn)) {
    for (const id of lookup.byEn.get(nEn)) ids.add(id);
  }
  const nPt = normalizeText(namePt);
  if (nPt && lookup.byPt.has(nPt)) {
    for (const id of lookup.byPt.get(nPt)) ids.add(id);
  }
  return Array.from(ids);
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function generateDefaultImages(trainers, lookup) {
  console.log("Fetching TCGdex PT & EN trainer card lists for verified default images...");
  const [ptCards, enCards] = await Promise.all([
    fetchJson("https://api.tcgdex.net/v2/pt/cards?category=Treinador"),
    fetchJson("https://api.tcgdex.net/v2/en/cards?category=Trainer"),
  ]);

  const ptById = new Map();
  for (const c of ptCards) {
    if (c && c.id) ptById.set(c.id, c);
  }
  const enById = new Map();
  for (const c of enCards) {
    if (c && c.id) enById.set(c.id, c);
  }

  const allIds = new Set([...ptById.keys(), ...enById.keys()]);
  // Score candidates per trainer so we pick the sharpest modern full-art / standard scan
  const bestByTrainer = new Map(); // id -> { score, url, cardId }

  const scoreCard = (cardId, url, isPt, setId) => {
    let score = 0;
    if (isPt) score += 20;
    if (setId.startsWith("sv")) score += 45;
    else if (setId.startsWith("me")) score += 42;
    else if (setId.startsWith("swsh")) score += 38;
    else if (setId.startsWith("sm")) score += 32;
    else if (setId.startsWith("xy")) score += 26;
    else if (setId.startsWith("bw")) score += 20;
    else if (setId.startsWith("dp") || setId.startsWith("pl") || setId.startsWith("hgss")) score += 14;
    else if (setId.startsWith("ex")) score += 10;
    // Slight preference for main-set supporter scans with higher card number (often Full Art / SIR)
    const numMatch = cardId.match(/-(\d+)$/);
    if (numMatch) {
      const n = parseInt(numMatch[1], 10);
      if (n >= 160) score += 8;
      else if (n >= 120) score += 4;
    }
    if (url.includes("/tcgp/")) score -= 1000;
    return score;
  };

  for (const cid of allIds) {
    const setId = cid.includes("-") ? cid.slice(0, cid.lastIndexOf("-")) : cid;
    if (TCGP_SET_RE.test(setId)) continue;
    const pt = ptById.get(cid);
    const en = enById.get(cid);
    const imgPt = pt?.image && !pt.image.includes("/tcgp/") ? pt.image : "";
    const imgEn = en?.image && !en.image.includes("/tcgp/") ? en.image : "";
    const chosenUrl = imgPt || imgEn;
    if (!chosenUrl) continue;

    const trainerIds = matchCardToTrainerIds(cid, en?.name ?? "", pt?.name ?? "", lookup);
    if (trainerIds.length === 0) continue;

    // Prefer exact single-trainer cards over shared cards (e.g. Professor Oak's Setup)
    const sharedPenalty = trainerIds.length > 1 ? -15 : 0;
    const s = scoreCard(cid, chosenUrl, Boolean(imgPt), setId) + sharedPenalty;

    for (const tid of trainerIds) {
      const prev = bestByTrainer.get(tid);
      // Also avoid using generic/shared card when trainer has own name match
      if (!prev || s > prev.score) {
        bestByTrainer.set(tid, { score: s, url: chosenUrl, cardId: cid });
      }
    }
  }

  const out = {};
  for (const t of trainers) {
    const best = bestByTrainer.get(t.id);
    if (best) {
      out[String(t.id)] = best.url;
    }
  }
  return out;
}

function getEraFromSetDir(setDir) {
  const rel = setDir.split(path.sep);
  const idx = rel.indexOf("data");
  if (idx === -1) return "";
  const series = (rel[idx + 1] ?? "").toLowerCase();
  if (series.includes("mega")) return "me";
  if (series.includes("scarlet")) return "sv";
  if (series.includes("sword")) return "swsh";
  if (series.includes("sun")) return "sm";
  if (series.includes("xy")) return "xy";
  if (series.includes("black")) return "bw";
  if (series.includes("heartgold") || series.includes("call of legends")) return "hgss";
  if (series.includes("diamond") || series.includes("platinum")) return "dp";
  if (series.includes("ex")) return "ex";
  if (series.includes("base") || series.includes("gym") || series.includes("neo") || series.includes("e-card")) return "base";
  return "";
}

function walkFiles(dir, matchFn, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, matchFn, acc);
    else if (matchFn(full)) acc.push(full);
  }
  return acc;
}

async function main() {
  const trainers = loadTrainersFromSource();
  console.log(`Loaded ${trainers.length} trainers from src/data/trainers.ts`);
  const lookup = buildLookup(trainers);

  // 1) Default images from TCGdex live API
  const defaultImages = await generateDefaultImages(trainers, lookup);
  fs.writeFileSync(IMAGES_OUTPUT_PATH, JSON.stringify(defaultImages, null, 2) + "\n", "utf8");
  console.log(`Wrote ${Object.keys(defaultImages).length}/${trainers.length} default images to ${path.relative(ROOT, IMAGES_OUTPUT_PATH)}`);

  // 2) Sets index from TCGdex cards-database tarball
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "treinadoras-tcgdex-"));
  const tarPath = path.join(tmpDir, "db.tar.gz");
  console.log("Downloading tcgdex/cards-database tarball...");
  execFileSync("curl", ["-sSL", TARBALL_URL, "-o", tarPath], { stdio: "inherit" });
  console.log("Extracting tarball...");
  execFileSync("tar", ["-xzf", tarPath, "-C", tmpDir, "--strip-components=1"], { stdio: "inherit" });

  const dataDir = path.join(tmpDir, "data");
  const setMetaFiles = walkFiles(dataDir, (f) => f.endsWith(".ts") && path.dirname(f) !== dataDir && fs.existsSync(path.join(path.dirname(f), path.basename(f, ".ts"))));

  // Better: find set descriptor files directly inside series dirs (<series>/<setId>.ts)
  const setsMap = new Map();
  for (const seriesEntry of fs.readdirSync(dataDir, { withFileTypes: true })) {
    if (!seriesEntry.isDirectory()) continue;
    const seriesDir = path.join(dataDir, seriesEntry.name);
    for (const item of fs.readdirSync(seriesDir, { withFileTypes: true })) {
      if (!item.isFile() || !item.name.endsWith(".ts")) continue;
      const setFile = path.join(seriesDir, item.name);
      const src = fs.readFileSync(setFile, "utf8");
      const obj = getExportedObjectLiteral(src, setFile);
      if (!obj) continue;
      const setId = getStringValue(getProp(obj, "id")) ?? path.basename(item.name, ".ts");
      if (!setId || EXCLUDED_SET_IDS.has(setId.toLowerCase()) || TCGP_SET_RE.test(setId)) continue;

      const nameEn = getLocalizedString(obj, "name", "en") ?? setId;
      const namePt = getLocalizedString(obj, "name", "pt");
      if (EXCLUDED_NAME_RE.test(nameEn) && !SUBSET_PARENT_MAP[setId]) continue;

      const era = getEraFromSetDir(setFile);
      if (!ALLOWED_ERAS.has(era)) continue;

      const releaseDate = getStringValue(getProp(obj, "releaseDate")) ?? "";
      const cardsDir = path.join(seriesDir, path.basename(item.name, ".ts"));
      const setAbbrs = getProp(obj, "abbreviations");
      const officialAbbr = KNOWN_ABBRS[setId] ?? (setAbbrs && ts.isObjectLiteralExpression(setAbbrs) ? getStringValue(getProp(setAbbrs, "official")) : undefined) ?? setId.toUpperCase();
      const cardCountObj = getProp(obj, "cardCount");
      let totalOfficial = 0;
      if (cardCountObj && ts.isObjectLiteralExpression(cardCountObj)) {
        const offExpr = getProp(cardCountObj, "official");
        if (offExpr && ts.isNumericLiteral(offExpr)) totalOfficial = Number(offExpr.text);
      }

      const cardsPerPack = era === "ex" ? 9 : era === "base" ? 11 : 6;
      const pool = [0, 0, 0, 0, 0, 0];
      const trainerMap = new Map();

      if (fs.existsSync(cardsDir) && fs.statSync(cardsDir).isDirectory()) {
        const cardFiles = fs.readdirSync(cardsDir).filter((f) => f.endsWith(".ts"));
        for (const cf of cardFiles) {
          const cardPath = path.join(cardsDir, cf);
          const cSrc = fs.readFileSync(cardPath, "utf8");
          const cObj = getExportedObjectLiteral(cSrc, cardPath);
          if (!cObj) continue;

          const rarity = getStringValue(getProp(cObj, "rarity")) ?? "";
          const bucket = rarityToBucket(rarity);
          pool[bucket] += 1;

          const cat = normalizeText(getStringValue(getProp(cObj, "category")) ?? "");
          if (cat !== "trainer") continue;

          const localId = path.basename(cf, ".ts");
          const cardId = `${setId}-${localId}`;
          const cNameEn = getLocalizedString(cObj, "name", "en") ?? "";
          const cNamePt = getLocalizedString(cObj, "name", "pt") ?? "";
          const matchedIds = matchCardToTrainerIds(cardId, cNameEn, cNamePt, lookup);

          for (const tid of matchedIds) {
            if (!trainerMap.has(tid)) trainerMap.set(tid, [0, 0, 0, 0, 0, 0]);
            trainerMap.get(tid)[bucket] += 1;
          }
        }
      }

      if (pool.reduce((a, b) => a + b, 0) === 0 && totalOfficial === 0) continue;
      if (trainerMap.size === 0 && !SUBSET_PARENT_MAP[setId]) continue;

      setsMap.set(setId, {
        id: setId,
        name: namePt || nameEn,
        code: officialAbbr,
        era,
        releaseDate,
        cardsPerPack,
        hasSubset: false,
        pool,
        trainerMap,
      });
    }
  }

  // Merge subsets into parents
  for (const [subsetId, parentId] of Object.entries(SUBSET_PARENT_MAP)) {
    const subset = setsMap.get(subsetId);
    const parent = setsMap.get(parentId);
    if (!subset || !parent) continue;
    parent.hasSubset = true;
    for (let i = 0; i < 6; i++) parent.pool[i] += subset.pool[i];
    for (const [tid, counts] of subset.trainerMap.entries()) {
      if (!parent.trainerMap.has(tid)) parent.trainerMap.set(tid, [0, 0, 0, 0, 0, 0]);
      const pCounts = parent.trainerMap.get(tid);
      for (let i = 0; i < 6; i++) pCounts[i] += counts[i];
    }
    setsMap.delete(subsetId);
  }

  const finalSets = Array.from(setsMap.values())
    .filter((s) => s.trainerMap.size > 0)
    .sort((a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""))
    .map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      era: s.era,
      releaseDate: s.releaseDate,
      cardsPerPack: s.cardsPerPack,
      ...(s.hasSubset ? { hasSubset: true } : {}),
      pool: s.pool,
      trainers: Array.from(s.trainerMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([tid, counts]) => [tid, ...counts]),
    }));

  const payload = {
    generatedAt: new Date().toISOString(),
    source: "tcgdex/cards-database",
    sets: finalSets,
  };
  fs.writeFileSync(SETS_OUTPUT_PATH, JSON.stringify(payload) + "\n", "utf8");
  console.log(`Wrote ${finalSets.length} sets to ${path.relative(ROOT, SETS_OUTPUT_PATH)}`);

  // Cleanup tmp
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
