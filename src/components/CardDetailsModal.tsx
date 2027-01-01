import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  BookMarked,
  Check,
  ChevronDown,
  ExternalLink,
  Image as ImageIcon,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { TrainerFallbackArt } from "@/components/TrainerCard";
import {
  TRAINER_CATEGORIES,
  TRAINER_REGIONS,
  formatTrainerNumber,
  getTrainerDefaultImage,
  type TrainerEntry,
} from "@/data/trainers";
import {
  getTrainerBinderSlot,
  normalizeCustomBinderPosition,
  type BinderLayoutSettings,
  type CustomBinderPosition,
} from "@/lib/binder-layout";
import type { CardDetails } from "@/lib/local-store";
import { CARD_LANGUAGES, CARD_RARITIES, normalizeCardLanguage } from "@/lib/tcg-options";
import {
  buildCardImageCandidates,
  fetchTcgCardDetail,
  formatSelectedSetName,
  getLigaPokemonSearchUrl,
  getPokemonOfficialTcgSearchUrl,
  getTcgCardImageFallbackUrl,
  getTcgCardImageUrl,
  mapTcgDexRarity,
  matchesTcgCardQuery,
  searchTcgCardsForTrainer,
  type TcgDexCardSummary,
  type TcgPickerMode,
} from "@/lib/tcgdex";

interface ZoomedCardState {
  card?: TcgDexCardSummary;
  title: string;
  subtitle: string;
  candidates: string[];
}

interface CardImageWithFallbackProps {
  candidates: string[];
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  fallbackTrainer?: TrainerEntry;
  onResolvedUrl?: (url: string) => void;
}

function CardImageWithFallback({
  candidates,
  alt,
  className,
  loading = "lazy",
  fallbackTrainer,
  onResolvedUrl,
}: CardImageWithFallbackProps) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const candidatesKey = candidates.join("|");

  useEffect(() => {
    setAttemptIndex(0);
  }, [candidatesKey]);

  const currentSrc = candidates[attemptIndex];

  if (!currentSrc) {
    if (!fallbackTrainer) return null;
    const defImg = getTrainerDefaultImage(fallbackTrainer.id);
    return (
      <div className="tcg-picker-no-img">
        {defImg ? (
          <img src={getTcgCardImageUrl(defImg, "low")} alt={fallbackTrainer.name} />
        ) : (
          <TrainerFallbackArt trainer={fallbackTrainer} />
        )}
        <span>Sem scan</span>
      </div>
    );
  }

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      loading={loading}
      onLoad={() => onResolvedUrl?.(currentSrc)}
      onError={() => setAttemptIndex((i) => i + 1)}
    />
  );
}

function parsePositiveIntInput(raw: string, max: number): number | undefined {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return undefined;
  const parsed = parseInt(digits, 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > max) return undefined;
  return parsed;
}

interface CardDetailsModalProps {
  trainer: TrainerEntry | null;
  details?: CardDetails;
  collected: Record<string, CardDetails>;
  customPositions?: Record<string, CustomBinderPosition>;
  binderLayout: BinderLayoutSettings;
  onClose: () => void;
  onSave: (trainerId: number, details: CardDetails, markCollected: boolean) => void;
  onSaveCustomPosition: (trainerId: number, position: CustomBinderPosition | null) => void;
  onFindInBoosters?: (trainer: TrainerEntry) => void;
}

const PICKER_PAGE_SIZE = 48;

export function CardDetailsModal({
  trainer,
  details,
  customPositions,
  binderLayout,
  onClose,
  onSave,
  onSaveCustomPosition,
  onFindInBoosters,
}: CardDetailsModalProps) {
  const [language, setLanguage] = useState("");
  const [rarity, setRarity] = useState("");
  const [reverseHolo, setReverseHolo] = useState(false);
  const [firstEdition, setFirstEdition] = useState(false);
  const [wantUpgrade, setWantUpgrade] = useState(false);
  const [forTrade, setForTrade] = useState(false);
  const [setName, setSetName] = useState("");
  const [notes, setNotes] = useState("");
  const [customBinderInput, setCustomBinderInput] = useState("");
  const [customPageInput, setCustomPageInput] = useState("");
  const [showLocationEditor, setShowLocationEditor] = useState(false);

  // Carta real TCGdex
  const [cardId, setCardId] = useState<string | undefined>(undefined);
  const [cardName, setCardName] = useState<string | undefined>(undefined);
  const [cardImage, setCardImage] = useState<string | undefined>(undefined);
  const [cardLang, setCardLang] = useState<"pt" | "en">("pt");

  const [showPicker, setShowPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState<TcgPickerMode>("all");
  const [pickerFilter, setPickerFilter] = useState("");
  const [pickerVisibleCount, setPickerVisibleCount] = useState(PICKER_PAGE_SIZE);
  const [loadingCards, setLoadingCards] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [tcgCards, setTcgCards] = useState<TcgDexCardSummary[]>([]);
  const [enOnlyCount, setEnOnlyCount] = useState(0);
  const [zoomedCard, setZoomedCard] = useState<ZoomedCardState | null>(null);
  const pickerReqIdRef = useRef(0);
  const resolvedUrlsRef = useRef<Record<string, string>>({});

  const trainerId = trainer?.id ?? null;

  useEffect(() => {
    if (!trainer) return;
    const savedPos = customPositions?.[String(trainer.id)];
    pickerReqIdRef.current++;
    resolvedUrlsRef.current = {};
    setLanguage(normalizeCardLanguage(details?.language));
    setRarity(details?.rarity ?? "");
    setReverseHolo(Boolean(details?.reverseHolo));
    setFirstEdition(Boolean(details?.firstEdition));
    setWantUpgrade(Boolean(details?.wantUpgrade));
    setForTrade(Boolean(details?.forTrade));
    setSetName(details?.setName ?? "");
    setNotes(details?.notes ?? "");
    setCustomBinderInput(savedPos?.binderNumber ? String(savedPos.binderNumber) : "");
    setCustomPageInput(savedPos?.pageNumber ? String(savedPos.pageNumber) : "");
    setShowLocationEditor(false);
    setCardId(details?.cardId);
    setCardName(details?.cardName);
    setCardImage(details?.cardImage);
    setCardLang(details?.cardLang ?? "pt");
    setShowPicker(false);
    setPickerMode("all");
    setPickerFilter("");
    setPickerVisibleCount(PICKER_PAGE_SIZE);
    setLoadingCards(false);
    setPickerError(null);
    setTcgCards([]);
    setEnOnlyCount(0);
    setZoomedCard(null);
  }, [trainerId]);

  useEffect(() => {
    setPickerVisibleCount(PICKER_PAGE_SIZE);
  }, [pickerFilter, pickerMode]);

  useEffect(() => {
    if (!zoomedCard) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.stopImmediatePropagation();
        setZoomedCard(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [zoomedCard]);

  async function loadTcgDexCards(targetMode: TcgPickerMode) {
    if (!trainer) return;
    const reqId = ++pickerReqIdRef.current;
    setLoadingCards(true);
    setPickerError(null);
    try {
      const res = await searchTcgCardsForTrainer(trainer, targetMode);
      if (pickerReqIdRef.current !== reqId) return;
      setTcgCards(res.cards);
      setEnOnlyCount(res.totalEnOnlyImages);
      if (res.cards.length === 0) {
        setPickerError("Nenhuma carta encontrada na TCGdex para esta treinadora (ou exclusiva JP).");
      }
    } catch {
      if (pickerReqIdRef.current !== reqId) return;
      setPickerError(
        "Não foi possível consultar a TCGdex agora (verifique sua conexão com a internet).",
      );
    } finally {
      if (pickerReqIdRef.current === reqId) {
        setLoadingCards(false);
      }
    }
  }

  function openCardPicker() {
    const next = !showPicker;
    setShowPicker(next);
    if (next && tcgCards.length === 0) {
      void loadTcgDexCards(pickerMode);
    }
  }

  function getHighResCandidatesForCard(card: TcgDexCardSummary): string[] {
    const resolved = resolvedUrlsRef.current[card.id];
    const fromCard = buildCardImageCandidates({
      image: card.image,
      setId: card.setId,
      localId: card.localId,
      serie: card.serie,
      preferPt: card.lang === "pt" || card.hasPtImage,
      quality: "high",
    });
    const list: string[] = [];
    if (resolved) {
      list.push(getTcgCardImageUrl(resolved, "high"), resolved);
    }
    list.push(...fromCard);
    if (card.fallbackImages?.length) {
      list.push(...card.fallbackImages);
    }
    return Array.from(new Set(list.filter(Boolean)));
  }

  function handleZoomPickerCard(card: TcgDexCardSummary) {
    setZoomedCard({
      card,
      title: card.name,
      subtitle: `${formatSelectedSetName(card.setName, card.displayNumber, card.setCode)}${!card.hasPtImage ? " · Scan EN" : ""}`,
      candidates: getHighResCandidatesForCard(card),
    });
  }

  function handleZoomSelectedBanner() {
    if (!trainer || !cardImage) return;
    const matchedCard = cardId ? tcgCards.find((c) => c.id === cardId) : undefined;
    const candidates = matchedCard
      ? getHighResCandidatesForCard(matchedCard)
      : Array.from(
          new Set(
            [
              getTcgCardImageUrl(cardImage, "high"),
              cardImage,
              getTcgCardImageFallbackUrl(cardImage, "high"),
              getTcgCardImageFallbackUrl(cardImage, "low"),
            ].filter(Boolean),
          ),
        );
    setZoomedCard({
      title: cardName ?? trainer.name,
      subtitle: [setName, cardId].filter(Boolean).join(" · "),
      candidates,
    });
  }

  async function handleSelectTcgCard(card: TcgDexCardSummary, explicitImageUrl?: string) {
    const chosenImage =
      explicitImageUrl ??
      resolvedUrlsRef.current[card.id] ??
      card.image ??
      card.fallbackImages[0];
    setCardId(card.id);
    setCardName(card.name);
    setCardImage(chosenImage);
    setCardLang(card.lang);
    setSetName(formatSelectedSetName(card.setName, card.displayNumber, card.setCode));
    if (pickerMode === "pt" || pickerMode === "en" || !language) {
      setLanguage(card.lang === "pt" ? "pt-BR" : "en-US");
    }
    setShowPicker(false);
    setZoomedCard(null);

    // Busca detalhes completos em segundo plano para preencher Raridade e refinar Set PT
    const detail = await fetchTcgCardDetail(card.id, card.lang);
    if (detail) {
      if (detail.set?.name && (card.lang === "pt" || card.setName === card.setId)) {
        setSetName(formatSelectedSetName(detail.set.name, card.displayNumber, card.setCode));
      }
      const mapped = mapTcgDexRarity(detail.rarity);
      if (mapped) setRarity(mapped);
    }
  }

  if (!trainer) return null;

  const isCollected = Boolean(details);
  const regionMeta = TRAINER_REGIONS[trainer.region];
  const catMeta = TRAINER_CATEGORIES[trainer.category];
  const region = regionMeta.label;
  const defaultImgBase = getTrainerDefaultImage(trainer.id);
  const defaultSlotPos = getTrainerBinderSlot(trainer.id, binderLayout);
  const savedCustomPos = customPositions?.[String(trainer.id)];
  const draftRawPos: CustomBinderPosition = {
    binderNumber: parsePositiveIntInput(customBinderInput, 999),
    pageNumber: parsePositiveIntInput(customPageInput, 9999),
  };
  const normalizedDraftPos = normalizeCustomBinderPosition(
    draftRawPos,
    defaultSlotPos,
    binderLayout,
  );
  const effectiveSlotPos = getTrainerBinderSlot(
    trainer.id,
    binderLayout,
    normalizedDraftPos ?? undefined,
  );
  const hasSavedOrDraftCustom = Boolean(
    savedCustomPos || customBinderInput.trim() || customPageInput.trim(),
  );
  const hasUnsavedLocationChange =
    (normalizedDraftPos?.binderNumber ?? undefined) !==
      (savedCustomPos?.binderNumber ?? undefined) ||
    (normalizedDraftPos?.pageNumber ?? undefined) !==
      (savedCustomPos?.pageNumber ?? undefined);



  const filteredPickerCards = pickerFilter.trim()
    ? tcgCards.filter((c) => matchesTcgCardQuery(c, pickerFilter))
    : tcgCards;
  const visiblePickerCards = filteredPickerCards.slice(0, pickerVisibleCount);

  function buildCardDetailsPayload(): CardDetails {
    return {
      language: normalizeCardLanguage(language) || undefined,
      rarity: rarity || undefined,
      reverseHolo: reverseHolo || undefined,
      firstEdition: firstEdition || undefined,
      wantUpgrade: wantUpgrade || undefined,
      forTrade: forTrade || undefined,
      setName: setName.trim() || undefined,
      notes: notes.trim() || undefined,
      cardId,
      cardName,
      cardImage,
      cardLang: cardImage ? cardLang : undefined,
      collectedAt: details?.collectedAt ?? new Date().toISOString(),
    };
  }

  function handleResetLocation() {
    setCustomBinderInput("");
    setCustomPageInput("");
    if (trainer) {
      onSaveCustomPosition(trainer.id, null);
    }
  }

  function commitCustomPositionIfChanged() {
    if (trainer && hasUnsavedLocationChange) {
      onSaveCustomPosition(trainer.id, normalizedDraftPos);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!trainer) return;
    commitCustomPositionIfChanged();
    onSave(trainer.id, buildCardDetailsPayload(), true);
    onClose();
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-details-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-lg">
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <div className="poke-art-box tcg-card-box" style={{ width: 64, height: 88 }}>
              {defaultImgBase ? (
                <img
                  src={getTcgCardImageUrl(defaultImgBase, "low")}
                  alt={trainer.name}
                  className="poke-tcg-art"
                />
              ) : (
                <TrainerFallbackArt trainer={trainer} />
              )}
            </div>
            <div>
              <div className="poke-meta-row">
                <span className="poke-num">{formatTrainerNumber(trainer.id)}</span>
                <span className="poke-region" style={{ color: regionMeta.color, fontWeight: 700 }}>
                  {region}
                </span>
              </div>
              <h2 id="card-details-title" className="modal-title" style={{ marginTop: 2 }}>
                {trainer.name}
              </h2>
              {(trainer.nameEn !== trainer.name || (trainer.cardNamePt && trainer.cardNamePt !== trainer.name)) && (
                <div className="poke-name-en">
                  {trainer.nameEn}
                  {trainer.cardNamePt && trainer.cardNamePt !== trainer.name
                    ? ` · PT: ${trainer.cardNamePt}`
                    : ""}
                </div>
              )}
              <div className="poke-types" style={{ marginTop: 4 }}>
                <span
                  className="type-pill"
                  style={{ backgroundColor: catMeta.bg, color: catMeta.fg }}
                >
                  {catMeta.label}
                </span>
                {trainer.isAdded && (
                  <span className="added-pill">+Adicionada</span>
                )}
              </div>
              <div className={`slot-hint-inline ${effectiveSlotPos.isCustom ? "custom" : ""}`}>
                {effectiveSlotPos.fullLabel}
              </div>
            </div>
          </div>

          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className={`modal-collection-bar ${isCollected ? "is-collected" : ""}`}>
          <span className={`collection-status-pill ${isCollected ? "collected" : ""}`}>
            {isCollected ? (
              <>
                <Check size={13} strokeWidth={3} /> Na coleção
              </>
            ) : (
              "Ainda não está na coleção"
            )}
          </span>

          {isCollected ? (
            <button
              type="button"
              id="btn-modal-toggle-collected"
              className="btn btn-danger btn-sm"
              onClick={() => onSave(trainer.id, {}, false)}
            >
              <Trash2 size={14} /> Remover da coleção
            </button>
          ) : (
            <button
              type="button"
              id="btn-modal-toggle-collected"
              className="btn btn-collected btn-sm"
              onClick={() => {
                commitCustomPositionIfChanged();
                onSave(trainer.id, buildCardDetailsPayload(), true);
              }}
            >
              <Check size={14} strokeWidth={3} /> Adicionar à coleção
            </button>
          )}
        </div>

        {(trainer.variations.length > 0 || trainer.note) && (
          <div className="variations-box">
            <div className="variations-box-title">
              <span>
                <strong>Variações neste único espaço</strong>
                {trainer.variations.length > 0 && ` (${trainer.variations.length})`}
              </span>
              <span className="variations-box-hint">Qualquer uma completa este slot</span>
            </div>
            {trainer.variations.length > 0 && (
              <div className="variations-chip-list">
                {trainer.variations.map((v, idx) => (
                  <span key={`${v.label}-${idx}`} className="variation-detail-chip" title={v.note ?? v.labelEn}>
                    {v.label}
                    {v.labelEn && v.labelEn !== v.label && (
                      <small> ({v.labelEn})</small>
                    )}
                  </span>
                ))}
              </div>
            )}
            {trainer.note && (
              <p className="variations-note">{trainer.note}</p>
            )}
          </div>
        )}

        {/* Atalhos rápidos externos (LigaPokémon & Pokémon.com BR) */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
          <a
            href={getLigaPokemonSearchUrl(trainer)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: "none" }}
          >
            <ExternalLink size={13} /> Ver na LigaPokémon
          </a>
          <a
            href={getPokemonOfficialTcgSearchUrl(trainer)}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: "none" }}
          >
            <ExternalLink size={13} /> Cartas Pokémon.com BR
          </a>
          <button type="button" className="btn btn-sm" onClick={openCardPicker}>
            <ImageIcon size={13} />
            {cardImage ? "Trocar carta real (TCGdex)" : "Escolher carta real (pt-BR / en-US)"}
          </button>
          {onFindInBoosters && (
            <button
              type="button"
              id="btn-modal-find-boosters"
              className="btn btn-sm"
              onClick={() => onFindInBoosters(trainer)}
            >
              <Package size={13} /> Onde tirar (Boosters)
            </button>
          )}
        </div>

        {/* Preview da carta real selecionada */}
        {cardImage && (
          <div className="selected-tcg-banner">
            <button
              type="button"
              className="selected-tcg-thumb-btn"
              onClick={handleZoomSelectedBanner}
              title="Ampliar carta"
              aria-label={`Ampliar ${cardName ?? trainer.name}`}
            >
              <CardImageWithFallback
                candidates={Array.from(
                  new Set(
                    [
                      getTcgCardImageUrl(cardImage, "low"),
                      cardImage,
                      getTcgCardImageFallbackUrl(cardImage, "low"),
                      ...(cardId
                        ? (tcgCards.find((c) => c.id === cardId)?.fallbackImages ?? [])
                        : []),
                    ].filter(Boolean),
                  ),
                )}
                alt={cardName ?? trainer.name}
                className="selected-tcg-thumb"
                fallbackTrainer={trainer}
              />
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>
                {cardName ?? trainer.name}
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                Carta TCG selecionada {cardId ? `· ${cardId}` : ""}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.4rem" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleZoomSelectedBanner}
                >
                  <ZoomIn size={13} /> Ampliar
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setShowPicker(true);
                    if (tcgCards.length === 0) void loadTcgDexCards(pickerMode);
                  }}
                >
                  Trocar
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCardId(undefined);
                    setCardName(undefined);
                    setCardImage(undefined);
                  }}
                >
                  Remover foto da carta
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Seletor de cartas reais via TCGdex */}
        {showPicker && (
          <div className="modal-section" style={{ background: "var(--bg)" }}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.45rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                <strong style={{ fontSize: "0.82rem" }} id="tcg-picker-heading">
                  Cartas TCG
                </strong>
                {!loadingCards && tcgCards.length > 0 && (
                  <span className="tcg-picker-count-badge">
                    {pickerFilter.trim()
                      ? `${filteredPickerCards.length} de ${tcgCards.length} versões`
                      : `${tcgCards.length} ${tcgCards.length === 1 ? "versão encontrada" : "versões encontradas"}`}
                  </span>
                )}
              </div>
              <div className="segmented" role="group" aria-label="Idioma do catálogo de cartas">
                <button
                  type="button"
                  className={pickerMode === "all" ? "active" : ""}
                  onClick={() => {
                    setPickerMode("all");
                    void loadTcgDexCards("all");
                  }}
                >
                  Todas (pt-BR + en-US)
                </button>
                <button
                  type="button"
                  className={pickerMode === "pt" ? "active" : ""}
                  onClick={() => {
                    setPickerMode("pt");
                    void loadTcgDexCards("pt");
                  }}
                >
                  🇧🇷 pt-BR
                </button>
                <button
                  type="button"
                  className={pickerMode === "en" ? "active" : ""}
                  onClick={() => {
                    setPickerMode("en");
                    void loadTcgDexCards("en");
                  }}
                >
                  🇺🇸 en-US
                </button>
              </div>
            </div>

            {pickerMode === "all" && enOnlyCount > 0 && !loadingCards && (
              <p className="tcg-picker-note">
                Coleções antigas/promos sem scan PT-BR na TCGdex aparecem com imagem em inglês (EN).
              </p>
            )}

            <div className="search-wrap" style={{ minWidth: 0 }}>
              <Search size={14} className="search-icon" />
              <input
                id="tcg-picker-search"
                type="text"
                className="search-input"
                style={{ minHeight: 34, fontSize: "0.82rem" }}
                placeholder="Filtrar por nº, sigla, nome ou coleção (ex.: DLR, 025/103, 58/102, SM108, promo)..."
                value={pickerFilter}
                onChange={(e) => setPickerFilter(e.target.value)}
              />
              {pickerFilter && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setPickerFilter("")}
                  aria-label="Limpar filtro de cartas"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {loadingCards ? (
              <div
                style={{
                  padding: "1.25rem",
                  textAlign: "center",
                  fontSize: "0.82rem",
                  color: "var(--text-muted)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.45rem",
                }}
              >
                <RefreshCw size={15} className="spin" /> Buscando todas as cartas na TCGdex...
              </div>
            ) : pickerError ? (
              <div className="alert-box alert-error">{pickerError}</div>
            ) : filteredPickerCards.length === 0 ? (
              <div
                style={{
                  padding: "1rem",
                  textAlign: "center",
                  fontSize: "0.8rem",
                  color: "var(--text-muted)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "0.45rem",
                }}
              >
                <span>Nenhuma carta corresponde ao filtro &ldquo;{pickerFilter}&rdquo;.</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setPickerFilter("")}
                >
                  Limpar filtro
                </button>
              </div>
            ) : (
              <>
                <div className="tcg-picker-grid">
                  {visiblePickerCards.map((card) => {
                    const thumbCandidates = Array.from(
                      new Set([
                        ...buildCardImageCandidates({
                          image: card.image,
                          setId: card.setId,
                          localId: card.localId,
                          serie: card.serie,
                          preferPt: card.lang === "pt" || card.hasPtImage,
                          quality: "low",
                        }),
                        ...(card.fallbackImages ?? []),
                      ]),
                    );
                    return (
                      <div key={`${card.lang}:${card.id}`} className="tcg-picker-card-wrap">
                        <button
                          type="button"
                          className={`tcg-picker-item ${cardId === card.id ? "selected" : ""}`}
                          onClick={() => void handleSelectTcgCard(card)}
                        >
                          <CardImageWithFallback
                            candidates={thumbCandidates}
                            alt={card.name}
                            loading="lazy"
                            fallbackTrainer={trainer}
                            onResolvedUrl={(url) => {
                              resolvedUrlsRef.current[card.id] = url;
                            }}
                          />
                          <span
                            className="tcg-picker-caption"
                            title={`${card.name} · ${card.setName} (${card.displayNumber})`}
                          >
                            {card.name}
                          </span>
                          <span
                            className="tcg-picker-sub"
                            title={`${card.setName}${card.setCode ? ` (${card.setCode})` : ""}`}
                          >
                            {card.setName}
                          </span>
                          <div className="tcg-picker-meta-row">
                            <span className="tcg-picker-num">
                              {card.setCode ? `${card.setCode} · ` : ""}
                              {card.displayNumber}
                            </span>
                            {!card.hasPtImage && pickerMode === "all" && (
                              <span className="tcg-picker-lang-badge">EN</span>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          className="tcg-zoom-btn"
                          title={`Ampliar ${card.name}`}
                          aria-label={`Ampliar ${card.name} (${card.displayNumber})`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleZoomPickerCard(card);
                          }}
                        >
                          <ZoomIn size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {pickerVisibleCount < filteredPickerCards.length && (
                  <div className="tcg-picker-footer">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        setPickerVisibleCount((c) => c + PICKER_PAGE_SIZE)
                      }
                    >
                      Mostrar mais ({filteredPickerCards.length - pickerVisibleCount} restantes)
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setPickerVisibleCount(filteredPickerCards.length)}
                    >
                      Mostrar todas ({filteredPickerCards.length})
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
          <div className="grid-2">
            <label className="field">
              Idioma da carta
              <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                {CARD_LANGUAGES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              Raridade
              <select value={rarity} onChange={(e) => setRarity(e.target.value)}>
                {CARD_RARITIES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid-2">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={reverseHolo}
                onChange={(e) => setReverseHolo(e.target.checked)}
              />
              Reverse Holo
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={firstEdition}
                onChange={(e) => setFirstEdition(e.target.checked)}
              />
              1ª Edição
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={wantUpgrade}
                onChange={(e) => setWantUpgrade(e.target.checked)}
              />
              <Star size={14} color="#d97706" fill={wantUpgrade ? "#d97706" : "none"} />
              Quero upgrade (arte/raridade)
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={forTrade}
                onChange={(e) => setForTrade(e.target.checked)}
              />
              <ArrowLeftRight size={14} color="#2563eb" />
              Repetida para troca
            </label>
          </div>

          <div className="location-override-box">
            <button
              type="button"
              id="btn-toggle-location-panel"
              className="location-override-toggle"
              aria-expanded={showLocationEditor}
              onClick={() => setShowLocationEditor((v) => !v)}
            >
              <div className="location-override-title">
                <BookMarked size={14} color="var(--primary)" />
                <span>Posição na pasta física</span>
                <span className={`location-badge ${effectiveSlotPos.isCustom ? "custom" : ""}`}>
                  {effectiveSlotPos.isCustom
                    ? `Personalizado · ${effectiveSlotPos.shortLabel}`
                    : "Padrão"}
                </span>
              </div>
              <ChevronDown
                size={15}
                className={`location-override-chevron ${showLocationEditor ? "open" : ""}`}
                aria-hidden="true"
              />
            </button>

            {showLocationEditor && (
              <div className="location-override-body">
                <div className="location-override-head">
                  <p className="location-override-default">
                    Padrão automático: {defaultSlotPos.fullLabel}
                  </p>
                  <button
                    type="button"
                    id="btn-reset-card-location"
                    className="btn btn-ghost btn-sm"
                    disabled={!hasSavedOrDraftCustom}
                    onClick={handleResetLocation}
                    title="Voltar pasta e página desta carta ao cálculo automático padrão"
                  >
                    <RotateCcw size={13} /> Redefinir para padrão
                  </button>
                </div>

                <div className="grid-2">
                  <label className="field">
                    Nº da Pasta
                    <input
                      id="input-custom-binder"
                      type="number"
                      min={1}
                      max={999}
                      inputMode="numeric"
                      placeholder={`Padrão: ${defaultSlotPos.binderNumber}`}
                      value={customBinderInput}
                      onChange={(e) => setCustomBinderInput(e.target.value.replace(/[^\d]/g, ""))}
                    />
                  </label>

                  <label className="field">
                    Nº da Página
                    <input
                      id="input-custom-page"
                      type="number"
                      min={1}
                      max={9999}
                      inputMode="numeric"
                      placeholder={`Padrão: ${defaultSlotPos.pageInBinder}`}
                      value={customPageInput}
                      onChange={(e) => setCustomPageInput(e.target.value.replace(/[^\d]/g, ""))}
                    />
                  </label>
                </div>

                {hasUnsavedLocationChange && (
                  <div className="location-override-actions">
                    <button
                      type="button"
                      id="btn-save-card-location"
                      className="btn btn-sm"
                      onClick={() => onSaveCustomPosition(trainer.id, normalizedDraftPos)}
                    >
                      <Check size={13} /> Salvar posição
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <label className="field">
            Coleção / Set (opcional)
            <input
              type="text"
              placeholder="Ex.: 151, Fenda Paradoxal, Evoluções Prismáticas..."
              value={setName}
              onChange={(e) => setSetName(e.target.value)}
            />
          </label>

          <label className="field">
            Observações (opcional)
            <textarea
              rows={2}
              placeholder="Ex.: Estado NM, Pasta 1, Full Art..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>

          <div className="modal-footer" style={{ justifyContent: "flex-end" }}>
            <div style={{ display: "flex", gap: "0.45rem" }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary">
                <Check size={16} /> {isCollected ? "Salvar detalhes" : "Adicionar e salvar"}
              </button>
            </div>
          </div>
        </form>
      </div>
      {zoomedCard && (
        <div
          className="card-lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Visualização ampliada de ${zoomedCard.title}`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomedCard(null);
          }}
        >
          <div className="card-lightbox-panel" onClick={(e) => e.stopPropagation()}>
            <CardImageWithFallback
              candidates={zoomedCard.candidates}
              alt={zoomedCard.title}
              className="card-lightbox-img"
              loading="eager"
              fallbackTrainer={trainer}
              onResolvedUrl={(url) => {
                if (zoomedCard.card && !resolvedUrlsRef.current[zoomedCard.card.id]) {
                  resolvedUrlsRef.current[zoomedCard.card.id] = url;
                }
              }}
            />
            <div className="card-lightbox-meta">
              <div className="card-lightbox-title">{zoomedCard.title}</div>
              {zoomedCard.subtitle && (
                <div className="card-lightbox-subtitle">{zoomedCard.subtitle}</div>
              )}
            </div>
            <div className="card-lightbox-actions">
              {zoomedCard.card && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleSelectTcgCard(zoomedCard.card!)}
                >
                  <Check size={16} /> Selecionar esta carta
                </button>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => setZoomedCard(null)}
              >
                <X size={16} /> Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
