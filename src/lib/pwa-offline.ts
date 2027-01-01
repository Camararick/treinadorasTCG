import { Capacitor } from "@capacitor/core";
import { getTrainerDefaultImage } from "@/data/trainers";

export function registerOfflineServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (Capacitor.isNativePlatform()) return;
  // Evita registrar em ambientes sem HTTPS (exceto localhost)
  const isLocal =
    window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
  if (window.location.protocol !== "https:" && !isLocal) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.warn("Service Worker não pôde ser registrado:", err);
    });
  });
}

/**
 * Pré-carrega imagens de cartas de Treinadoras no cache do navegador/SW
 * para visualização instantânea sem internet (ex.: em eventos e lojas de TCG).
 */
export async function precacheTrainerImages(
  trainerIds: number[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ cached: number; failed: number }> {
  const urls = trainerIds
    .map((id) => getTrainerDefaultImage(id))
    .filter((u): u is string => Boolean(u));

  const total = urls.length;
  let cached = 0;
  let failed = 0;
  const BATCH = 10;

  for (let i = 0; i < total; i += BATCH) {
    const slice = urls.slice(i, i + BATCH);
    await Promise.all(
      slice.map(async (url) => {
        try {
          const fullUrl = url.includes("assets.tcgdex.net") && !/\.(webp|png|jpg)$/i.test(url)
            ? `${url}/low.webp`
            : url;
          const res = await fetch(fullUrl, { mode: "cors" });
          if (res.ok) {
            cached++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }),
    );
    onProgress?.(Math.min(i + BATCH, total), total);
  }

  return { cached, failed };
}
