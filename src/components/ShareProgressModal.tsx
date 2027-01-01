import { useEffect, useRef } from "react";
import { Download, Share2, X } from "lucide-react";
import { TRAINERS, TRAINER_REGIONS, TRAINER_REGION_KEYS } from "@/data/trainers";
import { dataISOEmBrasilia } from "@/lib/data-format";
import type { BinderData } from "@/lib/local-store";

interface ShareProgressModalProps {
  open: boolean;
  binder: BinderData;
  onClose: () => void;
}

export function ShareProgressModal({ open, binder, onClose }: ShareProgressModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 960;
    const H = 640;
    canvas.width = W;
    canvas.height = H;

    // Background
    ctx.fillStyle = "#14161c";
    ctx.fillRect(0, 0, W, H);

    // Top accent bar
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, "#e11d48");
    grad.addColorStop(0.55, "#f59e0b");
    grad.addColorStop(1, "#22c55e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 10);

    // Title
    ctx.fillStyle = "#f4f4f6";
    ctx.font = "800 36px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("Treinadoras TCG Checklist", 48, 72);

    ctx.fillStyle = "#a1a7b3";
    ctx.font = "500 20px Inter, system-ui, sans-serif";
    ctx.fillText(`Fichário: ${binder.name}  •  Atualizado em ${dataISOEmBrasilia()}`, 48, 106);

    const total = TRAINERS.length;
    const collectedCount = Object.keys(binder.collected).length;
    const pct = total > 0 ? (collectedCount / total) * 100 : 0;

    // Big counter on right
    ctx.textAlign = "right";
    ctx.fillStyle = "#fb7185";
    ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`${pct.toFixed(1)}%`, W - 48, 76);
    ctx.fillStyle = "#d4d4d8";
    ctx.font = "600 20px Inter, system-ui, sans-serif";
    ctx.fillText(`${collectedCount} / ${total} treinadoras`, W - 48, 108);
    ctx.textAlign = "left";

    // Overall progress bar
    const barX = 48;
    const barY = 134;
    const barW = W - 96;
    const barH = 22;
    ctx.fillStyle = "#262b36";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 11);
    ctx.fill();

    if (collectedCount > 0) {
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(22, (barW * collectedCount) / total), barH, 11);
      ctx.fill();
    }

    // Per-region cards (4x3 grid for 11 regions)
    const cols = 4;
    const gap = 16;
    const cardW = (barW - gap * (cols - 1)) / cols;
    const cardH = 122;
    const startY = 186;

    TRAINER_REGION_KEYS.forEach((regionKey, idx) => {
      const regionMeta = TRAINER_REGIONS[regionKey];
      const regionTrainers = TRAINERS.filter((t) => t.region === regionKey);
      const regTotal = regionTrainers.length;
      const regCount = regionTrainers.filter((t) => Boolean(binder.collected[String(t.id)])).length;
      const regPct = regTotal > 0 ? (regCount / regTotal) * 100 : 0;

      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = barX + col * (cardW + gap);
      const y = startY + row * (cardH + gap);

      ctx.fillStyle = "#1d212b";
      ctx.strokeStyle = regCount === regTotal && regTotal > 0 ? "#22c55e" : "#2f3544";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = regionMeta.color;
      ctx.font = "700 13px Inter, system-ui, sans-serif";
      ctx.fillText("REGIÃO", x + 16, y + 28);

      ctx.fillStyle = "#f4f4f6";
      ctx.font = "800 20px 'Plus Jakarta Sans', system-ui, sans-serif";
      ctx.fillText(regionMeta.shortLabel, x + 16, y + 54);

      ctx.fillStyle = regCount === regTotal && regTotal > 0 ? "#4ade80" : "#e4e4e7";
      ctx.font = "700 16px Inter, system-ui, sans-serif";
      ctx.fillText(`${regCount}/${regTotal} (${regPct.toFixed(0)}%)`, x + 16, y + 80);

      // Mini bar
      ctx.fillStyle = "#2b3140";
      ctx.beginPath();
      ctx.roundRect(x + 16, y + 96, cardW - 32, 10, 5);
      ctx.fill();

      if (regCount > 0) {
        ctx.fillStyle = regCount === regTotal ? "#22c55e" : regionMeta.color;
        ctx.beginPath();
        ctx.roundRect(
          x + 16,
          y + 96,
          Math.max(10, ((cardW - 32) * regCount) / regTotal),
          10,
          5,
        );
        ctx.fill();
      }
    });

    // Footer tip in 12th slot
    const lastX = barX + 3 * (cardW + gap);
    const lastY = startY + 2 * (cardH + gap);
    ctx.fillStyle = "#1a1720";
    ctx.strokeStyle = "#4c1d3d";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(lastX, lastY, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fda4af";
    ctx.font = "700 14px Inter, system-ui, sans-serif";
    ctx.fillText("pt-BR & en-US", lastX + 16, lastY + 42);
    ctx.fillStyle = "#a1a7b3";
    ctx.font = "500 13px Inter, system-ui, sans-serif";
    ctx.fillText("Variações agrupadas", lastX + 16, lastY + 66);
    ctx.fillText("em um único espaço", lastX + 16, lastY + 84);

    // Bottom caption
    ctx.fillStyle = "#71717a";
    ctx.font = "500 14px Inter, system-ui, sans-serif";
    ctx.fillText("Treinadoras TCG Checklist • Sincronização independente via Google Drive", 48, H - 22);
  }, [open, binder]);

  if (!open) return null;

  function handleDownloadPng() {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.download = `treinadoras-tcg-progresso-${dataISOEmBrasilia()}.png`;
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
  }

  async function handleNativeShare() {
    if (!canvasRef.current) return;
    const total = TRAINERS.length;
    const count = Object.keys(binder.collected).length;
    const pct = total > 0 ? ((count / total) * 100).toFixed(1) : "0.0";
    const text = `Meu progresso em Treinadoras TCG (${binder.name}): ${count}/${total} treinadoras (${pct}%)!`;

    if (navigator.share && canvasRef.current.toBlob) {
      canvasRef.current.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `treinadoras-tcg-${dataISOEmBrasilia()}.png`, {
          type: "image/png",
        });
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ title: "Progresso Treinadoras TCG", text, files: [file] });
            return;
          }
          await navigator.share({ title: "Progresso Treinadoras TCG", text });
        } catch {
          // usuário cancelou compartilhamento
        }
      }, "image/png");
    } else {
      handleDownloadPng();
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card modal-lg">
        <div className="modal-header">
          <div>
            <h2 id="share-modal-title" className="modal-title">
              <Share2 size={19} color="var(--primary)" /> Compartilhar Progresso
            </h2>
            <p className="modal-desc">
              Baixe ou compartilhe o resumo visual da sua coleção por região.
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <canvas ref={canvasRef} className="share-canvas-preview" />

        <div className="modal-footer">
          <button type="button" className="btn" onClick={handleDownloadPng}>
            <Download size={15} /> Baixar PNG
          </button>
          {"share" in navigator && (
            <button type="button" className="btn btn-primary" onClick={handleNativeShare}>
              <Share2 size={15} /> Compartilhar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
