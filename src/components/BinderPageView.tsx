import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Search,
  Star,
} from "lucide-react";
import { TrainerFallbackArt } from "@/components/TrainerCard";
import {
  TRAINERS,
  TRAINER_LETTERS,
  formatTrainerNumber,
  getTrainerDefaultImage,
  type TrainerEntry,
} from "@/data/trainers";
import {
  getColsPerPage,
  getSlotsPerPage,
  getTrainerBinderSlot,
  type BinderLayoutSettings,
  type CustomBinderPosition,
} from "@/lib/binder-layout";
import type { CardDetails } from "@/lib/local-store";
import { getTcgCardImageFallbackUrl, getTcgCardImageUrl } from "@/lib/tcgdex";

interface BinderPageViewProps {
  collected: Record<string, CardDetails>;
  customPositions?: Record<string, CustomBinderPosition>;
  settings: BinderLayoutSettings;
  displayArt: "default" | "tcg";
  letterFilter: string;
  onUpdateSettings: (partial: Partial<BinderLayoutSettings>) => void;
  onToggle: (trainerId: number) => void;
  onEditDetails: (trainer: TrainerEntry) => void;
}

function BinderPocket({
  trainer,
  details,
  customPosition,
  settings,
  slotNumber,
  displayArt,
  onToggle,
  onEditDetails,
}: {
  trainer: TrainerEntry | null;
  details?: CardDetails;
  customPosition?: CustomBinderPosition;
  settings: BinderLayoutSettings;
  slotNumber: number;
  displayArt: "default" | "tcg";
  onToggle: (id: number) => void;
  onEditDetails: (trainer: TrainerEntry) => void;
}) {
  const [fallbackLevel, setFallbackLevel] = useState(0);

  useEffect(() => {
    setFallbackLevel(0);
  }, [trainer?.id, details?.cardImage, displayArt]);

  if (!trainer) {
    return (
      <div className="binder-pocket empty-pad" aria-hidden="true">
        <span className="pocket-slot-num">#{slotNumber}</span>
        <span className="pocket-empty-label">Espaço livre</span>
      </div>
    );
  }

  const isCollected = Boolean(details);
  const useUserTcgCard = displayArt === "tcg" && Boolean(details?.cardImage);
  const defaultImgBase = getTrainerDefaultImage(trainer.id);
  const customSlot = customPosition
    ? getTrainerBinderSlot(trainer.id, settings, customPosition)
    : null;

  let imgSrc: string | null = null;
  if (useUserTcgCard && details?.cardImage) {
    if (fallbackLevel === 0) imgSrc = getTcgCardImageUrl(details.cardImage, "low");
    else if (fallbackLevel === 1) imgSrc = getTcgCardImageFallbackUrl(details.cardImage, "low");
    else if (fallbackLevel === 2 && defaultImgBase) imgSrc = getTcgCardImageUrl(defaultImgBase, "low");
  } else if (defaultImgBase) {
    if (fallbackLevel === 0) imgSrc = getTcgCardImageUrl(defaultImgBase, "low");
    else if (fallbackLevel === 1) imgSrc = getTcgCardImageFallbackUrl(defaultImgBase, "low");
  }

  return (
    <div
      className={`binder-pocket ${isCollected ? "collected" : "missing"} ${imgSrc ? "has-tcg-art" : ""}`}
      role="button"
      aria-label={`Abrir configurações de ${trainer.name}`}
      tabIndex={0}
      onClick={() => onEditDetails(trainer)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEditDetails(trainer);
        }
      }}
    >
      <div className="pocket-top">
        <span className="pocket-slot-num">#{slotNumber}</span>
        <span className="pocket-dex">{formatTrainerNumber(trainer.id)}</span>
      </div>

      <div className="pocket-art-wrap">
        {customSlot?.isCustom && (
          <span className="pocket-custom-loc" title={customSlot.fullLabel}>
            {customSlot.shortLabel}
          </span>
        )}
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={trainer.name}
            loading="lazy"
            decoding="async"
            className="pocket-tcg-img"
            onError={() => setFallbackLevel((v) => Math.min(v + 1, 3))}
          />
        ) : (
          <TrainerFallbackArt trainer={trainer} />
        )}
        {(details?.wantUpgrade || details?.forTrade) && (
          <div className="pocket-flags">
            {details.wantUpgrade && (
              <span className="pocket-flag upgrade" title="Buscando upgrade">
                <Star size={10} fill="currentColor" />
              </span>
            )}
            {details.forTrade && (
              <span className="pocket-flag trade" title="Disponível para troca">
                <ArrowLeftRight size={10} />
              </span>
            )}
          </div>
        )}
        <button
          type="button"
          className={`pocket-check-badge ${isCollected ? "checked" : ""}`}
          role="checkbox"
          aria-checked={isCollected}
          title={
            isCollected
              ? `Remover ${trainer.name} da coleção`
              : `Adicionar ${trainer.name} à coleção`
          }
          aria-label={
            isCollected
              ? `Remover ${trainer.name} da coleção`
              : `Adicionar ${trainer.name} à coleção`
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggle(trainer.id);
          }}
        >
          <Check size={12} strokeWidth={3} />
        </button>
      </div>

      <div className="pocket-footer">
        <div className="pocket-name" title={trainer.name}>
          {trainer.name}
        </div>
      </div>
    </div>
  );
}

export function BinderPageView({
  collected,
  customPositions,
  settings,
  displayArt,
  letterFilter,
  onUpdateSettings,
  onToggle,
  onEditDetails,
}: BinderPageViewProps) {
  const slotsPerPage = getSlotsPerPage(settings.preset);
  const cols = getColsPerPage(settings.preset);
  const totalPages = Math.max(1, Math.ceil(TRAINERS.length / slotsPerPage));

  const [page, setPage] = useState(1);
  const [jumpInput, setJumpInput] = useState("1");

  useEffect(() => {
    setPage((prev) => Math.min(Math.max(1, prev), totalPages));
  }, [totalPages]);

  // Quando o usuário clica em uma letra A–Z, pula para a 1ª página dessa letra
  useEffect(() => {
    if (!letterFilter) return;
    const first = TRAINERS.find((t) => t.letter === letterFilter);
    if (first) {
      const target = getTrainerBinderSlot(first.id, settings).globalPage;
      setPage(target);
    }
  }, [letterFilter, settings.preset]);

  useEffect(() => {
    setJumpInput(String(page));
  }, [page]);

  const pagesToRender = useMemo(() => {
    if (settings.spreadMode && page < totalPages) {
      return [page, page + 1];
    }
    return [page];
  }, [page, totalPages, settings.spreadMode]);

  const step = settings.spreadMode ? 2 : 1;

  function goPrev() {
    setPage((p) => Math.max(1, p - step));
  }

  function goNext() {
    setPage((p) => Math.min(totalPages, p + step));
  }

  function jumpToFirstMissing() {
    const firstMissing = TRAINERS.find((t) => !collected[String(t.id)]);
    if (!firstMissing) return;
    const pos = getTrainerBinderSlot(firstMissing.id, settings);
    setPage(pos.globalPage);
  }

  function jumpToLetter(letter: string) {
    const first = TRAINERS.find((t) => t.letter === letter);
    if (!first) return;
    const pos = getTrainerBinderSlot(first.id, settings);
    setPage(pos.globalPage);
  }

  function renderSinglePage(pageNum: number) {
    const startIdx = (pageNum - 1) * slotsPerPage;
    const items: Array<TrainerEntry | null> = [];
    let gotOnPage = 0;
    let totalOnPage = 0;

    for (let i = 0; i < slotsPerPage; i++) {
      const entry = TRAINERS[startIdx + i] ?? null;
      items.push(entry);
      if (entry) {
        totalOnPage++;
        if (collected[String(entry.id)]) gotOnPage++;
      }
    }

    const firstEntry = items[0];
    const lastEntry = [...items].reverse().find(Boolean) ?? firstEntry;
    const slotInfo = firstEntry ? getTrainerBinderSlot(firstEntry.id, settings) : null;
    const headerTitle =
      settings.pagesPerBinder > 0 && slotInfo
        ? `Pasta ${slotInfo.binderNumber} · Página ${slotInfo.pageInBinder}`
        : `Página ${pageNum}`;

    return (
      <div key={pageNum} className="binder-sheet">
        <div className="binder-sheet-header">
          <div>
            <strong>{headerTitle}</strong>
            {firstEntry && lastEntry && (
              <span className="binder-sheet-range">
                {formatTrainerNumber(firstEntry.id)} – {formatTrainerNumber(lastEntry.id)} ·{" "}
                {firstEntry.letter === lastEntry.letter
                  ? firstEntry.letter
                  : `${firstEntry.letter}–${lastEntry.letter}`}
              </span>
            )}
          </div>
          <span className="binder-sheet-score">
            {gotOnPage}/{totalOnPage}
          </span>
        </div>

        <div
          className="binder-sheet-grid"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {items.map((trainer, idx) => (
            <BinderPocket
              key={trainer ? trainer.id : `empty-${pageNum}-${idx}`}
              trainer={trainer}
              details={trainer ? collected[String(trainer.id)] : undefined}
              customPosition={trainer ? customPositions?.[String(trainer.id)] : undefined}
              settings={settings}
              slotNumber={idx + 1}
              displayArt={displayArt}
              onToggle={onToggle}
              onEditDetails={onEditDetails}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="binder-view" aria-label="Visualização em pasta física">
      <div className="binder-toolbar">
        <div className="binder-toolbar-group">
          <div className="segmented" role="group" aria-label="Tamanho da página da pasta">
            {(["2x2", "3x3", "4x3", "4x4"] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                className={settings.preset === preset ? "active" : ""}
                onClick={() => onUpdateSettings({ preset })}
              >
                {preset.replace("x", "×")}
              </button>
            ))}
          </div>

          <select
            aria-label="Páginas por pasta física"
            className="select-input"
            style={{ minHeight: 36 }}
            value={settings.pagesPerBinder}
            onChange={(e) => onUpdateSettings({ pagesPerBinder: Number(e.target.value) })}
          >
            <option value={20}>
              20 págs/pasta ({20 * slotsPerPage} cartas)
            </option>
            <option value={40}>
              40 págs/pasta ({40 * slotsPerPage} cartas)
            </option>
            <option value={0}>Contínuo (sem dividir pastas)</option>
          </select>

          <button
            type="button"
            className={`btn btn-sm hide-mobile ${settings.spreadMode ? "btn-primary" : ""}`}
            onClick={() => onUpdateSettings({ spreadMode: !settings.spreadMode })}
            title="Exibir duas páginas abertas lado a lado"
          >
            <BookOpen size={14} /> 2 páginas
          </button>
        </div>

        <div className="binder-toolbar-group">
          <button
            type="button"
            className="btn btn-sm"
            onClick={jumpToFirstMissing}
            title="Pular para a primeira página com carta faltando"
          >
            <Search size={14} /> 1ª faltante
          </button>

          <div className="binder-pager">
            <button
              type="button"
              className="btn btn-sm btn-icon"
              style={{ width: 34, height: 34 }}
              disabled={page <= 1}
              onClick={goPrev}
              aria-label="Página anterior"
            >
              <ChevronLeft size={16} />
            </button>

            <form
              className="binder-page-jump"
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = parseInt(jumpInput, 10);
                if (Number.isFinite(parsed)) {
                  setPage(Math.min(Math.max(1, parsed), totalPages));
                }
              }}
            >
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                aria-label="Ir para página"
              />
              <span>/ {totalPages}</span>
            </form>

            <button
              type="button"
              className="btn btn-sm btn-icon"
              style={{ width: 34, height: 34 }}
              disabled={page >= totalPages}
              onClick={goNext}
              aria-label="Próxima página"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="letter-bar binder-letter-bar" aria-label="Pular para letra">
        {TRAINER_LETTERS.map((ltr) => (
          <button
            key={ltr}
            type="button"
            className={`letter-pill ${letterFilter === ltr ? "active" : ""}`}
            onClick={() => jumpToLetter(ltr)}
            title={`Ir para treinadoras com a letra ${ltr}`}
          >
            {ltr}
          </button>
        ))}
      </div>

      <div className={`binder-sheets-wrap ${pagesToRender.length === 2 ? "spread" : ""}`}>
        {pagesToRender.map((pNum) => renderSinglePage(pNum))}
      </div>
    </section>
  );
}
