import { memo, useEffect, useState } from "react";
import { ArrowLeftRight, Check, Layers, Star } from "lucide-react";
import {
  TRAINER_CATEGORIES,
  TRAINER_REGIONS,
  formatTrainerNumber,
  getTrainerDefaultImage,
  getTrainerInitials,
  type TrainerEntry,
} from "@/data/trainers";
import {
  getTrainerBinderSlot,
  type BinderLayoutSettings,
  type CustomBinderPosition,
} from "@/lib/binder-layout";
import type { CardDetails } from "@/lib/local-store";
import { LANGUAGE_LABELS } from "@/lib/tcg-options";
import { getTcgCardImageFallbackUrl, getTcgCardImageUrl } from "@/lib/tcgdex";

interface TrainerCardProps {
  trainer: TrainerEntry;
  details?: CardDetails;
  viewMode: "cards" | "grid";
  displayArt: "default" | "tcg";
  binderLayout: BinderLayoutSettings;
  customPosition?: CustomBinderPosition;
  onToggle: (id: number) => void;
  onEditDetails: (trainer: TrainerEntry) => void;
}

export function TrainerFallbackArt({ trainer }: { trainer: TrainerEntry }) {
  const regionMeta = TRAINER_REGIONS[trainer.region];
  const initials = getTrainerInitials(trainer.name);
  return (
    <div
      className="trainer-fallback-art"
      style={{
        background: `linear-gradient(145deg, ${regionMeta.color}, ${regionMeta.gradientEnd})`,
      }}
      aria-hidden="true"
    >
      <span className="trainer-fallback-initials">{initials}</span>
      <span className="trainer-fallback-region">{regionMeta.shortLabel}</span>
    </div>
  );
}

export const TrainerCard = memo(function TrainerCard({
  trainer,
  details,
  viewMode,
  displayArt,
  binderLayout,
  customPosition,
  onToggle,
  onEditDetails,
}: TrainerCardProps) {
  const collected = Boolean(details);
  const useUserTcgCard = displayArt === "tcg" && Boolean(details?.cardImage);
  const defaultImgBase = getTrainerDefaultImage(trainer.id);
  const [fallbackLevel, setFallbackLevel] = useState(0);

  useEffect(() => {
    setFallbackLevel(0);
  }, [trainer.id, details?.cardImage, displayArt]);

  const hasCustomDetails = Boolean(
    details &&
      (details.language ||
        details.rarity ||
        details.reverseHolo ||
        details.firstEdition ||
        details.wantUpgrade ||
        details.forTrade ||
        details.setName ||
        details.cardImage ||
        details.notes),
  );

  const regionMeta = TRAINER_REGIONS[trainer.region];
  const catMeta = TRAINER_CATEGORIES[trainer.category];
  const slotPos = binderLayout.showSlotBadge
    ? getTrainerBinderSlot(trainer.id, binderLayout, customPosition)
    : null;
  const defaultSlotPos =
    binderLayout.showSlotBadge && slotPos?.isCustom
      ? getTrainerBinderSlot(trainer.id, binderLayout)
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

  const showSubtitle =
    trainer.cardNamePt && trainer.cardNamePt !== trainer.name
      ? `${trainer.nameEn} · PT: ${trainer.cardNamePt}`
      : trainer.nameEn !== trainer.name
        ? trainer.nameEn
        : "";

  return (
    <article
      className={`poke-card trainer-card ${collected ? "collected" : ""} ${viewMode === "grid" ? "compact" : ""}`}
      onClick={() => onEditDetails(trainer)}
      role="button"
      aria-label={`Abrir configurações de ${trainer.name}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onEditDetails(trainer);
        }
      }}
    >
      <div className="poke-art-box tcg-card-box">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={trainer.name}
            loading="lazy"
            decoding="async"
            className="poke-tcg-art"
            onError={() => setFallbackLevel((v) => Math.min(v + 1, 3))}
          />
        ) : (
          <TrainerFallbackArt trainer={trainer} />
        )}
      </div>

      <div className="poke-info">
        <div className="poke-meta-row">
          <span className="poke-num">{formatTrainerNumber(trainer.id)}</span>
          <span
            className="poke-region"
            style={{ color: regionMeta.color, fontWeight: 700 }}
          >
            {regionMeta.shortLabel}
          </span>
          {slotPos && (
            <span
              className={`poke-slot-pill ${slotPos.isCustom ? "custom" : ""}`}
              title={
                defaultSlotPos
                  ? `${slotPos.fullLabel} · Padrão: ${defaultSlotPos.shortLabel}`
                  : slotPos.fullLabel
              }
            >
              {slotPos.shortLabel}
            </span>
          )}
        </div>

        <h3 className="poke-name" title={trainer.name}>
          {trainer.name}
        </h3>

        {showSubtitle && (
          <div className="poke-name-en" title={showSubtitle}>
            {showSubtitle}
          </div>
        )}

        <div className="poke-types">
          <span
            className="type-pill"
            style={{ backgroundColor: catMeta.bg, color: catMeta.fg }}
          >
            {catMeta.shortLabel}
          </span>
          {trainer.variations.length > 1 && (
            <span
              className="variation-pill"
              title={`Agrupa ${trainer.variations.length} variações neste único espaço`}
            >
              <Layers size={10} /> {trainer.variations.length} var.
            </span>
          )}
          {trainer.isAdded && (
            <span className="added-pill" title="Treinadora extra adicionada à lista">
              +Extra
            </span>
          )}
        </div>

        {hasCustomDetails && details && (
          <div className="card-tags">
            {details.wantUpgrade && (
              <span className="card-tag upgrade" title="Quero dar upgrade nesta carta">
                <Star size={10} fill="currentColor" /> Upgrade
              </span>
            )}
            {details.forTrade && (
              <span className="card-tag trade" title="Tenho repetida para troca">
                <ArrowLeftRight size={10} /> Troca
              </span>
            )}
            {details.language && (
              <span className="card-tag">
                {LANGUAGE_LABELS[details.language]?.split(" ")[0] ?? details.language} {details.language}
              </span>
            )}
            {details.rarity && <span className="card-tag">{details.rarity}</span>}
            {details.reverseHolo && <span className="card-tag holo">Reverse</span>}
            {details.firstEdition && <span className="card-tag holo">1ª Ed.</span>}
            {details.setName && <span className="card-tag">{details.setName}</span>}
          </div>
        )}
      </div>

      <div className="poke-actions">
        <button
          type="button"
          className="check-circle"
          role="checkbox"
          aria-checked={collected}
          title={
            collected
              ? `Remover ${trainer.name} da coleção`
              : `Adicionar ${trainer.name} à coleção`
          }
          aria-label={
            collected
              ? `Remover ${trainer.name} da coleção`
              : `Adicionar ${trainer.name} à coleção`
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggle(trainer.id);
          }}
        >
          <Check size={16} strokeWidth={3} />
        </button>
      </div>
    </article>
  );
});
