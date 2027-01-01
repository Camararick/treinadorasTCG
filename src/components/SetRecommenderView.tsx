import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Info,
  Package,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { TrainerFallbackArt } from "@/components/TrainerCard";
import {
  TRAINERS,
  TRAINERS_BY_ID,
  TRAINER_CATEGORIES,
  TRAINER_CATEGORY_KEYS,
  TRAINER_REGIONS,
  TRAINER_REGION_KEYS,
  formatTrainerNumber,
  getTrainerDefaultImage,
  getTrainerSearchTerms,
  type TrainerCategoryKey,
  type TrainerEntry,
  type TrainerRegionKey,
} from "@/data/trainers";
import type { CardDetails } from "@/lib/local-store";
import {
  BR_PACK_PRESETS,
  BULK_CARD_PRESETS,
  ERA_FILTER_OPTIONS,
  ERA_LABELS,
  TRAINER_SETS_INDEX_META,
  RARITY_BUCKET_META,
  formatExpectedUnits,
  formatPercent,
  getLigaPokemonSetUrl,
  rankSetsForMissingTrainers,
  rankSetsForSingleTrainer,
  type BuyMode,
  type EraFilter,
  type RarityBucketIndex,
} from "@/lib/set-recommender";
import { getLigaPokemonSearchUrl, getTcgCardImageUrl } from "@/lib/tcgdex";

type RecommenderMode = "missing" | "single";

interface SetRecommenderViewProps {
  collected: Record<string, CardDetails>;
  binderName: string;
  initialTrainerId?: number | null;
  onConsumeInitialTrainer?: () => void;
  onOpenTrainerDetails: (trainer: TrainerEntry) => void;
  onBack?: () => void;
}

const SETS_PAGE_SIZE = 20;
const SPECIES_PREVIEW_LIMIT = 40;
const PICKER_ROW_HEIGHT = 46;
const PICKER_OVERSCAN = 6;

function normalizeSearch(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getRarityPillClass(bucket: RarityBucketIndex): string {
  return `rec-rarity-pill rarity-${bucket}`;
}

export function SetRecommenderView({
  collected,
  binderName,
  initialTrainerId,
  onConsumeInitialTrainer,
  onOpenTrainerDetails,
}: SetRecommenderViewProps) {
  const [mode, setMode] = useState<RecommenderMode>("missing");
  const [buyMode, setBuyMode] = useState<BuyMode>("packs");
  const [packQty, setPackQty] = useState(6);
  const [bulkQty, setBulkQty] = useState(100);
  const [era, setEra] = useState<EraFilter>("all");
  const [regionFilter, setRegionFilter] = useState<TrainerRegionKey | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<TrainerCategoryKey | "all">("all");

  const [selectedTrainerId, setSelectedTrainerId] = useState<number | null>(null);
  const [trainerQuery, setTrainerQuery] = useState("");
  const [onlyMissingPicker, setOnlyMissingPicker] = useState(false);
  const [pickerScrollTop, setPickerScrollTop] = useState(0);
  const [pickerViewportH, setPickerViewportH] = useState(320);
  const suggestionsListRef = useRef<HTMLDivElement>(null);

  const [visibleSets, setVisibleSets] = useState(SETS_PAGE_SIZE);
  const [expandedSetId, setExpandedSetId] = useState<string | null>(null);
  const [expandedAllSpeciesIds, setExpandedAllSpeciesIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialTrainerId && TRAINERS_BY_ID[initialTrainerId]) {
      setMode("single");
      setSelectedTrainerId(initialTrainerId);
      setTrainerQuery("");
      setExpandedSetId(null);
      onConsumeInitialTrainer?.();
    }
  }, [initialTrainerId, onConsumeInitialTrainer]);

  useEffect(() => {
    setVisibleSets(SETS_PAGE_SIZE);
    setExpandedSetId(null);
  }, [mode, buyMode, era, regionFilter, categoryFilter, selectedTrainerId]);

  useEffect(() => {
    setPickerScrollTop(0);
    if (suggestionsListRef.current) {
      suggestionsListRef.current.scrollTop = 0;
    }
  }, [trainerQuery, onlyMissingPicker, mode]);

  useEffect(() => {
    if (mode !== "single" || selectedTrainerId) return;
    const el = suggestionsListRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientHeight > 0) setPickerViewportH(el.clientHeight);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [mode, selectedTrainerId]);

  const activeQty = buyMode === "packs" ? packQty : bulkQty;

  const totalMissingCount = useMemo(() => {
    let count = 0;
    for (const t of TRAINERS) {
      if (!collected[String(t.id)]) count += 1;
    }
    return count;
  }, [collected]);

  const filteredMissingCount = useMemo(() => {
    if (regionFilter === "all" && categoryFilter === "all") return totalMissingCount;
    let count = 0;
    for (const t of TRAINERS) {
      if (regionFilter !== "all" && t.region !== regionFilter) continue;
      if (categoryFilter !== "all" && t.category !== categoryFilter) continue;
      if (!collected[String(t.id)]) count += 1;
    }
    return count;
  }, [collected, regionFilter, categoryFilter, totalMissingCount]);

  const selectedTrainer = selectedTrainerId ? TRAINERS_BY_ID[selectedTrainerId] : null;

  const trainerSuggestions = useMemo(() => {
    const basePool = onlyMissingPicker
      ? TRAINERS.filter((t) => !collected[String(t.id)])
      : TRAINERS;
    const q = normalizeSearch(trainerQuery.replace(/^#/, ""));
    if (!q) return basePool;

    const numeric = /^\d+$/.test(q) ? Number(q) : null;
    const matches = basePool.filter((t) => {
      if (numeric !== null && (t.id === numeric || String(t.id).includes(q))) return true;
      return getTrainerSearchTerms(t).some((term) => normalizeSearch(term).includes(q));
    });
    matches.sort((a, b) => {
      if (numeric !== null) {
        if (a.id === numeric && b.id !== numeric) return -1;
        if (b.id === numeric && a.id !== numeric) return 1;
      }
      const aStarts = normalizeSearch(a.name).startsWith(q);
      const bStarts = normalizeSearch(b.name).startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (bStarts && !aStarts) return 1;
      return a.id - b.id;
    });
    return matches;
  }, [trainerQuery, collected, onlyMissingPicker]);

  const missingResults = useMemo(() => {
    if (mode !== "missing") return [];
    return rankSetsForMissingTrainers(collected, {
      buyMode,
      quantity: activeQty,
      era,
      regionFilter,
      categoryFilter,
    });
  }, [mode, collected, buyMode, activeQty, era, regionFilter, categoryFilter]);

  const singleResults = useMemo(() => {
    if (mode !== "single" || !selectedTrainerId) return [];
    return rankSetsForSingleTrainer(selectedTrainerId, {
      buyMode,
      quantity: activeQty,
      era,
    });
  }, [mode, selectedTrainerId, buyMode, activeQty, era]);


  function handleSelectTrainer(p: TrainerEntry) {
    setSelectedTrainerId(p.id);
    setTrainerQuery("");
  }

  const unitSingular = buyMode === "packs" ? "booster" : "carta";
  const unitPlural = buyMode === "packs" ? "boosters" : "cartas";
  const qtyLabel = `${activeQty.toLocaleString("pt-BR")} ${activeQty === 1 ? unitSingular : unitPlural}`;

  const totalResults = mode === "missing" ? missingResults.length : singleResults.length;

  const pickerTotalHeight = trainerSuggestions.length * PICKER_ROW_HEIGHT;
  const pickerStartIdx = Math.max(
    0,
    Math.floor(pickerScrollTop / PICKER_ROW_HEIGHT) - PICKER_OVERSCAN,
  );
  const pickerEndIdx = Math.min(
    trainerSuggestions.length,
    Math.ceil((pickerScrollTop + pickerViewportH) / PICKER_ROW_HEIGHT) + PICKER_OVERSCAN,
  );
  const visiblePickerSlice = trainerSuggestions.slice(pickerStartIdx, pickerEndIdx);

  return (
    <section className="rec-view" aria-label="Recomendador de Boosters pt-BR">
      <div className="rec-header">
        <div className="rec-header-main">
          <div className="rec-title-row">
            <h2 className="rec-title">
              <Package size={20} /> Recomendador de Boosters (pt-BR)
            </h2>
            <span className="rec-badge">Copag • 6 cartas/booster</span>
          </div>
          <p className="rec-subtitle">
            Fichário <strong>{binderName}</strong> ·{" "}
            <strong>{totalMissingCount.toLocaleString("pt-BR")}</strong> treinadoras faltantes ·{" "}
            {TRAINER_SETS_INDEX_META.totalSets} coleções físicas indexadas offline
          </p>
        </div>

        <details className="rec-method-details">
          <summary>
            <Info size={14} /> Como as chances pt-BR são calculadas
          </summary>
          <div className="rec-method-body">
            <p>
              No Brasil, boosters modernos da Copag (<strong>Megaevolução</strong> e{" "}
              <strong>Escarlate &amp; Violeta</strong>) têm <strong>6 cartas</strong> em vez das 10
              do booster americano (3 Comuns, 1–2 Incomuns e slots compartilhados entre Rara, Rara
              Dupla/ex, Ilustração Rara, Secreta e Holográfica Paralela). Coleções de eras antigas
              usam automaticamente seu tamanho histórico (5 cartas em XY/BW/DP/HGSS, 9 em EX, 11 em
              Base).
            </p>
            <p>
              A Copag/TPCI não publica taxas oficiais exatas para ultra raras físicas; os cálculos
              usam a estrutura real de slots + taxas médias estimadas pela comunidade (sem considerar
              cotações de preço). No modo <strong>Lote / Bulk</strong>, apenas{" "}
              <strong>Comuns e Incomuns</strong> entram na conta.
            </p>
            <p className="rec-method-meta">
              Catálogo estático gerado em {TRAINER_SETS_INDEX_META.generatedAt} (sem promos, energias
              básicas ou sets digitais do TCG Pocket).
            </p>
          </div>
        </details>
      </div>

      <div className="rec-controls">
        <div className="rec-controls-row">
          <div className="rec-control-group">
            <span className="rec-control-label">Objetivo</span>
            <div className="segmented" role="group" aria-label="Objetivo da recomendação">
              <button
                type="button"
                id="btn-rec-mode-missing"
                className={mode === "missing" ? "active" : ""}
                onClick={() => setMode("missing")}
              >
                Todos faltantes ({filteredMissingCount})
              </button>
              <button
                type="button"
                id="btn-rec-mode-single"
                className={mode === "single" ? "active" : ""}
                onClick={() => setMode("single")}
              >
                1 Treinadora
              </button>
            </div>
          </div>

          <div className="rec-control-group">
            <span className="rec-control-label">Formato de compra</span>
            <div className="segmented" role="group" aria-label="Formato de compra">
              <button
                type="button"
                id="btn-rec-buy-packs"
                className={buyMode === "packs" ? "active" : ""}
                onClick={() => setBuyMode("packs")}
              >
                Boosters lacrados
              </button>
              <button
                type="button"
                id="btn-rec-buy-bulk"
                className={buyMode === "bulk" ? "active" : ""}
                onClick={() => setBuyMode("bulk")}
              >
                Lote / Bulk
              </button>
            </div>
          </div>
        </div>

        {mode === "single" && (
          <div className="rec-single-picker">
            {selectedTrainer ? (
              <div className="rec-selected-poke">
                {getTrainerDefaultImage(selectedTrainer.id) ? (<img src={getTcgCardImageUrl(getTrainerDefaultImage(selectedTrainer.id)!, "low")} alt={selectedTrainer.name}
                  className="rec-selected-art"
                 />) : (<TrainerFallbackArt trainer={TRAINERS_BY_ID[selectedTrainer.id]} />)}
                <div className="rec-selected-info">
                  <div className="poke-meta-row">
                    <span className="poke-num">{formatTrainerNumber(selectedTrainer.id)}</span>
                    <span className="poke-region">{TRAINER_REGIONS[selectedTrainer.region].label}</span>
                    {collected[String(selectedTrainer.id)] && (
                      <span className="rec-owned-pill">Já tenho</span>
                    )}
                  </div>
                  <strong>{selectedTrainer.name}</strong>
                </div>
                <div className="rec-selected-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onOpenTrainerDetails(selectedTrainer)}
                  >
                    Detalhes
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setSelectedTrainerId(null);
                      setTrainerQuery("");
                    }}
                    aria-label="Trocar Treinadora"
                  >
                    <X size={14} /> Trocar
                  </button>
                </div>
              </div>
            ) : (
              <div className="rec-autocomplete">
                <div className="search-wrap rec-search-wrap">
                  <Search size={15} className="search-icon" />
                  <input
                    id="rec-pokemon-search"
                    type="search"
                    className="search-input"
                    placeholder="Buscar Treinadora por nome ou nº (ex.: Pikachu, 25)..."
                    value={trainerQuery}
                    onChange={(e) => setTrainerQuery(e.target.value)}
                  />
                  {trainerQuery && (
                    <button
                      type="button"
                      className="search-clear"
                      onClick={() => setTrainerQuery("")}
                      aria-label="Limpar busca de Treinadora"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="rec-picker-meta">
                  <span>
                    {trainerQuery.trim() ? (
                      <>
                        <strong>{trainerSuggestions.length.toLocaleString("pt-BR")}</strong>{" "}
                        {trainerSuggestions.length === 1 ? "encontrado" : "encontrados"}
                      </>
                    ) : (
                      <>
                        <strong>{trainerSuggestions.length.toLocaleString("pt-BR")}</strong> Treinadora
                      </>
                    )}
                  </span>
                  <label className="rec-only-missing">
                    <input
                      id="rec-only-missing-toggle"
                      type="checkbox"
                      checked={onlyMissingPicker}
                      onChange={(e) => setOnlyMissingPicker(e.target.checked)}
                    />
                    Só faltantes
                  </label>
                </div>

                <div
                  ref={suggestionsListRef}
                  className="rec-suggestions"
                  role="listbox"
                  aria-label="Lista de Treinadora"
                  onScroll={(e) => {
                    const target = e.currentTarget;
                    setPickerScrollTop(target.scrollTop);
                    if (target.clientHeight > 0 && target.clientHeight !== pickerViewportH) {
                      setPickerViewportH(target.clientHeight);
                    }
                  }}
                >
                  {trainerSuggestions.length === 0 ? (
                    <div className="rec-suggestions-empty">Nenhuma treinadora encontrado.</div>
                  ) : (
                    <div style={{ height: pickerTotalHeight, position: "relative" }}>
                      <div
                        style={{
                          position: "absolute",
                          top: pickerStartIdx * PICKER_ROW_HEIGHT,
                          left: 0,
                          right: 0,
                        }}
                      >
                        {visiblePickerSlice.map((p) => {
                          const isOwned = Boolean(collected[String(p.id)]);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              className="rec-suggestion-item"
                              onClick={() => handleSelectTrainer(p)}
                            >
                              {getTrainerDefaultImage(p.id) ? (<img src={getTcgCardImageUrl(getTrainerDefaultImage(p.id)!, "low")} alt=""
                                loading="lazy"
                               />) : (<TrainerFallbackArt trainer={TRAINERS_BY_ID[p.id]} />)}
                              <span className="rec-suggestion-num">{formatTrainerNumber(p.id)}</span>
                              <span className="rec-suggestion-name">{p.name}</span>
                              {isOwned && <span className="rec-owned-pill">Já tenho</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="rec-filters-grid">
          <label className="field rec-field-preset">
            {buyMode === "packs" ? "Produto (Brasil)" : "Tamanho do lote"}
            <select
              className="select-input"
              value={activeQty}
              onChange={(e) => {
                const v = Math.max(1, Number(e.target.value) || 1);
                if (buyMode === "packs") setPackQty(v);
                else setBulkQty(v);
              }}
            >
              {(buyMode === "packs" ? BR_PACK_PRESETS : BULK_CARD_PRESETS).map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
              {!(buyMode === "packs" ? BR_PACK_PRESETS : BULK_CARD_PRESETS).some(
                (p) => p.value === activeQty,
              ) && (
                <option value={activeQty}>
                  Personalizado ({activeQty} {buyMode === "packs" ? "boosters" : "cartas"})
                </option>
              )}
            </select>
          </label>

          <label className="field">
            Era
            <select
              className="select-input"
              value={era}
              onChange={(e) => setEra(e.target.value as EraFilter)}
            >
              {ERA_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {mode === "missing" && (
            <>
              <label className="field">
                Região
                <select
                  className="select-input"
                  aria-label="Filtrar por região"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value as TrainerRegionKey | "all")}
                >
                  <option value="all">Todas as regiões</option>
                  {TRAINER_REGION_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {TRAINER_REGIONS[k].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                Categoria
                <select
                  className="select-input"
                  aria-label="Filtrar por categoria"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as TrainerCategoryKey | "all")}
                >
                  <option value="all">Todas as categorias</option>
                  {TRAINER_CATEGORY_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {TRAINER_CATEGORIES[k].label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      </div>

      {/* Results Header */}
      {totalResults > 0 && (
        <div className="rec-results-meta">
          <span>
            {mode === "missing" ? (
              <>
                Ranking de <strong>{totalResults}</strong> coleções para{" "}
                <strong>{qtyLabel}</strong>
              </>
            ) : (
              <>
                <strong>{totalResults}</strong> coleções com{" "}
                <strong>{selectedTrainer?.name}</strong> em <strong>{qtyLabel}</strong>
              </>
            )}
          </span>
          {buyMode === "bulk" && (
            <span className="rec-bulk-note">Considerando apenas Comuns e Incomuns</span>
          )}
        </div>
      )}

      {/* Empty States */}
      {mode === "missing" && filteredMissingCount === 0 && (
        <div className="empty-state">
          <Sparkles size={34} />
          <h3>
            {regionFilter === "all" && categoryFilter === "all"
              ? "Parabéns! Sua coleção está completa!"
              : `Filtro completo neste fichário!`}
          </h3>
          <p>
            {regionFilter === "all" && categoryFilter === "all"
              ? "Todos os 1.025 Treinadora já estão marcados neste fichário."
              : "Escolha outra geração ou volte para Todas as gerações para ver recomendações."}
          </p>
        </div>
      )}

      {mode === "missing" && filteredMissingCount > 0 && missingResults.length === 0 && (
        <div className="empty-state">
          <Package size={34} />
          <h3>Nenhuma coleção encontrada neste filtro</h3>
          <p>
            {buyMode === "bulk"
              ? "Seus treinadoras faltantes não têm cartas Comuns/Incomuns nessa era. Tente mudar para Boosters lacrados ou Todas as eras."
              : "Tente alterar a era ou a geração selecionada."}
          </p>
        </div>
      )}

      {mode === "single" && !selectedTrainer && (
        <div className="empty-state">
          <Search size={34} />
          <h3>Escolha uma treinadora acima</h3>
          <p>
            Digite o nome ou número na busca para ver em quais coleções pt-BR ele é mais fácil de
            tirar.
          </p>
        </div>
      )}

      {mode === "single" && selectedTrainer && singleResults.length === 0 && (
        <div className="empty-state">
          <Package size={34} />
          <h3>Sem coleções correspondentes</h3>
          <p>
            {buyMode === "bulk"
              ? `${selectedTrainer.name} não aparece como Comum ou Incomum nessa era. Tente Boosters lacrados ou Todas as eras.`
              : `Não há impressões de ${selectedTrainer.name} nessa era no catálogo pt-BR.`}
          </p>
        </div>
      )}

      {/* Ranked Set List — Missing Species Mode */}
      {mode === "missing" && missingResults.length > 0 && (
        <div className="rec-set-list">
          {missingResults.slice(0, visibleSets).map((item, idx) => {
            const rank = idx + 1;
            const isExpanded = expandedSetId === item.set.id;
            const showAllSpecies = Boolean(expandedAllSpeciesIds[item.set.id]);
            const shownSpecies = showAllSpecies
              ? item.missingTrainers
              : item.missingTrainers.slice(0, SPECIES_PREVIEW_LIMIT);
            const hiddenCount = item.missingTrainers.length - shownSpecies.length;

            return (
              <article
                key={item.set.id}
                className={`rec-set-card ${rank <= 3 ? `top-${rank}` : ""} ${isExpanded ? "expanded" : ""}`}
              >
                <button
                  type="button"
                  className="rec-set-summary"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedSetId(isExpanded ? null : item.set.id)}
                >
                  <div className={`rec-rank ${rank <= 3 ? `rank-${rank}` : ""}`}>#{rank}</div>

                  <div className="rec-set-info">
                    <div className="rec-set-title-row">
                      <span className="rec-set-name">{item.set.name}</span>
                      <span className="rec-code-pill">{item.set.code}</span>
                    </div>
                    <div className="rec-set-sub">
                      <span>
                        {ERA_LABELS[item.set.era]} · {item.set.releaseYear}
                      </span>
                      <span className="rec-pack-pill">
                        {item.set.cardsPerPack} cartas/booster
                      </span>
                      {item.set.hasSubset && <span className="rec-subset-pill">+ Subcoleção</span>}
                    </div>
                    <div className="rec-set-breakdown">
                      {buyMode === "packs" ? (
                        <span>
                          <strong>{item.missingTotal}</strong> faltantes no set (
                          {item.missingEasyCount} Comuns/Incomuns · {item.missingRareCount} Raras+)
                        </span>
                      ) : (
                        <span>
                          <strong>{item.missingEasyCount}</strong> faltantes em Comum/Incomum
                          {item.missingRareCount > 0 && (
                            <> · {item.missingRareCount} apenas em booster lacrado</>
                          )}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rec-kpi">
                    <div className="rec-kpi-value">
                      ~{item.expectedNew.toFixed(1).replace(".", ",")} <span>novos</span>
                    </div>
                    <div className="rec-kpi-sub">
                      faixa típica: {item.rangeLow}–{item.rangeHigh}
                    </div>
                  </div>

                  <span className="rec-expand-icon" aria-hidden="true">
                    {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </span>
                </button>

                {isExpanded && (
                  <div className="rec-set-details">
                    <div className="rec-details-head">
                      <span>
                        treinadoras faltantes{" "}
                        {buyMode === "bulk" ? "em Comum/Incomum" : "nesta coleção"} (ordenados pela
                        maior chance):
                      </span>
                      <a
                        href={getLigaPokemonSetUrl(item.set.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm"
                        style={{ textDecoration: "none" }}
                      >
                        <ExternalLink size={13} /> Buscar coleção na LigaTreinadora
                      </a>
                    </div>

                    <div className="rec-species-grid">
                      {shownSpecies.map((sp) => {
                        const poke = TRAINERS_BY_ID[sp.trainerId];
                        if (!poke) return null;
                        const rarity = RARITY_BUCKET_META[sp.easiestBucket];
                        return (
                          <button
                            key={sp.trainerId}
                            type="button"
                            className="rec-species-chip"
                            onClick={() => onOpenTrainerDetails(poke)}
                            title={`Abrir ${poke.name} (${formatPercent(sp.probInQty)} em ${qtyLabel})`}
                          >
                            {getTrainerDefaultImage(poke.id) ? (<img src={getTcgCardImageUrl(getTrainerDefaultImage(poke.id)!, "low")} alt=""
                              loading="lazy"
                             />) : (<TrainerFallbackArt trainer={TRAINERS_BY_ID[poke.id]} />)}
                            <div className="rec-species-body">
                              <div className="rec-species-top">
                                <span className="rec-species-num">{formatTrainerNumber(poke.id)}</span>
                                <span className={getRarityPillClass(sp.easiestBucket)}>
                                  {rarity.shortLabel}
                                </span>
                              </div>
                              <div className="rec-species-name">{poke.name}</div>
                              <div className="rec-species-prob">
                                {formatPercent(sp.probInQty)}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {hiddenCount > 0 && (
                      <div className="rec-show-more-species">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            setExpandedAllSpeciesIds((prev) => ({
                              ...prev,
                              [item.set.id]: true,
                            }))
                          }
                        >
                          Mostrar todos os {item.missingTrainers.length} Treinadora
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Ranked Set List — Single Treinadora Mode */}
      {mode === "single" && selectedTrainer && singleResults.length > 0 && (
        <div className="rec-set-list">
          {singleResults.slice(0, visibleSets).map((item, idx) => {
            const rank = idx + 1;
            const isExpanded = expandedSetId === item.set.id;
            const easiestMeta = RARITY_BUCKET_META[item.easiestBucket];

            return (
              <article
                key={item.set.id}
                className={`rec-set-card ${rank <= 3 ? `top-${rank}` : ""} ${isExpanded ? "expanded" : ""}`}
              >
                <button
                  type="button"
                  className="rec-set-summary"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedSetId(isExpanded ? null : item.set.id)}
                >
                  <div className={`rec-rank ${rank <= 3 ? `rank-${rank}` : ""}`}>#{rank}</div>

                  <div className="rec-set-info">
                    <div className="rec-set-title-row">
                      <span className="rec-set-name">{item.set.name}</span>
                      <span className="rec-code-pill">{item.set.code}</span>
                    </div>
                    <div className="rec-set-sub">
                      <span>
                        {ERA_LABELS[item.set.era]} · {item.set.releaseYear}
                      </span>
                      <span className="rec-pack-pill">
                        {item.set.cardsPerPack} cartas/booster
                      </span>
                    </div>
                    <div className="rec-set-breakdown">
                      <span className={getRarityPillClass(item.easiestBucket)}>
                        {easiestMeta.label}
                      </span>{" "}
                      <span>
                        {item.easiestCount} {item.easiestCount === 1 ? "carta" : "cartas"} nesta
                        raridade · {item.totalPrintings} no total do set
                      </span>
                    </div>
                  </div>

                  <div className="rec-kpi">
                    <div className="rec-kpi-value">{formatPercent(item.probInQty)}</div>
                    <div className="rec-kpi-sub">
                      ~{formatExpectedUnits(item.expectedUnitsToFirst)} {unitPlural} em média
                    </div>
                  </div>

                  <span className="rec-expand-icon" aria-hidden="true">
                    {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </span>
                </button>

                {isExpanded && (
                  <div className="rec-set-details">
                    <div className="rec-printings-list">
                      {RARITY_BUCKET_META.map((meta) => {
                        const count = item.counts[meta.index];
                        if (count <= 0) return null;
                        return (
                          <span key={meta.key} className="rec-printing-item">
                            <span className={getRarityPillClass(meta.index)}>{meta.label}</span>
                            <strong>{count}</strong>
                          </span>
                        );
                      })}
                    </div>

                    <div className="rec-details-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onOpenTrainerDetails(selectedTrainer)}
                      >
                        Abrir detalhes de {selectedTrainer.name}
                      </button>
                      <a
                        href={getLigaPokemonSearchUrl(selectedTrainer)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm"
                        style={{ textDecoration: "none" }}
                      >
                        <ExternalLink size={13} /> Ver {selectedTrainer.name} na LigaTreinadora
                      </a>
                      <a
                        href={getLigaPokemonSetUrl(item.set.name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-sm"
                        style={{ textDecoration: "none" }}
                      >
                        <ExternalLink size={13} /> Coleção na LigaTreinadora
                      </a>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {visibleSets < totalResults && (
        <div className="load-more-wrap">
          <button
            type="button"
            className="btn"
            onClick={() => setVisibleSets((prev) => Math.min(prev + SETS_PAGE_SIZE, totalResults))}
          >
            Mostrar mais coleções ({totalResults - visibleSets} restantes)
          </button>
        </div>
      )}
    </section>
  );
}
