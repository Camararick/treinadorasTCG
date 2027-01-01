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
  ArrowLeftRight,
  ArrowUp,
  BookMarked,
  BookOpen,
  Camera,
  CheckCheck,
  Cloud,
  Download,
  Filter,
  HardDriveDownload,
  Image as ImageIcon,
  Layers,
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
  Square,
  Star,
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
  TRAINER_LETTERS,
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
    setManyTrainers,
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
  const lastBrowseViewRef = useRef<"cards" | "grid" | "binder">("cards");

  useEffect(() => {
    if (viewMode !== "recommender") {
      lastBrowseViewRef.current = viewMode;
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
  const [letterFilter, setLetterFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [regionFilter, setRegionFilter] = useState<TrainerRegionKey | "">("");
  const [categoryFilter, setCategoryFilter] = useState<TrainerCategoryKey | "">("");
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

  // Toast, pagination, scroll-to-top
  const [toast, setToast] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_CHUNK);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [showSearchPanels, setShowSearchPanels] = useState(false);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);

  const headerRef = useRef<HTMLElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const scrollBarRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowBackToTop(window.scrollY > 420);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const syncHeaderHeight = () => {
      document.documentElement.style.setProperty(
        "--app-header-height",
        `${Math.ceil(el.getBoundingClientRect().height)}px`,
      );
    };
    syncHeaderHeight();
    const ro = new ResizeObserver(syncHeaderHeight);
    ro.observe(el);
    window.addEventListener("resize", syncHeaderHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncHeaderHeight);
    };
  }, [showFilters, showTools, isOnline]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const updateOffset = () => {
      const gap = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffset(gap > 120 ? gap : 0);
    };
    updateOffset();
    vv.addEventListener("resize", updateOffset);
    vv.addEventListener("scroll", updateOffset);
    return () => {
      vv.removeEventListener("resize", updateOffset);
      vv.removeEventListener("scroll", updateOffset);
    };
  }, []);

  const collected = activeBinder.collected;

  // Counters
  const counts = useMemo(() => {
    let total = 0;
    let upgrade = 0;
    let trade = 0;
    let variationsTotal = 0;
    const byLetter: Record<string, { got: number; total: number }> = {};

    for (const t of TRAINERS) {
      if (!byLetter[t.letter]) byLetter[t.letter] = { got: 0, total: 0 };
      byLetter[t.letter].total += 1;
      if (t.variations.length > 1) variationsTotal += 1;
      const d = collected[String(t.id)];
      if (d) {
        total += 1;
        byLetter[t.letter].got += 1;
        if (d.wantUpgrade) upgrade += 1;
        if (d.forTrade) trade += 1;
      }
    }

    return {
      total,
      missing: TRAINERS.length - total,
      upgrade,
      trade,
      variationsTotal,
      byLetter,
    };
  }, [collected]);

  const progressPct = TRAINERS.length > 0 ? (counts.total / TRAINERS.length) * 100 : 0;

  const customPositionsCount = useMemo(
    () => Object.keys(activeBinder.customPositions ?? {}).length,
    [activeBinder.customPositions],
  );

  // Filtered list
  const filteredTrainers = useMemo(() => {
    const q = normalizeQuery(search.replace(/^#/, ""));

    const list = TRAINERS.filter((t) => {
      const details = collected[String(t.id)];
      const has = Boolean(details);

      if (letterFilter && t.letter !== letterFilter) return false;
      if (regionFilter && t.region !== regionFilter) return false;
      if (categoryFilter && t.category !== categoryFilter) return false;
      if (onlyWithVariations && t.variations.length <= 1) return false;

      if (statusFilter === "collected" && !has) return false;
      if (statusFilter === "missing" && has) return false;
      if (statusFilter === "upgrade" && !details?.wantUpgrade) return false;
      if (statusFilter === "trade" && !details?.forTrade) return false;

      if (langFilter && details?.language !== langFilter) return false;
      if (rarityFilter && details?.rarity !== rarityFilter) return false;
      if (reverseFilter === "yes" && !details?.reverseHolo) return false;
      if (reverseFilter === "no" && details?.reverseHolo) return false;
      if (firstEdFilter === "yes" && !details?.firstEdition) return false;
      if (firstEdFilter === "no" && details?.firstEdition) return false;

      if (q) {
        const idStr = String(t.id);
        const padId = idStr.padStart(3, "0");
        if (idStr === q || padId.includes(q)) return true;

        const terms = getTrainerSearchTerms(t);
        const matchesTrainer = terms.some((term) => normalizeQuery(term).includes(q));
        if (matchesTrainer) return true;

        if (normalizeQuery(TRAINER_REGIONS[t.region].label).includes(q)) return true;
        if (normalizeQuery(TRAINER_CATEGORIES[t.category].label).includes(q)) return true;
        if (details?.setName && normalizeQuery(details.setName).includes(q)) return true;
        if (details?.notes && normalizeQuery(details.notes).includes(q)) return true;
        if (details?.cardName && normalizeQuery(details.cardName).includes(q)) return true;
        return false;
      }

      return true;
    });

    if (sortMode === "id-desc") {
      return [...list].sort((a, b) => b.id - a.id);
    }
    if (sortMode === "name-asc") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    }
    if (sortMode === "name-desc") {
      return [...list].sort((a, b) => b.name.localeCompare(a.name, "pt-BR"));
    }
    return list;
  }, [
    search,
    letterFilter,
    regionFilter,
    categoryFilter,
    onlyWithVariations,
    statusFilter,
    langFilter,
    rarityFilter,
    reverseFilter,
    firstEdFilter,
    sortMode,
    collected,
  ]);

  useEffect(() => {
    setVisibleCount(PAGE_CHUNK);
  }, [
    search,
    letterFilter,
    regionFilter,
    categoryFilter,
    onlyWithVariations,
    statusFilter,
    langFilter,
    rarityFilter,
    reverseFilter,
    firstEdFilter,
    sortMode,
  ]);

  // Infinite scroll sentinel
  useEffect(() => {
    if (!isChecklistView) return;
    const node = sentinelRef.current;
    if (!node) return;
    if (visibleCount >= filteredTrainers.length) return;

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((prev) => Math.min(prev + PAGE_CHUNK, filteredTrainers.length));
        }
      },
      { rootMargin: "320px" },
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [isChecklistView, visibleCount, filteredTrainers.length]);

  const visibleTrainers = filteredTrainers.slice(0, visibleCount);

  const hasActiveAdvancedFilters = Boolean(
    regionFilter ||
      categoryFilter ||
      langFilter ||
      rarityFilter ||
      reverseFilter !== "any" ||
      firstEdFilter !== "any" ||
      onlyWithVariations ||
      sortMode !== "id-asc",
  );

  const hasAnyFilter = Boolean(
    search.trim() || letterFilter || statusFilter !== "all" || hasActiveAdvancedFilters,
  );

  const clearAllFilters = () => {
    setSearch("");
    setLetterFilter("");
    setRegionFilter("");
    setCategoryFilter("");
    setLangFilter("");
    setRarityFilter("");
    setReverseFilter("any");
    setFirstEdFilter("any");
    setOnlyWithVariations(false);
    setStatusFilter("all");
    setSortMode("id-asc");
  };

  const scopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (letterFilter) parts.push(`Letra ${letterFilter}`);
    if (regionFilter) parts.push(TRAINER_REGIONS[regionFilter].label);
    if (categoryFilter) parts.push(TRAINER_CATEGORIES[categoryFilter].label);
    if (search.trim()) parts.push(`"${search.trim()}"`);
    return parts.length > 0 ? parts.join(" · ") : "Lista Completa";
  }, [letterFilter, regionFilter, categoryFilter, search]);

  const handleToggleTrainer = useCallback(
    (trainerId: number) => {
      toggleTrainer(trainerId);
    },
    [toggleTrainer],
  );

  const handleEditDetails = useCallback((trainer: TrainerEntry) => {
    setEditingTrainer(trainer);
  }, []);

  const handleBulkMark = (markCollected: boolean) => {
    if (filteredTrainers.length === 0) return;
    const actionLabel = markCollected ? "marcar" : "desmarcar";
    if (
      !window.confirm(
        `Deseja ${actionLabel} todas as ${filteredTrainers.length} treinadoras filtradas no fichário "${activeBinder.name}"?`,
      )
    ) {
      return;
    }
    setManyTrainers(
      filteredTrainers.map((t) => t.id),
      markCollected,
    );
    showToast(
      markCollected
        ? `${filteredTrainers.length} treinadoras marcadas como obtidas.`
        : `${filteredTrainers.length} treinadoras removidas.`,
    );
  };

  const handleExportCsv = () => {
    const csv = exportBinderToCsv(collected, activeBinder.customPositions);
    const filename = `treinadoras-tcg-${dataISOEmBrasilia()}.csv`;
    downloadTextFile(csv, filename, "text/csv;charset=utf-8");
    showToast(`CSV exportado (${filename}).`);
  };

  const handleImportCsvChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const map = parseCsvToCollected(text);
      const count = Object.keys(map).length;
      if (count === 0) {
        showToast("Nenhuma treinadora marcada encontrada no CSV.");
        return;
      }
      const replace = window.confirm(
        `Foram encontradas ${count} treinadoras no CSV.\n\nOK = MESCLAR com o fichário atual.\nCancelar = escolher novamente (para substituir, limpe o fichário antes).`,
      );
      if (!replace) return;
      importCollectedMap(map, "merge");
      showToast(`${count} treinadoras importadas do CSV!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao importar CSV.");
    }
  };

  const handlePrecacheImages = async () => {
    if (precaching) return;
    setPrecaching({ done: 0, total: TRAINERS.length });
    const res = await precacheTrainerImages(
      TRAINERS.map((t) => t.id),
      (done, total) => setPrecaching({ done, total }),
    );
    setPrecaching(null);
    showToast(`Cache offline concluído: ${res.cached} imagens salvas (${res.failed} indisponíveis).`);
  };

  const handleClearBinder = () => {
    if (
      !window.confirm(
        `Tem certeza que deseja limpar TODAS as cartas do fichário "${activeBinder.name}"? Um backup automático local será salvo antes.`,
      )
    ) {
      return;
    }
    clearActiveBinder();
    showToast(`Fichário "${activeBinder.name}" limpo.`);
  };

  const handleOpenRecommenderForTrainer = useCallback((trainer: TrainerEntry) => {
    setEditingTrainer(null);
    setRecommenderTrainerId(trainer.id);
    setViewMode("recommender");
  }, []);

  const syncDotClass =
    syncStatus === "synced"
      ? "sync-dot ok"
      : syncStatus === "syncing"
        ? "sync-dot syncing"
        : syncStatus === "pending"
          ? "sync-dot pending"
          : syncStatus === "error"
            ? "sync-dot error"
            : "sync-dot off";

  const showFloatingSearch = isChecklistView && keyboardOffset > 0 && isSearchFocused;

  return (
    <div className="app-shell">
      <input
        ref={csvInputRef}
        type="file"
        accept=".csv,text/csv"
        style={{ display: "none" }}
        onChange={handleImportCsvChange}
      />

      <header className="app-header" ref={headerRef}>
        <div className="header-inner">
          <div className="header-top-row">
            <div className="brand">
              <div className="brand-mark" aria-hidden="true">
                <Layers size={18} strokeWidth={2.4} />
              </div>
              <div className="brand-text">
                <h1>Treinadoras TCG</h1>
                <div className="brand-sub">
                  <span>{TRAINERS.length} treinadoras</span>
                  <span className="hide-mobile">· {counts.variationsTotal} c/ variações</span>
                  <span className="hide-mobile">· pt-BR &amp; en-US</span>
                </div>
              </div>
            </div>

            <div className="header-actions">
              <button
                type="button"
                className="btn btn-sm binder-switch-btn"
                onClick={() => setBindersOpen(true)}
                title="Gerenciar fichários"
              >
                <BookMarked size={15} />
                <span className="binder-btn-name">{activeBinder.name}</span>
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setScannerOpen(true)}
                title="Escanear carta com câmera ou foto"
              >
                <Camera size={15} />
                <span className="hide-mobile">Scanner</span>
              </button>

              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setBackupOpen(true)}
                title={
                  syncConfig.url
                    ? `Google Drive (${syncStatus})`
                    : "Configurar sincronização Google Drive"
                }
                aria-label="Sincronização Google Drive e Backups"
                style={{ position: "relative" }}
              >
                <Cloud size={17} />
                <span className={syncDotClass} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
                title={theme === "dark" ? "Modo claro" : "Modo escuro"}
                aria-label="Alternar tema"
              >
                {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              <button
                type="button"
                className={`btn btn-sm btn-icon ${showTools ? "active-toggle" : ""}`}
                onClick={() => setShowTools((v) => !v)}
                title="Mais ferramentas"
                aria-label="Mais ferramentas"
              >
                <Wrench size={16} />
              </button>
            </div>
          </div>

          <div className="progress-strip">
            <div className="progress-track" role="progressbar" aria-valuenow={counts.total} aria-valuemin={0} aria-valuemax={TRAINERS.length}>
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="progress-stats">
              <strong>
                {counts.total}/{TRAINERS.length}
              </strong>{" "}
              <span>({progressPct.toFixed(1)}%)</span>
              {!isOnline && (
                <span className="offline-pill" title="Você está sem conexão com a internet">
                  <WifiOff size={12} /> Offline
                </span>
              )}
            </div>
          </div>

          {showTools && (
            <div className="tools-drawer">
              <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
                <Download size={14} /> Exportar CSV
              </button>
              <button type="button" className="btn btn-sm" onClick={() => csvInputRef.current?.click()}>
                <Upload size={14} /> Importar CSV
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setWhatsAppOpen(true)}>
                <MessageCircle size={14} /> Lista WhatsApp
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setShareOpen(true)}>
                <Share2 size={14} /> Card PNG
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handlePrecacheImages}
                disabled={Boolean(precaching)}
              >
                {precaching ? <RefreshCw size={14} className="spin" /> : <HardDriveDownload size={14} />}
                {precaching
                  ? `Salvando ${precaching.done}/${precaching.total}`
                  : "Salvar imagens offline"}
              </button>
              <button type="button" className="btn btn-sm" onClick={() => window.print()}>
                <Printer size={14} /> Imprimir
              </button>
              {customPositionsCount > 0 && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (window.confirm(`Resetar ${customPositionsCount} posições personalizadas da pasta física?`)) {
                      resetAllCustomPositions();
                      showToast("Posições personalizadas resetadas.");
                    }
                  }}
                >
                  <RotateCcw size={14} /> Resetar posições ({customPositionsCount})
                </button>
              )}
              <button type="button" className="btn btn-sm btn-danger" onClick={handleClearBinder}>
                <Trash2 size={14} /> Limpar fichário
              </button>
            </div>
          )}

          <div className="header-controls-row">
            <div className="search-wrap" ref={scrollBarRef}>
              <Search size={16} className="search-icon" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="search"
                className="search-input"
                placeholder="Buscar treinadora, variação, nome EN/PT, região..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => {
                  setIsSearchFocused(true);
                  setShowSearchPanels(true);
                }}
                onBlur={() => setIsSearchFocused(false)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearch("")}
                  aria-label="Limpar busca"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="segmented view-switcher" role="tablist" aria-label="Modo de visualização">
              <button
                type="button"
                className={viewMode === "cards" ? "active" : ""}
                onClick={() => setViewMode("cards")}
                title="Lista em cartões"
              >
                <LayoutList size={15} />
              </button>
              <button
                type="button"
                className={viewMode === "grid" ? "active" : ""}
                onClick={() => setViewMode("grid")}
                title="Grade compacta"
              >
                <LayoutGrid size={15} />
              </button>
              <button
                type="button"
                className={viewMode === "binder" ? "active" : ""}
                onClick={() => setViewMode("binder")}
                title="Pasta física"
              >
                <BookOpen size={15} />
              </button>
              <button
                type="button"
                className={viewMode === "recommender" ? "active" : ""}
                onClick={() => setViewMode("recommender")}
                title="Onde encontrar em boosters"
              >
                <Package size={15} />
              </button>
            </div>

            {isChecklistView && (
              <>
                <button
                  type="button"
                  className={`btn btn-sm ${displayArt === "tcg" ? "btn-primary" : ""}`}
                  onClick={() => setDisplayArt((m) => (m === "default" ? "tcg" : "default"))}
                  title="Alternar entre carta de referência e minha carta selecionada"
                >
                  <ImageIcon size={14} />
                  <span className="hide-mobile">{displayArt === "tcg" ? "Minha carta" : "Carta ref."}</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${showFilters || hasActiveAdvancedFilters ? "active-toggle" : ""}`}
                  onClick={() => setShowFilters((v) => !v)}
                  title="Filtros avançados"
                >
                  <Filter size={14} />
                  <span className="hide-mobile">Filtros</span>
                </button>
              </>
            )}
          </div>

          {viewMode !== "recommender" && (
            <div className="letter-bar" aria-label="Filtrar por letra inicial">
              <button
                type="button"
                className={`letter-pill ${letterFilter === "" ? "active" : ""}`}
                onClick={() => setLetterFilter("")}
              >
                Todas
              </button>
              {TRAINER_LETTERS.map((ltr) => {
                const st = counts.byLetter[ltr];
                const isDone = st && st.got === st.total && st.total > 0;
                return (
                  <button
                    key={ltr}
                    type="button"
                    className={`letter-pill ${letterFilter === ltr ? "active" : ""} ${isDone ? "complete" : ""}`}
                    onClick={() => setLetterFilter((prev) => (prev === ltr ? "" : ltr))}
                    title={st ? `${ltr}: ${st.got}/${st.total}` : ltr}
                  >
                    {ltr}
                  </button>
                );
              })}
            </div>
          )}

          {isChecklistView && (
            <div className="status-chips">
              <button
                type="button"
                className={`chip ${statusFilter === "all" ? "active" : ""}`}
                onClick={() => setStatusFilter("all")}
              >
                Todas ({TRAINERS.length})
              </button>
              <button
                type="button"
                className={`chip ${statusFilter === "collected" ? "active" : ""}`}
                onClick={() => setStatusFilter("collected")}
              >
                Tenho ({counts.total})
              </button>
              <button
                type="button"
                className={`chip ${statusFilter === "missing" ? "active" : ""}`}
                onClick={() => setStatusFilter("missing")}
              >
                Faltam ({counts.missing})
              </button>
              <button
                type="button"
                className={`chip ${statusFilter === "upgrade" ? "active" : ""}`}
                onClick={() => setStatusFilter("upgrade")}
              >
                <Star size={12} /> Upgrade ({counts.upgrade})
              </button>
              <button
                type="button"
                className={`chip ${statusFilter === "trade" ? "active" : ""}`}
                onClick={() => setStatusFilter("trade")}
              >
                <ArrowLeftRight size={12} /> Troca ({counts.trade})
              </button>
              {hasAnyFilter && (
                <button type="button" className="chip clear-chip" onClick={clearAllFilters}>
                  <X size={12} /> Limpar filtros
                </button>
              )}
            </div>
          )}

          {isChecklistView && showFilters && (
            <div className="advanced-filters">
              <label className="filter-field">
                <span>Região</span>
                <select
                  className="select-input"
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value as TrainerRegionKey | "")}
                >
                  <option value="">Todas as regiões</option>
                  {TRAINER_REGION_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {TRAINER_REGIONS[k].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>Categoria</span>
                <select
                  className="select-input"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as TrainerCategoryKey | "")}
                >
                  <option value="">Todas as categorias</option>
                  {TRAINER_CATEGORY_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {TRAINER_CATEGORIES[k].label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>Idioma</span>
                <select
                  className="select-input"
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value)}
                >
                  <option value="">Todos (pt-BR / en-US)</option>
                  {CARD_LANGUAGES.filter((l) => l.value).map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>Raridade</span>
                <select
                  className="select-input"
                  value={rarityFilter}
                  onChange={(e) => setRarityFilter(e.target.value)}
                >
                  <option value="">Todas</option>
                  {CARD_RARITIES.filter((r) => r.value).map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="filter-field">
                <span>Reverse Holo</span>
                <select
                  className="select-input"
                  value={reverseFilter}
                  onChange={(e) => setReverseFilter(e.target.value as TriFilter)}
                >
                  <option value="any">Qualquer</option>
                  <option value="yes">Sim</option>
                  <option value="no">Não</option>
                </select>
              </label>

              <label className="filter-field">
                <span>1ª Edição</span>
                <select
                  className="select-input"
                  value={firstEdFilter}
                  onChange={(e) => setFirstEdFilter(e.target.value as TriFilter)}
                >
                  <option value="any">Qualquer</option>
                  <option value="yes">Sim</option>
                  <option value="no">Não</option>
                </select>
              </label>

              <label className="filter-field">
                <span>Ordenação</span>
                <select
                  className="select-input"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="id-asc">A → Z (#001 → #{TRAINERS.length})</option>
                  <option value="id-desc">Z → A (#{TRAINERS.length} → #001)</option>
                  <option value="name-asc">Nome (A → Z)</option>
                  <option value="name-desc">Nome (Z → A)</option>
                </select>
              </label>

              <label className="checkbox-row" style={{ alignSelf: "end", paddingBottom: "0.45rem" }}>
                <input
                  type="checkbox"
                  checked={onlyWithVariations}
                  onChange={(e) => setOnlyWithVariations(e.target.checked)}
                />
                Somente c/ variações
              </label>
            </div>
          )}

          {showSearchPanels && isChecklistView && filteredTrainers.length > 0 && (
            <div className="bulk-bar">
              <span>
                Mostrando <strong>{filteredTrainers.length}</strong> de {TRAINERS.length}
                {letterFilter ? ` · Letra ${letterFilter}` : ""}
              </span>
              <div className="bulk-actions">
                <button type="button" className="btn btn-sm" onClick={() => handleBulkMark(true)}>
                  <CheckCheck size={14} /> Marcar filtradas
                </button>
                <button type="button" className="btn btn-sm" onClick={() => handleBulkMark(false)}>
                  <Square size={14} /> Desmarcar filtradas
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main
        className="app-main"
        style={
          {
            paddingBottom: showFloatingSearch ? keyboardOffset + 96 : undefined,
          } as CSSProperties
        }
      >
        {viewMode === "recommender" ? (
          <SetRecommenderView
            collected={collected}
            binderName={activeBinder.name}
            initialTrainerId={recommenderTrainerId}
            onConsumeInitialTrainer={() => setRecommenderTrainerId(null)}
            onOpenTrainerDetails={(trainer) => setEditingTrainer(trainer)}
            onBack={() => setViewMode(lastBrowseViewRef.current)}
          />
        ) : viewMode === "binder" ? (
          <BinderPageView
            collected={collected}
            customPositions={activeBinder.customPositions}
            settings={binderLayout}
            displayArt={displayArt}
            letterFilter={letterFilter}
            onUpdateSettings={updateBinderLayout}
            onToggle={handleToggleTrainer}
            onEditDetails={handleEditDetails}
          />
        ) : filteredTrainers.length === 0 ? (
          <div className="empty-state">
            <Search size={32} />
            <h2>Nenhuma treinadora encontrada</h2>
            <p>Tente limpar a busca ou ajustar os filtros ativos.</p>
            <button type="button" className="btn btn-primary" onClick={clearAllFilters}>
              Limpar filtros
            </button>
          </div>
        ) : (
          <>
            <div className={`poke-grid ${viewMode === "grid" ? "compact" : ""}`}>
              {visibleTrainers.map((trainer) => (
                <TrainerCard
                  key={trainer.id}
                  trainer={trainer}
                  details={collected[String(trainer.id)]}
                  viewMode={viewMode}
                  displayArt={displayArt}
                  binderLayout={binderLayout}
                  customPosition={activeBinder.customPositions?.[String(trainer.id)]}
                  onToggle={handleToggleTrainer}
                  onEditDetails={handleEditDetails}
                />
              ))}
            </div>
            {visibleCount < filteredTrainers.length && (
              <div ref={sentinelRef} className="load-more-sentinel">
                Carregando mais ({visibleCount}/{filteredTrainers.length})...
              </div>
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
        details={editingTrainer ? collected[String(editingTrainer.id)] : undefined}
        collected={collected}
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
        onFindInBoosters={handleOpenRecommenderForTrainer}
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
        collected={collected}
        onClose={() => setWhatsAppOpen(false)}
      />
      <CardScannerModal
        open={scannerOpen}
        collected={collected}
        onClose={() => setScannerOpen(false)}
        onSaveCard={(trainerId, details, markCollected) => {
          saveCardDetails(trainerId, details, markCollected);
          showToast(
            markCollected ? "Carta salva na coleção!" : "Carta removida da coleção.",
          );
        }}
        onToast={showToast}
      />

      {/* Active binder indicator for screen readers */}
      <span className="sr-only">
        Fichário ativo: {activeBinder.name}. {data.binders.length} fichários no total.
      </span>
      {false && setActiveBinder}
    </div>
  );
}
