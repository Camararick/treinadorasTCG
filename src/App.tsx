import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowUp,
  BookMarked,
  BookOpen,
  Camera,
  Cloud,
  Download,
  Filter,
  HardDriveDownload,
  Image as ImageIcon,
  LayoutGrid,
  LayoutList,
  MessageCircle,
  Moon,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sun,
  Trash2,
  Upload,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import { BackupDialog } from "@/components/BackupDialog";
import { BinderPageView } from "@/components/BinderPageView";
import { BindersModal } from "@/components/BindersModal";
import { CardDetailsModal } from "@/components/CardDetailsModal";
import { CardScannerModal } from "@/components/CardScannerModal";
import { SetRecommenderView } from "@/components/SetRecommenderView";
import { ShareProgressModal } from "@/components/ShareProgressModal";
import { TrainerCard } from "@/components/TrainerCard";
import { WhatsAppListModal } from "@/components/WhatsAppListModal";
import {
  TRAINERS,
  TRAINER_CATEGORIES,
  TRAINER_CATEGORY_KEYS,
  TRAINER_REGIONS,
  TRAINER_REGION_KEYS,
  getTrainerSearchTerms,
  type TrainerCategoryKey,
  type TrainerEntry,
  type TrainerRegionKey,
} from "@/data/trainers";
import {
  loadBinderLayoutSettings,
  saveBinderLayoutSettings,
  type BinderLayoutSettings,
} from "@/lib/binder-layout";
import { downloadTextFile, exportBinderToCsv, parseCsvToCollected } from "@/lib/csv-tools";
import { dataISOEmBrasilia } from "@/lib/data-format";
import { useTrainerStore } from "@/lib/local-store";
import { precacheTrainerImages } from "@/lib/pwa-offline";
import { CARD_LANGUAGES, CARD_RARITIES } from "@/lib/tcg-options";

type StatusFilter = "all" | "collected" | "missing" | "upgrade" | "trade";
type SortMode = "id-asc" | "id-desc" | "name-asc" | "name-desc";
type ViewMode = "cards" | "grid" | "binder" | "recommender";
type DisplayArtMode = "default" | "tcg";
type TriFilter = "any" | "yes" | "no";

const THEME_KEY = "treinadoras-tcg-theme-v1";
const VIEW_KEY = "treinadoras-tcg-view-v1";
const ART_KEY = "treinadoras-tcg-art-mode-v1";
const PAGE_CHUNK = 120;

function normalizeQuery(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function App() {
  const {
    data,
    activeBinder,
    toggleTrainer,
    saveCardDetails,
    saveCustomPosition,
    resetAllCustomPositions,
    clearActiveBinder,
    setActiveBinder,
    importCollectedMap,
    syncStatus,
    syncConfig,
  } = useTrainerStore();

  // Theme
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") return saved;
    } catch {
      // ignore
    }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Online/offline detection
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // View mode & display art mode
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (
        saved === "cards" ||
        saved === "grid" ||
        saved === "binder" ||
        saved === "recommender"
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return "cards";
  });
  const [recommenderTrainerId, setRecommenderTrainerId] = useState<number | null>(null);
  const isChecklistView = viewMode === "cards" || viewMode === "grid";
  const lastChecklistViewRef = useRef<"cards" | "grid">(
    viewMode === "grid" ? "grid" : "cards",
  );

  useEffect(() => {
    if (viewMode === "cards" || viewMode === "grid") {
      lastChecklistViewRef.current = viewMode;
    }
    try {
      localStorage.setItem(VIEW_KEY, viewMode);
    } catch {
      // ignore
    }
  }, [viewMode]);

  const [displayArt, setDisplayArt] = useState<DisplayArtMode>(() => {
    try {
      const saved = localStorage.getItem(ART_KEY);
      if (saved === "default" || saved === "tcg") return saved;
    } catch {
      // ignore
    }
    return "default";
  });

  useEffect(() => {
    try {
      localStorage.setItem(ART_KEY, displayArt);
    } catch {
      // ignore
    }
  }, [displayArt]);

  // Physical binder layout settings
  const [binderLayout, setBinderLayout] = useState<BinderLayoutSettings>(() =>
    loadBinderLayoutSettings(),
  );

  const updateBinderLayout = useCallback((partial: Partial<BinderLayoutSettings>) => {
    setBinderLayout((prev) => {
      const next = { ...prev, ...partial };
      saveBinderLayoutSettings(next);
      return next;
    });
  }, []);

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [regionFilter, setRegionFilter] = useState<TrainerRegionKey | "">("");
  const [selectedCategories, setSelectedCategories] = useState<TrainerCategoryKey[]>([]);
  const [langFilter, setLangFilter] = useState("");
  const [rarityFilter, setRarityFilter] = useState("");
  const [reverseFilter, setReverseFilter] = useState<TriFilter>("any");
  const [firstEdFilter, setFirstEdFilter] = useState<TriFilter>("any");
  const [onlyWithVariations, setOnlyWithVariations] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>("id-asc");

  // UI panels & modals
  const [showFilters, setShowFilters] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [bindersOpen, setBindersOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [editingTrainer, setEditingTrainer] = useState<TrainerEntry | null>(null);

  // Offline image precache progress
  const [precaching, setPrecaching] = useState<{ done: number; total: number } | null>(null);

  // Toast, pagination, scroll-to-top & search scroll restoration
  const [toast, setToast] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_CHUNK);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [showSearchPanels, setShowSearchPanels] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const visibleCountRef = useRef(visibleCount);
  visibleCountRef.current = visibleCount;
  const savedBrowseStateRef = useRef<{ scrollY: number; visibleCount: number } | null>(null);
  const pendingRestoreRef = useRef<{ scrollY: number; visibleCount: number } | null>(null);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const updateOffset = () => {
      const overlap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffset(overlap > 80 ? Math.round(overlap) : 0);
    };
    updateOffset();
    vv.addEventListener("resize", updateOffset);
    vv.addEventListener("scroll", updateOffset);
    window.addEventListener("resize", updateOffset);
    return () => {
      vv.removeEventListener("resize", updateOffset);
      vv.removeEventListener("scroll", updateOffset);
      window.removeEventListener("resize", updateOffset);
    };
  }, []);

  const clearSavedBrowseState = useCallback(() => {
    savedBrowseStateRef.current = null;
    pendingRestoreRef.current = null;
  }, []);

  const handleSearchChange = useCallback(
    (nextVal: string) => {
      const prevTrimmed = search.trim();
      const nextTrimmed = nextVal.trim();

      if (!prevTrimmed && nextTrimmed) {
        savedBrowseStateRef.current = {
          scrollY: window.scrollY,
          visibleCount: visibleCountRef.current,
        };
        pendingRestoreRef.current = null;
        setShowSearchPanels(false);
        if (window.scrollY > 0) {
          window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        }
      } else if (prevTrimmed && !nextTrimmed) {
        setShowSearchPanels(false);
        if (savedBrowseStateRef.current) {
          pendingRestoreRef.current = savedBrowseStateRef.current;
          savedBrowseStateRef.current = null;
        }
      }

      setSearch(nextVal);
    },
    [search],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Progress & region counts
  const totalCount = TRAINERS.length;
  const { collectedCount, upgradeCount, tradeCount, tcgArtCount, regionCounts } = useMemo(() => {
    const byRegion: Record<TrainerRegionKey, { got: number; total: number }> = {} as Record<
      TrainerRegionKey,
      { got: number; total: number }
    >;
    for (const k of TRAINER_REGION_KEYS) {
      byRegion[k] = { got: 0, total: 0 };
    }
    let got = 0;
    let upgrades = 0;
    let trades = 0;
    let tcgArts = 0;
    for (const t of TRAINERS) {
      byRegion[t.region].total += 1;
      const d = activeBinder.collected[String(t.id)];
      if (d) {
        got += 1;
        byRegion[t.region].got += 1;
        if (d.wantUpgrade) upgrades += 1;
        if (d.forTrade) trades += 1;
        if (d.cardImage) tcgArts += 1;
      }
    }
    return {
      collectedCount: got,
      upgradeCount: upgrades,
      tradeCount: trades,
      tcgArtCount: tcgArts,
      regionCounts: byRegion,
    };
  }, [activeBinder.collected]);

  const collectedPct = totalCount > 0 ? (collectedCount / totalCount) * 100 : 0;

  const activeAdvancedCount =
    selectedCategories.length +
    (langFilter ? 1 : 0) +
    (rarityFilter ? 1 : 0) +
    (reverseFilter !== "any" ? 1 : 0) +
    (firstEdFilter !== "any" ? 1 : 0) +
    (onlyWithVariations ? 1 : 0);

  // Filtered & sorted list
  const filteredTrainers = useMemo(() => {
    const q = normalizeQuery(search.replace(/^#/, ""));
    const hasCardDetailFilter = Boolean(
      langFilter || rarityFilter || reverseFilter !== "any" || firstEdFilter !== "any",
    );

    const list = TRAINERS.filter((t) => {
      if (regionFilter && t.region !== regionFilter) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(t.category)) return false;
      if (onlyWithVariations && t.variations.length <= 1) return false;

      if (q) {
        const idStr = String(t.id);
        const padId = idStr.padStart(3, "0");
        const matchesId = idStr === q || padId.includes(q);
        const matchesTerm = getTrainerSearchTerms(t).some((term) =>
          normalizeQuery(term).includes(q),
        );
        const d = activeBinder.collected[idStr];
        const matchesMeta =
          normalizeQuery(TRAINER_REGIONS[t.region].label).includes(q) ||
          normalizeQuery(TRAINER_CATEGORIES[t.category].label).includes(q) ||
          Boolean(d?.setName && normalizeQuery(d.setName).includes(q)) ||
          Boolean(d?.notes && normalizeQuery(d.notes).includes(q)) ||
          Boolean(d?.cardName && normalizeQuery(d.cardName).includes(q));
        if (!matchesId && !matchesTerm && !matchesMeta) return false;
      }

      const details = activeBinder.collected[String(t.id)];
      const isCollected = Boolean(details);

      if (statusFilter === "collected" && !isCollected) return false;
      if (statusFilter === "missing" && isCollected) return false;
      if (statusFilter === "upgrade" && !details?.wantUpgrade) return false;
      if (statusFilter === "trade" && !details?.forTrade) return false;

      if (hasCardDetailFilter) {
        if (!details) return false;
        if (langFilter && details.language !== langFilter) return false;
        if (rarityFilter && details.rarity !== rarityFilter) return false;
        if (reverseFilter === "yes" && !details.reverseHolo) return false;
        if (reverseFilter === "no" && details.reverseHolo) return false;
        if (firstEdFilter === "yes" && !details.firstEdition) return false;
        if (firstEdFilter === "no" && details.firstEdition) return false;
      }

      return true;
    });

    const sorted = [...list];
    switch (sortMode) {
      case "id-asc":
        sorted.sort((a, b) => a.id - b.id);
        break;
      case "id-desc":
        sorted.sort((a, b) => b.id - a.id);
        break;
      case "name-asc":
        sorted.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
        break;
      case "name-desc":
        sorted.sort((a, b) => b.name.localeCompare(a.name, "pt-BR"));
        break;
    }
    return sorted;
  }, [
    search,
    regionFilter,
    selectedCategories,
    onlyWithVariations,
    statusFilter,
    langFilter,
    rarityFilter,
    reverseFilter,
    firstEdFilter,
    sortMode,
    activeBinder.collected,
  ]);

  // Reset pagination chunk when filter criteria change (or restore saved chunk after clearing search)
  useEffect(() => {
    if (pendingRestoreRef.current && !search.trim()) {
      setVisibleCount(Math.max(PAGE_CHUNK, pendingRestoreRef.current.visibleCount));
      return;
    }
    setVisibleCount(PAGE_CHUNK);
  }, [
    search,
    regionFilter,
    selectedCategories,
    onlyWithVariations,
    statusFilter,
    langFilter,
    rarityFilter,
    reverseFilter,
    firstEdFilter,
    sortMode,
    activeBinder.id,
  ]);

  // Restore scroll position once the previous chunk is rendered back into the DOM
  useLayoutEffect(() => {
    const pending = pendingRestoreRef.current;
    if (!pending || search.trim()) return;
    if (visibleCount < pending.visibleCount && visibleCount < filteredTrainers.length) {
      return;
    }
    pendingRestoreRef.current = null;
    const targetY = pending.scrollY;
    window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
    const raf = requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
    });
    return () => cancelAnimationFrame(raf);
  }, [search, visibleCount, filteredTrainers.length]);

  // Auto-load next chunk on scroll
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || visibleCount >= filteredTrainers.length || !isChecklistView) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_CHUNK, filteredTrainers.length));
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, filteredTrainers.length, isChecklistView]);

  // Expand all before browser print
  useEffect(() => {
    const onBeforePrint = () => setVisibleCount(filteredTrainers.length);
    window.addEventListener("beforeprint", onBeforePrint);
    return () => window.removeEventListener("beforeprint", onBeforePrint);
  }, [filteredTrainers.length]);

  // Show back-to-top button on scroll
  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const visibleTrainers = useMemo(
    () => filteredTrainers.slice(0, visibleCount),
    [filteredTrainers, visibleCount],
  );

  function toggleCategoryFilter(cat: TrainerCategoryKey) {
    clearSavedBrowseState();
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((item) => item !== cat) : [...prev, cat],
    );
  }

  function clearAdvancedFilters() {
    clearSavedBrowseState();
    setSelectedCategories([]);
    setLangFilter("");
    setRarityFilter("");
    setReverseFilter("any");
    setFirstEdFilter("any");
    setOnlyWithVariations(false);
  }

  function clearAllFilters() {
    clearSavedBrowseState();
    setShowSearchPanels(false);
    setSearch("");
    setStatusFilter("all");
    setRegionFilter("");
    setSelectedCategories([]);
    setLangFilter("");
    setRarityFilter("");
    setReverseFilter("any");
    setFirstEdFilter("any");
    setOnlyWithVariations(false);
    setSortMode("id-asc");
  }

  // Click header title -> reset all filters/search, return to main checklist view, scroll to top
  function handleBrandResetToTop() {
    clearAllFilters();
    setShowFilters(false);
    setShowTools(false);
    setViewMode(lastChecklistViewRef.current);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const customPositionsCount = Object.keys(activeBinder.customPositions ?? {}).length;

  function handleExportCsv() {
    const csv = exportBinderToCsv(activeBinder.collected, activeBinder.customPositions);
    const slug = activeBinder.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    downloadTextFile(
      csv,
      `treinadoras-tcg-${slug || "colecao"}-${dataISOEmBrasilia()}.csv`,
      "text/csv;charset=utf-8",
    );
    showToast("Arquivo CSV exportado!");
  }

  async function handleImportCsv(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      const map = parseCsvToCollected(text);
      const qtd = Object.keys(map).length;
      if (qtd === 0) {
        showToast("Nenhuma treinadora marcada encontrada no CSV.");
        return;
      }
      const mesclar = confirm(
        `Encontradas ${qtd} treinadoras no CSV.\n\nClique em OK para MESCLAR com o fichário atual ("${activeBinder.name}") ou Cancelar para escolher substituir.`,
      );
      if (mesclar) {
        importCollectedMap(map, "merge");
        showToast(`${qtd} treinadoras importadas e mescladas!`);
      } else if (
        confirm(
          `Substituir TODAS as marcações de "${activeBinder.name}" pelas ${qtd} treinadoras do CSV? (Um snapshot local será salvo antes.)`,
        )
      ) {
        importCollectedMap(map, "replace");
        showToast(`Fichário atualizado com ${qtd} treinadoras do CSV!`);
      }
    } catch (e) {
      alert(e instanceof Error ? e.message : "Não foi possível ler o arquivo CSV.");
    } finally {
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  }

  async function handlePrecacheVisible() {
    if (precaching) return;
    if (!isOnline) {
      showToast("Conecte-se à internet para baixar as imagens para uso offline.");
      return;
    }
    const targetList =
      regionFilter
        ? TRAINERS.filter((t) => t.region === regionFilter)
        : filteredTrainers.length < TRAINERS.length
          ? filteredTrainers
          : TRAINERS;

    setPrecaching({ done: 0, total: targetList.length });
    const res = await precacheTrainerImages(
      targetList.map((t) => t.id),
      (done, total) => setPrecaching({ done, total }),
    );
    setPrecaching(null);
    showToast(`${res.cached} imagens salvas no cache offline!`);
  }

  function handlePrint(mode: "current" | "missing") {
    if (!isChecklistView) setViewMode("cards");
    if (mode === "missing") setStatusFilter("missing");
    setVisibleCount(TRAINERS.length);
    setTimeout(() => window.print(), 180);
  }

  const scopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (regionFilter) parts.push(TRAINER_REGIONS[regionFilter].label);
    if (selectedCategories.length === 1) {
      parts.push(TRAINER_CATEGORIES[selectedCategories[0]].shortLabel);
    } else if (selectedCategories.length > 1) {
      parts.push(`${selectedCategories.length} categorias`);
    }
    if (search.trim()) parts.push("Busca atual");
    return parts.length > 0 ? parts.join(" · ") : "Todas as Treinadoras";
  }, [regionFilter, selectedCategories, search]);

  const isSearching = isChecklistView && search.trim().length > 0;
  const compactSearchActive = isSearching && !showSearchPanels;

  const compactFilterChips = useMemo(() => {
    const chips: string[] = [];
    if (statusFilter === "collected") chips.push("Tenho");
    else if (statusFilter === "missing") chips.push("Faltando");
    else if (statusFilter === "upgrade") chips.push("Upgrade");
    else if (statusFilter === "trade") chips.push("Troca");
    if (regionFilter) chips.push(TRAINER_REGIONS[regionFilter].shortLabel);
    if (activeAdvancedCount > 0) {
      chips.push(`${activeAdvancedCount} filtro${activeAdvancedCount > 1 ? "s" : ""}`);
    }
    return chips;
  }, [statusFilter, regionFilter, activeAdvancedCount]);

  const searchPanelsFilterCount =
    (statusFilter !== "all" ? 1 : 0) + (regionFilter ? 1 : 0) + activeAdvancedCount;

  const appMainStyle: CSSProperties | undefined =
    keyboardOffset > 0 && (isSearchFocused || isSearching)
      ? ({ "--kb-offset": `${keyboardOffset}px` } as CSSProperties)
      : undefined;

  const syncPillText =
    syncStatus === "syncing"
      ? "Sincronizando"
      : syncStatus === "synced"
        ? "Sincronizado"
        : syncStatus === "pending"
          ? "Pendente"
          : syncStatus === "error"
            ? "Erro Drive"
            : syncConfig.url
              ? "Drive"
              : "Google Drive";

  const handleToggleTrainer = useCallback(
    (trainerId: number) => toggleTrainer(trainerId),
    [toggleTrainer],
  );

  const handleEditDetails = useCallback((trainer: TrainerEntry) => {
    setEditingTrainer(trainer);
  }, []);

  const handleFindInBoosters = useCallback((trainer: TrainerEntry) => {
    setEditingTrainer(null);
    setRecommenderTrainerId(trainer.id);
    setViewMode("recommender");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand"
            id="btn-brand-top"
            onClick={handleBrandResetToTop}
            title="Voltar ao início sem filtros ou busca"
            aria-label="Treinadoras TCG — voltar ao topo da página principal sem filtros"
          >
            <img src="./favicon.svg" alt="" className="brand-icon" />
            <span className="brand-text">
              <span className="brand-title" role="heading" aria-level={1}>
                Treinadoras TCG
              </span>
              <span className="brand-subtitle">Checklist • pt-BR &amp; en-US</span>
            </span>
          </button>

          {isChecklistView && (
            <form
              className="search-wrap header-search-wrap"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                searchInputRef.current?.blur();
              }}
            >
              <Search size={15} className="search-icon" />
              <input
                ref={searchInputRef}
                id="trainer-search"
                type="search"
                className="search-input"
                enterKeyHint="search"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Buscar treinadora, variação ou nº..."
                aria-label="Buscar treinadora por nome pt-BR, en-US, variação ou número"
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onBlur={() => setIsSearchFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && search) {
                    e.preventDefault();
                    handleSearchChange("");
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => handleSearchChange("")}
                  aria-label="Limpar busca"
                  title="Limpar busca e voltar à posição anterior"
                >
                  <X size={14} />
                </button>
              )}
            </form>
          )}

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm scanner-trigger-btn"
              onClick={() => setScannerOpen(true)}
              title="Escanear carta com a câmera (OCR local gratuito)"
              id="btn-open-scanner"
            >
              <Camera size={15} />
              <span className="hide-mobile">Escanear</span>
            </button>

            <button
              type="button"
              className="btn sync-pill"
              onClick={() => setBackupOpen(true)}
              title="Configurar e sincronizar com Google Drive"
              id="btn-drive-sync"
            >
              {syncStatus === "syncing" ? (
                <RefreshCw size={15} className="spin" />
              ) : (
                <Cloud size={15} />
              )}
              <span className={`sync-dot ${syncStatus}`} aria-hidden="true" />
              <span className="hide-mobile">{syncPillText}</span>
            </button>

            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setWhatsAppOpen(true)}
              title="Lista para WhatsApp e Trocas"
              aria-label="Lista para WhatsApp e Trocas"
              id="btn-whatsapp-list"
            >
              <MessageCircle size={16} />
            </button>

            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setShareOpen(true)}
              title="Compartilhar progresso em imagem"
              aria-label="Compartilhar progresso"
            >
              <Share2 size={16} />
            </button>

            <button
              type="button"
              className="btn btn-icon"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              title={theme === "dark" ? "Modo claro" : "Modo escuro"}
              aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>

        <div className="header-progress-rail" aria-hidden="true">
          <div className="header-progress-fill" style={{ width: `${collectedPct}%` }} />
        </div>
      </header>

      {!isOnline && (
        <div className="offline-banner" role="status">
          <WifiOff size={15} />
          <span>
            Modo offline ativo — suas marcações são salvas localmente e sincronizadas no Google
            Drive ao reconectar.
          </span>
        </div>
      )}

      <main
        className={`app-main${compactSearchActive ? " is-searching-compact" : ""}${isSearchFocused || isSearching ? " has-search-kb" : ""}`}
        style={appMainStyle}
      >
        {/* Progress & Regions panel */}
        {viewMode !== "recommender" && (
          <section className="progress-panel" aria-label="Progresso da coleção">
            <div className="progress-top">
              <div className="binder-switcher">
                <label htmlFor="binder-select" className="sr-only">
                  Fichário ativo
                </label>
                <select
                  id="binder-select"
                  className="binder-select"
                  value={activeBinder.id}
                  onChange={(e) => {
                    clearSavedBrowseState();
                    setActiveBinder(e.target.value);
                  }}
                >
                  {data.binders.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({Object.keys(b.collected).length})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-sm binder-manage-btn"
                  onClick={() => setBindersOpen(true)}
                  title="Criar, renomear ou excluir fichários"
                >
                  <BookMarked size={14} /> Fichários
                </button>
              </div>

              <div className="stats-row">
                <div className="stats-big">
                  {collectedCount.toLocaleString("pt-BR")}{" "}
                  <span>/ {totalCount.toLocaleString("pt-BR")}</span>
                </div>
                <span className="stats-pct">{collectedPct.toFixed(1).replace(".", ",")}%</span>
                <span className="stats-missing">
                  Faltam {(totalCount - collectedCount).toLocaleString("pt-BR")}
                </span>
              </div>
            </div>

            <div
              className="progress-bar-track"
              role="progressbar"
              aria-valuenow={collectedCount}
              aria-valuemin={0}
              aria-valuemax={totalCount}
            >
              <div className="progress-bar-fill" style={{ width: `${collectedPct}%` }} />
            </div>

            <div className="gen-strip" role="tablist" aria-label="Filtrar por região">
              <button
                type="button"
                role="tab"
                aria-selected={regionFilter === ""}
                className={`gen-chip ${regionFilter === "" ? "active" : ""}`}
                onClick={() => {
                  clearSavedBrowseState();
                  setRegionFilter("");
                }}
              >
                <div className="gen-chip-top">
                  <span className="gen-chip-name">Todas</span>
                  <span className="gen-chip-count">
                    {collectedCount}/{totalCount}
                  </span>
                </div>
                <div className="gen-mini-bar">
                  <div className="gen-mini-fill" style={{ width: `${collectedPct}%` }} />
                </div>
              </button>

              {TRAINER_REGION_KEYS.map((rKey) => {
                const meta = TRAINER_REGIONS[rKey];
                const rc = regionCounts[rKey];
                const pct = rc.total > 0 ? (rc.got / rc.total) * 100 : 0;
                return (
                  <button
                    key={rKey}
                    type="button"
                    role="tab"
                    aria-selected={regionFilter === rKey}
                    className={`gen-chip ${regionFilter === rKey ? "active" : ""}`}
                    onClick={() => {
                      clearSavedBrowseState();
                      setRegionFilter((prev) => (prev === rKey ? "" : rKey));
                    }}
                  >
                    <div className="gen-chip-top">
                      <span className="gen-chip-name">{meta.shortLabel}</span>
                      <span className="gen-chip-count">
                        {rc.got}/{rc.total}
                      </span>
                    </div>
                    <div className="gen-mini-bar">
                      <div className="gen-mini-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Filter & Tools panel */}
        <section className="controls-panel" aria-label="Busca e filtros">
          {isChecklistView && (
            <div className="controls-primary">
              <div className="segmented" role="group" aria-label="Filtro de posse">
                <button
                  type="button"
                  className={statusFilter === "all" ? "active" : ""}
                  onClick={() => {
                    clearSavedBrowseState();
                    setStatusFilter("all");
                  }}
                >
                  Todas
                </button>
                <button
                  type="button"
                  className={statusFilter === "collected" ? "active" : ""}
                  onClick={() => {
                    clearSavedBrowseState();
                    setStatusFilter("collected");
                  }}
                >
                  Tenho
                </button>
                <button
                  type="button"
                  className={statusFilter === "missing" ? "active" : ""}
                  onClick={() => {
                    clearSavedBrowseState();
                    setStatusFilter("missing");
                  }}
                >
                  Faltando
                </button>
                <button
                  type="button"
                  className={statusFilter === "upgrade" ? "active" : ""}
                  onClick={() => {
                    clearSavedBrowseState();
                    setStatusFilter("upgrade");
                  }}
                  title="Cartas que você já tem, mas quer dar upgrade"
                >
                  ★ Upgrade{upgradeCount > 0 ? ` (${upgradeCount})` : ""}
                </button>
                <button
                  type="button"
                  className={statusFilter === "trade" ? "active" : ""}
                  onClick={() => {
                    clearSavedBrowseState();
                    setStatusFilter("trade");
                  }}
                  title="Cartas repetidas disponíveis para troca"
                >
                  ⇄ Troca{tradeCount > 0 ? ` (${tradeCount})` : ""}
                </button>
              </div>
            </div>
          )}

          <div className="controls-secondary">
            <div className="controls-secondary-left">
              <button
                type="button"
                className={`btn btn-sm rec-nav-btn ${viewMode === "recommender" ? "btn-primary" : ""}`}
                onClick={() =>
                  setViewMode((v) => (v === "recommender" ? lastChecklistViewRef.current : "recommender"))
                }
                id="btn-view-recommender"
              >
                <Package size={14} /> Boosters
              </button>

              {isChecklistView && (
                <>
                  <select
                    className="select-input"
                    aria-label="Ordenar treinadoras"
                    value={sortMode}
                    onChange={(e) => {
                      clearSavedBrowseState();
                      setSortMode(e.target.value as SortMode);
                    }}
                  >
                    <option value="id-asc">A → Z (#001 → #{totalCount})</option>
                    <option value="id-desc">Z → A (#{totalCount} → #001)</option>
                    <option value="name-asc">Nome (A → Z)</option>
                    <option value="name-desc">Nome (Z → A)</option>
                  </select>

                  <button
                    type="button"
                    className={`btn btn-sm ${showFilters || activeAdvancedCount > 0 ? "btn-primary" : ""}`}
                    onClick={() => setShowFilters((v) => !v)}
                    id="btn-toggle-filters"
                    aria-expanded={showFilters}
                  >
                    <Filter size={14} />
                    Filtros
                    {activeAdvancedCount > 0 && (
                      <span
                        className="filter-badge"
                        style={{
                          background: "rgba(255,255,255,0.22)",
                          color: "#fff",
                        }}
                      >
                        {activeAdvancedCount}
                      </span>
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                className={`btn btn-sm ${showTools ? "btn-primary" : ""}`}
                onClick={() => setShowTools((v) => !v)}
              >
                <Wrench size={14} /> Ações &amp; CSV
              </button>

              {viewMode !== "recommender" && (
                <button
                  type="button"
                  className={`btn btn-sm ${displayArt === "tcg" ? "btn-primary" : ""}`}
                  onClick={() => setDisplayArt((m) => (m === "default" ? "tcg" : "default"))}
                  title="Alternar entre carta de referência e a carta real escolhida na TCGdex"
                  id="btn-toggle-art"
                >
                  <ImageIcon size={14} />
                  {displayArt === "tcg" ? "Minha Carta" : "Carta Ref."}
                  {tcgArtCount > 0 && displayArt === "default" ? ` (${tcgArtCount})` : ""}
                </button>
              )}
            </div>

            <div className="segmented" role="group" aria-label="Modo de exibição">
              <button
                type="button"
                className={viewMode === "cards" ? "active" : ""}
                onClick={() => setViewMode("cards")}
                title="Cartões com foto ao lado"
                id="btn-view-cards"
              >
                <LayoutList size={15} />
              </button>
              <button
                type="button"
                className={viewMode === "grid" ? "active" : ""}
                onClick={() => setViewMode("grid")}
                title="Grade compacta"
                id="btn-view-grid"
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                className={viewMode === "binder" ? "active" : ""}
                onClick={() => setViewMode("binder")}
                title="Modo Pasta Física (2×2, 3×3, 4×3 ou 4×4)"
                id="btn-view-binder"
                style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
              >
                <BookOpen size={15} />
                <span className="hide-mobile">Pasta</span>
              </button>
            </div>
          </div>

          {showFilters && isChecklistView && (
            <div className="advanced-panel">
              <div>
                <div className="filter-section-head">
                  <span className="filter-label">Categoria da Treinadora</span>
                  <button
                    type="button"
                    className={`type-filter-chip ${onlyWithVariations ? "active" : ""}`}
                    onClick={() => {
                      clearSavedBrowseState();
                      setOnlyWithVariations((v) => !v);
                    }}
                  >
                    Somente c/ variações
                  </button>
                </div>

                <div className="types-grid">
                  {TRAINER_CATEGORY_KEYS.map((key) => {
                    const meta = TRAINER_CATEGORIES[key];
                    const active = selectedCategories.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`type-filter-chip ${active ? "active" : ""}`}
                        style={
                          active
                            ? { backgroundColor: meta.bg, color: meta.fg, borderColor: meta.fg }
                            : undefined
                        }
                        onClick={() => toggleCategoryFilter(key)}
                      >
                        <span
                          className="type-dot"
                          style={{ backgroundColor: active ? meta.fg : meta.bg }}
                        />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="filter-section-head">
                  <span className="filter-label">Detalhes da Carta TCG</span>
                  {activeAdvancedCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={clearAdvancedFilters}
                    >
                      Limpar filtros avançados
                    </button>
                  )}
                </div>

                <div className="card-detail-filters">
                  <label className="field">
                    Idioma da carta
                    <select
                      value={langFilter}
                      onChange={(e) => {
                        clearSavedBrowseState();
                        setLangFilter(e.target.value);
                      }}
                    >
                      <option value="">Todos (pt-BR / en-US)</option>
                      {CARD_LANGUAGES.filter((l) => l.value).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    Raridade
                    <select
                      value={rarityFilter}
                      onChange={(e) => {
                        clearSavedBrowseState();
                        setRarityFilter(e.target.value);
                      }}
                    >
                      <option value="">Todas as raridades</option>
                      {CARD_RARITIES.filter((r) => r.value).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    Reverse Holo
                    <select
                      value={reverseFilter}
                      onChange={(e) => {
                        clearSavedBrowseState();
                        setReverseFilter(e.target.value as TriFilter);
                      }}
                    >
                      <option value="any">Qualquer</option>
                      <option value="yes">Sim</option>
                      <option value="no">Não</option>
                    </select>
                  </label>

                  <label className="field">
                    1ª Edição
                    <select
                      value={firstEdFilter}
                      onChange={(e) => {
                        clearSavedBrowseState();
                        setFirstEdFilter(e.target.value as TriFilter);
                      }}
                    >
                      <option value="any">Qualquer</option>
                      <option value="yes">Sim</option>
                      <option value="no">Não</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {showTools && (
            <div className="tools-bar">
              <button type="button" className="btn btn-sm" onClick={() => setWhatsAppOpen(true)}>
                <MessageCircle size={14} /> Lista WhatsApp
              </button>
              <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
                <Download size={14} /> Exportar CSV
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                style={{ display: "none" }}
                onChange={(e) => void handleImportCsv(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => csvInputRef.current?.click()}
              >
                <Upload size={14} /> Importar CSV
              </button>
              <button type="button" className="btn btn-sm" onClick={() => handlePrint("current")}>
                <Printer size={14} /> Imprimir lista
              </button>
              <button type="button" className="btn btn-sm" onClick={() => handlePrint("missing")}>
                <Printer size={14} /> Imprimir faltantes
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={Boolean(precaching)}
                onClick={() => void handlePrecacheVisible()}
                title="Baixar imagens em cache para usar sem internet em lojas e eventos"
              >
                {precaching ? (
                  <RefreshCw size={14} className="spin" />
                ) : (
                  <HardDriveDownload size={14} />
                )}
                {precaching
                  ? `Cache ${precaching.done}/${precaching.total}`
                  : "Salvar imagens offline"}
              </button>
              <label className="checkbox-row" style={{ fontSize: "0.78rem", marginLeft: "0.25rem" }}>
                <input
                  type="checkbox"
                  checked={binderLayout.showSlotBadge}
                  onChange={(e) => updateBinderLayout({ showSlotBadge: e.target.checked })}
                />
                Mostrar nº da pasta/página nos cartões
              </label>
              {customPositionsCount > 0 && (
                <button
                  type="button"
                  id="btn-reset-all-locations"
                  className="btn btn-sm"
                  onClick={() => {
                    if (
                      confirm(
                        `Redefinir ${customPositionsCount} posição(ões) personalizada(s) do fichário "${activeBinder.name}" para o padrão automático? Um snapshot local será salvo antes.`,
                      )
                    ) {
                      resetAllCustomPositions();
                      showToast("Posições redefinidas para o padrão!");
                    }
                  }}
                >
                  <RotateCcw size={14} /> Redefinir pastas/páginas ({customPositionsCount})
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  if (collectedCount === 0) return;
                  if (
                    confirm(
                      `Desmarcar todas as ${collectedCount} treinadoras do fichário "${activeBinder.name}"? Um snapshot local será salvo antes.`,
                    )
                  ) {
                    clearActiveBinder();
                    showToast("Fichário limpo (snapshot local salvo).");
                  }
                }}
              >
                <Trash2 size={14} /> Limpar fichário
              </button>
            </div>
          )}
        </section>

        {/* Main Content */}
        {viewMode === "recommender" ? (
          <SetRecommenderView
            collected={activeBinder.collected}
            binderName={activeBinder.name}
            initialTrainerId={recommenderTrainerId}
            onConsumeInitialTrainer={() => setRecommenderTrainerId(null)}
            onOpenTrainerDetails={handleEditDetails}
          />
        ) : viewMode === "binder" ? (
          <BinderPageView
            collected={activeBinder.collected}
            customPositions={activeBinder.customPositions}
            settings={binderLayout}
            displayArt={displayArt}
            onUpdateSettings={updateBinderLayout}
            onToggle={handleToggleTrainer}
            onEditDetails={handleEditDetails}
          />
        ) : (
          <>
            <div className="results-meta">
              <div className="results-meta-summary">
                <span>
                  Exibindo <strong>{filteredTrainers.length.toLocaleString("pt-BR")}</strong>{" "}
                  treinadoras
                  {!compactSearchActive && regionFilter
                    ? ` • ${TRAINER_REGIONS[regionFilter].label}`
                    : ""}
                  {!compactSearchActive && statusFilter === "upgrade" ? " • Buscando Upgrade" : ""}
                  {!compactSearchActive && statusFilter === "trade"
                    ? " • Repetidas para Troca"
                    : ""}
                </span>
                {compactSearchActive &&
                  compactFilterChips.map((chip) => (
                    <span key={chip} className="results-filter-pill">
                      {chip}
                    </span>
                  ))}
              </div>
              <div className="results-meta-actions">
                {isSearching && (
                  <button
                    type="button"
                    id="btn-toggle-search-panels"
                    className={`btn btn-sm ${showSearchPanels ? "btn-primary" : ""}`}
                    aria-expanded={showSearchPanels}
                    onClick={() => setShowSearchPanels((v) => !v)}
                  >
                    <Filter size={13} />
                    {showSearchPanels ? "Ocultar filtros" : "Filtros"}
                    {!showSearchPanels && searchPanelsFilterCount > 0 && (
                      <span className="filter-badge">{searchPanelsFilterCount}</span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {filteredTrainers.length === 0 ? (
              <div className="empty-state">
                <Search size={32} />
                <h3>Nenhuma treinadora encontrada</h3>
                <p>Tente limpar a busca ou ajustar os filtros ativos.</p>
                <button type="button" className="btn btn-primary" onClick={clearAllFilters}>
                  Limpar filtros
                </button>
              </div>
            ) : (
              <>
                <section
                  className={viewMode === "grid" ? "pokemon-grid-compact" : "pokemon-list-cards"}
                  aria-label="Lista de treinadoras"
                >
                  {visibleTrainers.map((trainer) => (
                    <TrainerCard
                      key={trainer.id}
                      trainer={trainer}
                      details={activeBinder.collected[String(trainer.id)]}
                      viewMode={viewMode}
                      displayArt={displayArt}
                      binderLayout={binderLayout}
                      customPosition={activeBinder.customPositions?.[String(trainer.id)]}
                      onToggle={handleToggleTrainer}
                      onEditDetails={handleEditDetails}
                    />
                  ))}
                </section>
                {visibleCount < filteredTrainers.length && (
                  <div ref={loadMoreRef} className="load-more-sentinel">
                    Carregando mais ({visibleCount}/{filteredTrainers.length})...
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {showBackToTop && (
        <button
          type="button"
          className="back-to-top"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Voltar ao topo"
          title="Voltar ao topo"
        >
          <ArrowUp size={20} />
        </button>
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      <CardDetailsModal
        trainer={editingTrainer}
        details={editingTrainer ? activeBinder.collected[String(editingTrainer.id)] : undefined}
        collected={activeBinder.collected}
        customPositions={activeBinder.customPositions}
        binderLayout={binderLayout}
        onClose={() => setEditingTrainer(null)}
        onSave={(trainerId, details, markCollected) => {
          saveCardDetails(trainerId, details, markCollected);
          setEditingTrainer(null);
          showToast(
            markCollected
              ? "Detalhes da treinadora salvos!"
              : "Treinadora removida da coleção.",
          );
        }}
        onSaveCustomPosition={(trainerId, pos) => {
          saveCustomPosition(trainerId, pos);
          showToast(pos ? "Posição personalizada salva." : "Posição voltou ao automático.");
        }}
        onFindInBoosters={handleFindInBoosters}
      />

      <BackupDialog open={backupOpen} onClose={() => setBackupOpen(false)} />
      <BindersModal open={bindersOpen} onClose={() => setBindersOpen(false)} />
      <ShareProgressModal
        open={shareOpen}
        binder={activeBinder}
        onClose={() => setShareOpen(false)}
      />
      <WhatsAppListModal
        open={whatsAppOpen}
        binderName={activeBinder.name}
        scopeLabel={scopeLabel}
        scopedTrainers={filteredTrainers}
        collected={activeBinder.collected}
        onClose={() => setWhatsAppOpen(false)}
      />
      <CardScannerModal
        open={scannerOpen}
        collected={activeBinder.collected}
        onClose={() => setScannerOpen(false)}
        onSaveCard={(trainerId, details, markCollected) => {
          saveCardDetails(trainerId, details, markCollected);
          showToast(
            markCollected ? "Carta salva na coleção!" : "Carta removida da coleção.",
          );
        }}
        onToast={showToast}
      />
    </>
  );
}
