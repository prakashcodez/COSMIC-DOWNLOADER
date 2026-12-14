import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clipboard,
  Clock,
  Compass,
  Download,
  Eye,
  Film,
  FolderOpen,
  HardDrive,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Search,
  ShieldAlert,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import youtube3d from "../../assets/platforms/youtube-3d.png";
import instagram3d from "../../assets/platforms/instagram-3d.png";
import x3d from "../../assets/platforms/x-3d.png";
import pinterest3d from "../../assets/platforms/pinterest-3d.png";
import tiktok3d from "../../assets/platforms/tiktok-3d.png";
import reddit3d from "../../assets/platforms/reddit-3d.png";
import {
  FolderPlatformCard,
  type PlatformFolderVisualId,
} from "../../components/PlatformCards";
import type { AppRoute } from "../../components/layout/TopBar";
import {
  ThemedSelect,
  type ThemedSelectOption,
} from "../../components/ui/ThemedSelect";
import {
  coerceQualityKeyForFormat,
  getFormatOptions,
  getQualityOptionsForFormat,
  type FormatChoice,
} from "../../lib/formatOptions";
import { isValidHttpUrl, normalizePastedUrlText } from "../../lib/urlUtils";
import {
  useDownloadQueue,
  type BatchQueueItem,
} from "../../state/downloadQueue";
import "../../styles/explore.css";
import type {
  EngineError,
  ExploreChannelTab,
  ExploreItem,
  ExplorePlatformId,
  ExploreSourceKind,
  ExploreSourceResult,
  MediaInfo,
} from "../../types/mediaCore";

const PAGE_SIZE = 24;

const YOUTUBE_CHANNEL_TABS: Array<{ id: ExploreChannelTab; label: string }> = [
  { id: "videos", label: "Videos" },
  { id: "shorts", label: "Shorts" },
  { id: "streams", label: "Streams" },
  { id: "playlists", label: "Playlists" },
  { id: "posts", label: "Posts" },
];

function inferYouTubeChannelTabFromUrl(url: string): ExploreChannelTab | null {
  const clean = url.split("?")[0].trim().replace(/\/+$/, "").toLowerCase();
  if (!clean.includes("youtube.com")) return null;
  if (clean.endsWith("/shorts")) return "shorts";
  if (clean.endsWith("/streams") || clean.endsWith("/live")) return "streams";
  if (clean.endsWith("/playlists")) return "playlists";
  if (clean.endsWith("/posts") || clean.endsWith("/community")) return "posts";
  if (clean.endsWith("/videos")) return "videos";
  return null;
}

function looksLikeYouTubeChannelOrTabUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (!lower.includes("youtube.com")) return false;
  if (lower.includes("list=")) return false;
  return (
    lower.includes("/@") ||
    lower.includes("/channel/") ||
    lower.includes("/c/") ||
    lower.includes("/user/")
  );
}

interface ExplorePlatformMeta {
  id: ExplorePlatformId;
  visualId: PlatformFolderVisualId;
  name: string;
  subtitle: string;
  sectionTitle: string;
  sectionHint: string;
  placeholder: string;
  pngSrc?: string;
  fallbackIcon?: LucideIcon;
  tileBg?: string;
  cardClass: string;
}

const EXPLORE_PLATFORMS: ExplorePlatformMeta[] = [
  {
    id: "youtube",
    visualId: "youtube",
    name: "YouTube",
    subtitle: "Videos, Shorts & Playlists",
    sectionTitle: "YouTube Channels, Shorts & Playlists",
    sectionHint: "Paste a @handle, channel tab, or playlist link to browse and batch-download videos.",
    placeholder: "Paste a YouTube channel (@handle), playlist, or Shorts URL...",
    pngSrc: youtube3d,
    cardClass: "plat-youtube",
  },
  {
    id: "instagram",
    visualId: "instagram",
    name: "Instagram",
    subtitle: "Posts, Reels & Stories",
    sectionTitle: "Instagram Profiles, Reels & Posts",
    sectionHint: "Paste a public Instagram profile, Reel, or multi-photo carousel link.",
    placeholder: "Paste an Instagram profile, Reel, or post URL...",
    pngSrc: instagram3d,
    cardClass: "plat-instagram",
  },
  {
    id: "x",
    visualId: "x",
    name: "X (Twitter)",
    subtitle: "Posts, Videos & GIFs",
    sectionTitle: "X Profiles, Media & Threads",
    sectionHint: "Paste a public X profile, status post, or media thread link.",
    placeholder: "Paste an X (Twitter) profile or media post URL...",
    pngSrc: x3d,
    cardClass: "plat-x",
  },
  {
    id: "pinterest",
    visualId: "pinterest",
    name: "Pinterest",
    subtitle: "Pins, Videos & Boards",
    sectionTitle: "Pinterest Boards & Pins",
    sectionHint: "Paste a Pinterest board URL or pin link to extract full-resolution images and videos.",
    placeholder: "Paste a Pinterest board or pin URL...",
    pngSrc: pinterest3d,
    cardClass: "plat-pinterest",
  },
  {
    id: "tiktok",
    visualId: "tiktok",
    name: "TikTok",
    subtitle: "Videos & Profiles",
    sectionTitle: "TikTok Creator Profiles & Videos",
    sectionHint: "Paste a TikTok @creator profile or video URL to list and download clips.",
    placeholder: "Paste a TikTok profile or video URL...",
    pngSrc: tiktok3d,
    cardClass: "plat-tiktok",
  },
  {
    id: "reddit",
    visualId: "reddit",
    name: "Reddit",
    subtitle: "Posts & Media",
    sectionTitle: "Reddit Subreddits & Media Posts",
    sectionHint: "Paste a subreddit or post URL containing video, GIFs, or image galleries.",
    placeholder: "Paste a Reddit subreddit or post URL...",
    pngSrc: reddit3d,
    cardClass: "plat-reddit",
  },
  {
    id: "all",
    visualId: "more",
    name: "More Coming Soon",
    subtitle: "New platforms on the way",
    sectionTitle: "Universal Collection & Link Explorer",
    sectionHint: "Paste any supported channel, playlist, profile, board, or gallery URL above.",
    placeholder: "Paste any supported channel, playlist, or gallery URL...",
    fallbackIcon: Compass,
    cardClass: "plat-more",
  },
];

function inferExplorePlatformFromUrl(url: string): ExplorePlatformId {
  const lower = url.toLowerCase();
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
  if (lower.includes("instagram.com")) return "instagram";
  if (lower.includes("twitter.com") || lower.includes("x.com")) return "x";
  if (lower.includes("pinterest.") || lower.includes("pin.it")) return "pinterest";
  if (lower.includes("tiktok.com")) return "tiktok";
  if (lower.includes("reddit.com") || lower.includes("redd.it")) return "reddit";
  if (lower.includes("vimeo.com")) return "vimeo";
  if (lower.includes("soundcloud.com")) return "soundcloud";
  return "all";
}

interface ExplorePageProps {
  onNavigate?: (route: AppRoute) => void;
}

function parseInvokeError(err: unknown): EngineError {
  if (typeof err === "object" && err !== null && "summary" in err) {
    return err as EngineError;
  }
  if (typeof err === "string") {
    try {
      const parsed = JSON.parse(err);
      if (parsed && typeof parsed.summary === "string") {
        return parsed as EngineError;
      }
    } catch {
      // Fallback below
    }
  }
  return {
    category: "process_failed",
    engineId: null,
    exitCode: null,
    summary: typeof err === "string" ? err : "Unexpected exploration error.",
    rawDetail: JSON.stringify(err),
    recoverable: true,
  };
}

function formatSourceKindLabel(kind: ExploreSourceKind): string {
  switch (kind) {
    case "channel":
      return "Channel";
    case "playlist":
      return "Playlist";
    case "profile":
      return "Profile";
    case "board":
      return "Board";
    case "gallery":
      return "Gallery";
    case "collection":
      return "Collection";
  }
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function formatViewCount(views: number | null | undefined): string | null {
  if (views == null || !Number.isFinite(views) || views < 0) return null;
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1).replace(/\.0$/, "")}M views`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1).replace(/\.0$/, "")}K views`;
  }
  return `${views} views`;
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let val = bytes / 1024;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

const MAX_EXPLORE_SELECTION = 50;

function getItemKey(item: ExploreItem): string {
  return item.url || `${item.id}::${item.index}`;
}

function normalizeCollectionRoot(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const p = u.pathname
      .replace(/\/(videos|shorts|streams|playlists|posts|live|releases|podcasts|featured|community|about)\/?$/i, "")
      .replace(/\/+$/, "");
    return `${u.origin.toLowerCase()}${p.toLowerCase()}${u.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function formatQueueStateLabel(q: BatchQueueItem): string {
  switch (q.downloadState) {
    case "queued":
      return "Queued";
    case "downloading":
      return q.progress?.stage === "verifying"
        ? "Verifying"
        : q.progress?.stage === "post_processing"
        ? "Processing"
        : "Downloading";
    case "paused":
      return "Paused";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Idle";
  }
}

function getQueueBadgeClass(q: BatchQueueItem): string {
  switch (q.downloadState) {
    case "completed":
      return "badge-ok";
    case "failed":
      return "badge-err";
    case "paused":
    case "cancelled":
      return "badge-warn";
    case "downloading":
    case "queued":
      return "badge-kind";
    default:
      return "";
  }
}

const EXPLORE_RECENT_KEY = "cosmic_explore_recent_v1";

interface RecentExploreEntry {
  sourceUrl: string;
  title: string;
  platform: string;
  sourceKind: string;
  itemCount: number;
  engineId: string;
  analyzedAtIso: string;
}

function loadRecentExploreEntries(): RecentExploreEntry[] {
  try {
    const raw = localStorage.getItem(EXPLORE_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentExploreEntries(entries: RecentExploreEntry[]): void {
  try {
    localStorage.setItem(EXPLORE_RECENT_KEY, JSON.stringify(entries.slice(0, 6)));
  } catch {
    // Ignore storage quota errors
  }
}

type ExploreSortMode = "default" | "title" | "duration_desc" | "duration_asc" | "views_desc";

export function ExplorePage({ onNavigate }: ExplorePageProps) {
  const {
    tauriAvailable,
    downloadsDir,
    browseDownloadsDir,
    pendingExploreHandoff,
    clearExploreHandoff,
    enqueueExploreItems,
    items: queueItems,
    cancelItem,
    retryItem,
  } = useDownloadQueue();

  const urlInputId = useId();
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const requestSeqRef = useRef(0);
  const tabCacheRef = useRef<Record<string, ExploreSourceResult>>({});

  const [urlInput, setUrlInput] = useState("");
  const [selectedPlatform, setSelectedPlatform] =
    useState<ExplorePlatformId>("all");
  const [channelTab, setChannelTab] = useState<ExploreChannelTab>("videos");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [handoffTitleHint, setHandoffTitleHint] = useState<string | null>(null);
  const [error, setError] = useState<EngineError | null>(null);

  const [result, setResult] = useState<ExploreSourceResult | null>(null);
  const [loadedItems, setLoadedItems] = useState<ExploreItem[]>([]);
  const [selectedEntries, setSelectedEntries] = useState<
    Map<string, { item: ExploreItem; sourceUrl: string; platform: string }>
  >(() => new Map());
  const [selectionWarning, setSelectionWarning] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    open: boolean;
    targetDir: string;
    freeBytes: number | null;
    loadingDisk: boolean;
  }>({ open: false, targetDir: "", freeBytes: null, loadingDisk: false });
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [filterQuery, setFilterQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<"all" | "video" | "image" | "audio">("all");
  const [sortMode, setSortMode] = useState<ExploreSortMode>("default");
  const [recentAnalyses, setRecentAnalyses] = useState<RecentExploreEntry[]>(
    loadRecentExploreEntries
  );
  const [brokenThumbKeys, setBrokenThumbKeys] = useState<Set<string>>(
    new Set()
  );
  const [statusMessage, setStatusMessage] = useState<string>("");

  const [formatChoice, setFormatChoice] = useState<FormatChoice>("mp4");
  const [qualityKey, setQualityKey] = useState<string>("best");

  // Synthetic MediaInfo descriptor for gallery-dl sources so shared formatOptions stays exact
  const formatMediaContext = useMemo<MediaInfo | null>(() => {
    if (!result || result.engineId !== "gallery-dl") return null;
    return {
      engineId: "gallery-dl",
      platform: result.platform,
      extractorKey: result.extractorKey,
      sourceUrl: result.sourceUrl,
      kind: "gallery",
      id: "explore-gallery",
      title: result.title,
      uploader: result.uploader,
      durationSeconds: null,
      thumbnailUrl: result.thumbnailUrl,
      formats: [],
      items: [],
      warnings: [],
    };
  }, [result]);

  const formatSelectOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getFormatOptions(formatMediaContext).map((opt) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description,
      })),
    [formatMediaContext]
  );

  const qualitySelectOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getQualityOptionsForFormat(formatChoice, formatMediaContext).map((q) => ({
        value: q.key,
        label: q.label,
        description: q.description,
      })),
    [formatChoice, formatMediaContext]
  );

  const runExploreSource = useCallback(
    async (
      targetUrl: string,
      pageStart: number,
      append: boolean,
      tabOverride?: ExploreChannelTab,
      forceRefresh = false
    ) => {
      const trimmed = targetUrl.trim();
      if (!isValidHttpUrl(trimmed)) {
        setError({
          category: "invalid_url",
          engineId: null,
          exitCode: null,
          summary: "Enter a valid http:// or https:// channel, playlist, board, or gallery URL.",
          rawDetail: trimmed || "Empty URL",
          recoverable: true,
        });
        return;
      }

      if (!tauriAvailable) {
        setError({
          category: "missing_dependency",
          engineId: null,
          exitCode: null,
          summary:
            "Browser preview cannot run yt-dlp or gallery-dl. Launch the desktop app to explore live sources.",
          rawDetail: "window.__TAURI_INTERNALS__ not available.",
          recoverable: true,
        });
        return;
      }

      const explicitUrlTab = inferYouTubeChannelTabFromUrl(trimmed);
      const effectiveTab = looksLikeYouTubeChannelOrTabUrl(trimmed)
        ? tabOverride ?? explicitUrlTab ?? channelTab
        : undefined;

      const rootKey = normalizeCollectionRoot(trimmed);
      const tabCacheKey = `${rootKey}::${effectiveTab ?? "default"}`;
      const prevRootKey = result ? normalizeCollectionRoot(result.sourceUrl) : null;
      const isSameCollection = prevRootKey === rootKey;

      if (!append && !forceRefresh && pageStart === 1) {
        const cached = tabCacheRef.current[tabCacheKey];
        if (cached) {
          setError(null);
          setResult(cached);
          setLoadedItems(cached.items);
          setBrokenThumbKeys(new Set());
          setFilterQuery("");
          setMediaFilter("all");
          setSortMode("default");
          setStatusMessage(
            `Restored ${cached.items.length} cached item${cached.items.length === 1 ? "" : "s"} (${effectiveTab ?? cached.platform}).`
          );
          return;
        }
      }

      const seq = ++requestSeqRef.current;
      setError(null);
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setStatusMessage("");
      }

      try {
        const res = await invoke<ExploreSourceResult>("explore_source", {
          request: {
            url: trimmed,
            pageStart,
            pageSize: PAGE_SIZE,
            channelTab: effectiveTab ?? null,
          },
        });

        if (seq !== requestSeqRef.current) return;

        if (append) {
          setResult((prev) => (prev ? { ...res, sourceUrl: prev.sourceUrl } : res));
          setLoadedItems((prev) => {
            const existing = new Set(prev.map(getItemKey));
            const additions = res.items.filter(
              (item) => !existing.has(getItemKey(item))
            );
            const merged = [...prev, ...additions];
            tabCacheRef.current[tabCacheKey] = {
              ...res,
              sourceUrl: trimmed,
              items: merged,
            };
            return merged;
          });
          setStatusMessage(
            `Loaded ${res.items.length} more item${res.items.length === 1 ? "" : "s"}.`
          );
        } else {
          tabCacheRef.current[tabCacheKey] = res;
          setResult(res);
          setLoadedItems(res.items);
          if (!isSameCollection) {
            setSelectedEntries(new Map());
            setSelectionWarning(null);
          }
          setBrokenThumbKeys(new Set());
          setHandoffTitleHint(null);
          setFilterQuery("");
          setMediaFilter("all");
          setSortMode("default");

          // Persist to Recent Collections History
          setRecentAnalyses((prev) => {
            const entry: RecentExploreEntry = {
              sourceUrl: res.sourceUrl,
              title: res.title || res.sourceUrl,
              platform: res.platform,
              sourceKind: res.sourceKind,
              itemCount: res.items.length,
              engineId: res.engineId,
              analyzedAtIso: new Date().toISOString(),
            };
            const next = [
              entry,
              ...prev.filter((item) => item.sourceUrl !== entry.sourceUrl),
            ].slice(0, 6);
            saveRecentExploreEntries(next);
            return next;
          });

          // Align format/quality with source engine
          if (res.engineId === "gallery-dl") {
            setFormatChoice("original");
            setQualityKey("original");
          } else {
            setFormatChoice((prev) => {
              const nextFmt = prev === "original" ? "mp4" : prev;
              setQualityKey((prevQ) =>
                coerceQualityKeyForFormat(nextFmt, prevQ, null)
              );
              return nextFmt;
            });
          }

          setStatusMessage(
            `Loaded ${res.items.length} item${res.items.length === 1 ? "" : "s"} from ${res.platform}.`
          );
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setError(parseInvokeError(err));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [channelTab, result, tauriAvailable]
  );

  // Consume pendingExploreHandoff from Home immediately
  useEffect(() => {
    if (!pendingExploreHandoff) return;
    const { url, titleHint, platformId, autoRun } = pendingExploreHandoff;
    const inferredPlatform =
      platformId ?? (url ? inferExplorePlatformFromUrl(url) : "all");
    const inferredTab = url ? inferYouTubeChannelTabFromUrl(url) : null;
    if (inferredTab) {
      setChannelTab(inferredTab);
    }
    setSelectedPlatform(inferredPlatform);
    setHandoffTitleHint(titleHint ?? null);
    setError(null);
    clearExploreHandoff();

    if (url.trim() && autoRun !== false) {
      setUrlInput(url);
      void runExploreSource(url, 1, false, inferredTab ?? undefined);
    } else {
      setUrlInput(url);
      setResult(null);
      setLoadedItems([]);
      setSelectedEntries(new Map());
      setSelectionWarning(null);
      requestAnimationFrame(() => urlInputRef.current?.focus());
    }
  }, [clearExploreHandoff, pendingExploreHandoff, runExploreSource]);

  function handleSelectYouTubeTab(nextTab: ExploreChannelTab) {
    setChannelTab(nextTab);
    const activeUrl = result?.sourceUrl || urlInput.trim();
    if (activeUrl && isValidHttpUrl(activeUrl) && looksLikeYouTubeChannelOrTabUrl(activeUrl)) {
      void runExploreSource(activeUrl, 1, false, nextTab);
    }
  }

  const activePlatformMeta = useMemo(
    () =>
      selectedPlatform === "all"
        ? null
        : EXPLORE_PLATFORMS.find((p) => p.id === selectedPlatform) ?? null,
    [selectedPlatform]
  );

  const handlePaste = useCallback(async () => {
    try {
      let raw = "";
      if (tauriAvailable) {
        try {
          raw = await invoke<string>("read_clipboard_text");
        } catch {
          raw = "";
        }
      }
      if (!raw.trim() && navigator.clipboard?.readText) {
        try {
          raw = await navigator.clipboard.readText();
        } catch {
          raw = "";
        }
      }
      const normalized = normalizePastedUrlText(raw);
      if (normalized) {
        setUrlInput(normalized);
        setError(null);
        const detected = inferExplorePlatformFromUrl(normalized);
        if (detected !== "all") {
          setSelectedPlatform(detected);
        }
        setStatusMessage("Pasted URL from clipboard.");
      } else {
        setStatusMessage("Clipboard is empty or has no text.");
      }
    } catch {
      setStatusMessage("Could not read clipboard text.");
    } finally {
      urlInputRef.current?.focus();
    }
  }, [tauriAvailable]);

  function handleSubmitExplore(e: React.FormEvent) {
    e.preventDefault();
    const explicitTab = inferYouTubeChannelTabFromUrl(urlInput);
    if (explicitTab) {
      setChannelTab(explicitTab);
    }
    void runExploreSource(urlInput, 1, false, explicitTab ?? undefined);
  }

  function handleLoadMore() {
    if (!result || loading || loadingMore) return;
    const nextStart = result.pageStart + result.pageSize;
    const queryUrl = result.resolvedSourceUrl || result.sourceUrl;
    void runExploreSource(queryUrl, nextStart, true);
  }

  function handleFormatChange(nextVal: string) {
    const nextFormat = nextVal as FormatChoice;
    setFormatChoice(nextFormat);
    setQualityKey((prevQ) =>
      coerceQualityKeyForFormat(nextFormat, prevQ, formatMediaContext)
    );
  }

  function toggleItemSelection(item: ExploreItem) {
    if (!result) return;
    const key = getItemKey(item);
    setSelectedEntries((prev) => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
        setSelectionWarning(null);
        return next;
      }
      if (next.size >= MAX_EXPLORE_SELECTION) {
        setSelectionWarning(
          `Batch selection is capped at ${MAX_EXPLORE_SELECTION} items. Deselect some items before adding more.`
        );
        return prev;
      }
      setSelectionWarning(null);
      next.set(key, {
        item,
        sourceUrl: result.sourceUrl,
        platform: result.platform,
      });
      return next;
    });
  }

  const filteredItems = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const list = loadedItems.filter((item) => {
      if (mediaFilter !== "all" && item.mediaKind !== mediaFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.uploader ?? ""} ${item.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortMode === "default") return list;
    const copy = [...list];
    switch (sortMode) {
      case "title":
        copy.sort((a, b) => a.title.localeCompare(b.title));
        break;
      case "duration_desc":
        copy.sort((a, b) => (b.durationSeconds ?? -1) - (a.durationSeconds ?? -1));
        break;
      case "duration_asc":
        copy.sort(
          (a, b) =>
            (a.durationSeconds ?? Number.MAX_SAFE_INTEGER) -
            (b.durationSeconds ?? Number.MAX_SAFE_INTEGER)
        );
        break;
      case "views_desc":
        copy.sort((a, b) => (b.viewCount ?? -1) - (a.viewCount ?? -1));
        break;
    }
    return copy;
  }, [filterQuery, loadedItems, mediaFilter, sortMode]);

  const allVisibleSelected = useMemo(
    () =>
      filteredItems.length > 0 &&
      filteredItems.every((item) => selectedEntries.has(getItemKey(item))),
    [filteredItems, selectedEntries]
  );

  function handleToggleSelectAll() {
    if (!result) return;
    if (allVisibleSelected) {
      setSelectedEntries((prev) => {
        const next = new Map(prev);
        for (const item of filteredItems) {
          next.delete(getItemKey(item));
        }
        return next;
      });
      setSelectionWarning(null);
      return;
    }

    setSelectedEntries((prev) => {
      const next = new Map(prev);
      let capped = false;
      for (const item of filteredItems) {
        const key = getItemKey(item);
        if (next.has(key)) continue;
        if (next.size >= MAX_EXPLORE_SELECTION) {
          capped = true;
          break;
        }
        next.set(key, {
          item,
          sourceUrl: result.sourceUrl,
          platform: result.platform,
        });
      }
      setSelectionWarning(
        capped
          ? `Selection reached the ${MAX_EXPLORE_SELECTION}-item batch limit. Please select up to ${MAX_EXPLORE_SELECTION} items per batch.`
          : null
      );
      return next;
    });
  }

  function handlePickFirstN(count: number) {
    if (!result) return;
    const clamped = Math.min(count, MAX_EXPLORE_SELECTION);
    setSelectedEntries((prev) => {
      const next = new Map(prev);
      let capped = false;
      for (const item of filteredItems.slice(0, clamped)) {
        const key = getItemKey(item);
        if (next.has(key)) continue;
        if (next.size >= MAX_EXPLORE_SELECTION) {
          capped = true;
          break;
        }
        next.set(key, {
          item,
          sourceUrl: result.sourceUrl,
          platform: result.platform,
        });
      }
      setSelectionWarning(
        capped
          ? `Selection reached the ${MAX_EXPLORE_SELECTION}-item batch limit. Please select up to ${MAX_EXPLORE_SELECTION} items per batch.`
          : null
      );
      return next;
    });
  }

  const selectedEntryList = useMemo(
    () => Array.from(selectedEntries.values()),
    [selectedEntries]
  );

  async function handleOpenConfirmDownload() {
    if (selectedEntryList.length === 0) return;
    if (selectedEntryList.length > MAX_EXPLORE_SELECTION) {
      setSelectionWarning(
        `Please select up to ${MAX_EXPLORE_SELECTION} items before downloading.`
      );
      return;
    }

    let targetDir = downloadsDir;
    if (!targetDir.trim() && tauriAvailable) {
      const picked = await browseDownloadsDir();
      if (!picked) return;
      targetDir = picked;
    }

    setConfirmModal({
      open: true,
      targetDir: targetDir || "Default Downloads",
      freeBytes: null,
      loadingDisk: tauriAvailable,
    });

    if (tauriAvailable) {
      try {
        const free = await invoke<number>("get_available_disk_bytes", {
          path: targetDir.trim() ? targetDir : null,
        });
        setConfirmModal((prev) => ({
          ...prev,
          freeBytes: free,
          loadingDisk: false,
        }));
      } catch {
        setConfirmModal((prev) => ({
          ...prev,
          freeBytes: null,
          loadingDisk: false,
        }));
      }
    }
  }

  function handleConfirmStartDownloads() {
    if (selectedEntryList.length === 0) return;

    const grouped = new Map<
      string,
      { sourceUrl: string; platform: string; items: ExploreItem[] }
    >();
    for (const entry of selectedEntryList) {
      const bucket = grouped.get(entry.sourceUrl) ?? {
        sourceUrl: entry.sourceUrl,
        platform: entry.platform,
        items: [],
      };
      bucket.items.push(entry.item);
      grouped.set(entry.sourceUrl, bucket);
    }

    let totalAdded = 0;
    const outputDir =
      downloadsDir.trim() ||
      (confirmModal.targetDir !== "Default Downloads"
        ? confirmModal.targetDir
        : undefined);

    for (const group of grouped.values()) {
      totalAdded += enqueueExploreItems({
        sourceUrl: group.sourceUrl,
        platform: group.platform,
        items: group.items,
        formatChoice,
        qualityKey,
        outputDir,
      });
    }

    setConfirmModal({
      open: false,
      targetDir: "",
      freeBytes: null,
      loadingDisk: false,
    });

    if (totalAdded > 0) {
      setStatusMessage(
        `Queued ${totalAdded} item${totalAdded === 1 ? "" : "s"} for download.`
      );
      setSelectedEntries(new Map());
      setSelectionWarning(null);
      onNavigate?.("downloads");
    } else {
      setStatusMessage("Selected items are already queued or downloading.");
    }
  }

  // Match active/recent Explore queue items to rendered Explore cards
  const queueItemByExploreId = useMemo(() => {
    const map = new Map<string, BatchQueueItem>();
    if (!result) return map;

    for (const q of queueItems) {
      if (q.sourceType !== "explore" || !q.exploreItemId) continue;
      if (
        q.exploreSourceUrl === result.sourceUrl ||
        q.exploreSourceUrl === result.resolvedSourceUrl
      ) {
        map.set(q.exploreItemId, q);
      }
    }
    return map;
  }, [queueItems, result]);

  const exploreQueueStats = useMemo(() => {
    const exploreQueued = queueItems.filter((q) => q.sourceType === "explore");
    let active = 0;
    let completed = 0;
    let failed = 0;
    for (const q of exploreQueued) {
      if (
        q.downloadState === "queued" ||
        q.downloadState === "downloading"
      ) {
        active++;
      } else if (q.downloadState === "completed") {
        completed++;
      } else if (q.downloadState === "failed") {
        failed++;
      }
    }
    return {
      total: exploreQueued.length,
      active,
      completed,
      failed,
    };
  }, [queueItems]);

  const rangeSummary = useMemo(() => {
    if (!result) return "";
    const count = loadedItems.length;
    if (count === 0) return "Showing 0 items";
    if (result.totalCount != null && result.totalCount > 0) {
      return `Showing 1–${count} of ${result.totalCount}`;
    }
    return `Showing ${count} item${count === 1 ? "" : "s"}`;
  }, [loadedItems.length, result]);

  return (
    <div className="explore-page">
      <header className="explore-header">
        <div className="explore-header-copy">
          <h1 className="explore-hero-title">
            {activePlatformMeta
              ? activePlatformMeta.sectionTitle
              : "Explore Channels, Playlists & Galleries"}
          </h1>
          <p className="explore-hero-subtitle">
            {activePlatformMeta
              ? activePlatformMeta.sectionHint
              : "Browse platforms, analyze channels, playlists, boards & galleries, and queue selected media."}
          </p>
        </div>

        <div className="explore-header-actions">
          {(selectedPlatform !== "all" || result) && (
            <button
              type="button"
              className="btn explore-back-btn"
              onClick={() => {
                setSelectedPlatform("all");
                setResult(null);
                setLoadedItems([]);
                setError(null);
              }}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to Platforms</span>
            </button>
          )}
          {result && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                void runExploreSource(result.sourceUrl, 1, false, undefined, true)
              }
              disabled={loading || loadingMore}
            >
              <RefreshCw
                size={14}
                className={loading ? "explore-spin" : undefined}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </header>

      {!tauriAvailable && (
        <div className="explore-preview-notice" role="status">
          <span>
            <strong>Browser Visual Preview Mode:</strong> Source extraction
            requires the Tauri desktop runtime (run <code>START_DEV.bat</code> or
            the desktop app).
          </span>
        </div>
      )}

      {/* Source URL Intake Card */}
      <section className="panel explore-intake-panel" aria-label="Source URL">
        <form className="explore-url-form" onSubmit={handleSubmitExplore}>
          <div className="explore-url-shell">
            <Link2 size={16} className="explore-url-icon" aria-hidden="true" />
            <input
              ref={urlInputRef}
              id={urlInputId}
              type="text"
              inputMode="url"
              className="explore-url-input"
              value={urlInput}
              onChange={(e) => {
                const next = e.target.value;
                setUrlInput(next);
                if (next.trim()) {
                  const detected = inferExplorePlatformFromUrl(next);
                  if (detected !== "all") {
                    setSelectedPlatform(detected);
                  }
                }
              }}
              onPaste={(e) => {
                const raw = e.clipboardData.getData("text");
                if (raw && /[\r\n]/.test(raw)) {
                  e.preventDefault();
                  setUrlInput(normalizePastedUrlText(raw));
                  setError(null);
                }
              }}
              placeholder={
                activePlatformMeta?.placeholder ??
                "Paste a URL (channel, playlist, profile, board, or gallery)..."
              }
              disabled={loading}
            />

            {urlInput && (
              <button
                type="button"
                className="explore-icon-clear-btn"
                onClick={() => {
                  setUrlInput("");
                  setError(null);
                  urlInputRef.current?.focus();
                }}
                aria-label="Clear source URL"
                title="Clear"
                disabled={loading}
              >
                <X size={15} aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              className="paste-cta-btn"
              onClick={() => void handlePaste()}
              disabled={loading}
              aria-label="Paste URL from clipboard"
            >
              <Clipboard size={14} aria-hidden="true" />
              <span>Paste</span>
            </button>
          </div>

          <button
            type="submit"
            className="btn btn-primary hero-primary-cta explore-submit-btn"
            disabled={loading || !urlInput.trim()}
          >
            {loading ? (
              <Loader2 size={15} className="explore-spin" aria-hidden="true" />
            ) : (
              <ScanSearch size={15} aria-hidden="true" />
            )}
            <span>{loading ? "Exploring..." : "Analyze"}</span>
          </button>
        </form>

        {(selectedPlatform === "youtube" ||
          looksLikeYouTubeChannelOrTabUrl(urlInput) ||
          (result &&
            result.platform.toLowerCase().includes("youtube") &&
            result.sourceKind === "channel")) && (
          <div className="explore-channel-tabs-row">
            <span className="explore-channel-tabs-label">Channel Feed:</span>
            <div
              className="explore-channel-tabs"
              role="group"
              aria-label="YouTube channel section"
            >
              {YOUTUBE_CHANNEL_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`explore-channel-tab-btn ${
                    channelTab === tab.id ? "is-active" : ""
                  }`}
                  onClick={() => handleSelectYouTubeTab(tab.id)}
                  disabled={loading}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            {channelTab === "posts" && (
              <span className="explore-channel-tabs-note">
                Extracts video &amp; livestream posts via yt-dlp (text/image-only posts require a dedicated community scraper).
              </span>
            )}
          </div>
        )}
      </section>

      {/* Platforms Directory (Shared Muted Folder Cards) */}
      {!loading && !result && (
        <section className="explore-platforms-section" aria-label="Platforms">
          <div className="explore-platforms-head">
            <h2>Platforms</h2>
            {activePlatformMeta && (
              <span className="badge badge-kind">
                {activePlatformMeta.name} Section Active
              </span>
            )}
          </div>

          <div className="explore-platforms-grid">
            {EXPLORE_PLATFORMS.map((plat) => (
              <FolderPlatformCard
                key={plat.visualId}
                visualId={plat.visualId}
                clipPrefix="explore"
                name={plat.name}
                subtitle={plat.subtitle}
                iconPngSrc={plat.pngSrc}
                fallbackIcon={plat.fallbackIcon}
                selected={selectedPlatform !== "all" && selectedPlatform === plat.id}
                onClick={() => {
                  setSelectedPlatform(plat.id);
                  setError(null);
                  urlInputRef.current?.focus();
                }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Persistent Recent Collections History */}
      {!loading && !result && recentAnalyses.length > 0 && (
        <section className="panel explore-recent-panel" aria-label="Recent Collections">
          <div className="explore-platforms-head">
            <h2>
              <History size={16} aria-hidden="true" />
              <span>Recent Collections</span>
            </h2>
            <button
              type="button"
              className="btn explore-mini-btn"
              onClick={() => {
                setRecentAnalyses([]);
                saveRecentExploreEntries([]);
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>

          <div className="explore-recent-list">
            {recentAnalyses.map((entry) => (
              <div key={entry.sourceUrl} className="explore-recent-row">
                <div className="explore-recent-copy">
                  <strong title={entry.title}>{entry.title}</strong>
                  <div className="explore-recent-meta">
                    <span className="badge badge-kind">{entry.platform}</span>
                    <span>{entry.itemCount} items</span>
                    <span className="explore-recent-time">
                      <Clock size={11} aria-hidden="true" />
                      {new Date(entry.analyzedAtIso).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="explore-recent-actions">
                  <button
                    type="button"
                    className="btn btn-primary explore-mini-btn"
                    onClick={() => {
                      setUrlInput(entry.sourceUrl);
                      void runExploreSource(entry.sourceUrl, 1, false);
                    }}
                  >
                    <span>Open</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="explore-icon-clear-btn"
                    aria-label={`Remove ${entry.title} from history`}
                    onClick={() => {
                      setRecentAnalyses((prev) => {
                        const next = prev.filter((r) => r.sourceUrl !== entry.sourceUrl);
                        saveRecentExploreEntries(next);
                        return next;
                      });
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Explore Queue Summary */}
      {exploreQueueStats.total > 0 && (
        <div className="explore-activity-bar" role="status" aria-live="polite">
          <div className="explore-activity-copy">
            <strong>Explore Downloads:</strong>
            <div className="explore-activity-stats">
              {exploreQueueStats.active > 0 && (
                <span className="badge badge-kind">
                  {exploreQueueStats.active} active
                </span>
              )}
              {exploreQueueStats.completed > 0 && (
                <span className="badge badge-ok">
                  {exploreQueueStats.completed} completed
                </span>
              )}
              {exploreQueueStats.failed > 0 && (
                <span className="badge badge-err">
                  {exploreQueueStats.failed} failed
                </span>
              )}
              {statusMessage && <span>{statusMessage}</span>}
            </div>
          </div>

          {onNavigate && (
            <button
              type="button"
              className="btn btn-primary explore-mini-btn"
              onClick={() => onNavigate("downloads")}
            >
              <span>View in Downloads</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {!exploreQueueStats.total && statusMessage && (
        <div className="visually-hidden" role="status" aria-live="polite">
          {statusMessage}
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div className="error-box" role="alert">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={16} aria-hidden="true" />
            <strong>
              [{error.category}] {error.summary}
            </strong>
            {error.exitCode != null && <span>(exit {error.exitCode})</span>}
          </div>
          {error.rawDetail && (
            <div className="mono" style={{ marginTop: 4 }}>
              {error.rawDetail}
            </div>
          )}
        </div>
      )}

      {/* Initial Loading State */}
      {loading && (
        <section className="panel" aria-label="Loading source items">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 14,
            }}
          >
            <Loader2 size={16} className="explore-spin" aria-hidden="true" />
            <span>
              Fetching items
              {handoffTitleHint ? ` from "${handoffTitleHint}"` : ""}...
            </span>
          </div>
          <div className="explore-loading-grid" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="explore-skeleton-card" />
            ))}
          </div>
        </section>
      )}

      {/* Persistent Recent Collections History */}
      {!loading && !result && recentAnalyses.length > 0 && (
        <section className="panel explore-recent-panel" aria-label="Recent Collections">
          <div className="explore-platforms-head">
            <h2>
              <History size={16} aria-hidden="true" />
              <span>Recent Collections</span>
            </h2>
            <button
              type="button"
              className="btn explore-mini-btn"
              onClick={() => {
                setRecentAnalyses([]);
                saveRecentExploreEntries([]);
              }}
            >
              <Trash2 size={13} aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>

          <div className="explore-recent-list">
            {recentAnalyses.map((entry) => (
              <div key={entry.sourceUrl} className="explore-recent-row">
                <div className="explore-recent-copy">
                  <strong title={entry.title}>{entry.title}</strong>
                  <div className="explore-recent-meta">
                    <span className="badge badge-kind">{entry.platform}</span>
                    <span>{entry.itemCount} items</span>
                    <span className="explore-recent-time">
                      <Clock size={11} aria-hidden="true" />
                      {new Date(entry.analyzedAtIso).toLocaleDateString()}
                    </span>
                  </div>
                </div>
                <div className="explore-recent-actions">
                  <button
                    type="button"
                    className="btn btn-primary explore-mini-btn"
                    onClick={() => {
                      setUrlInput(entry.sourceUrl);
                      void runExploreSource(entry.sourceUrl, 1, false);
                    }}
                  >
                    <span>Open</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="explore-icon-clear-btn"
                    aria-label={`Remove ${entry.title} from history`}
                    onClick={() => {
                      setRecentAnalyses((prev) => {
                        const next = prev.filter((r) => r.sourceUrl !== entry.sourceUrl);
                        saveRecentExploreEntries(next);
                        return next;
                      });
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Loaded Source Banner, Selection Toolbar & Items */}
      {!loading && result && (
        <>
          <section
            className="panel explore-source-banner"
            aria-label="Source Details"
          >
            <div className="explore-source-top">
              <div className="explore-source-thumb">
                {result.thumbnailUrl ? (
                  <img src={result.thumbnailUrl} alt={result.title} />
                ) : result.engineId === "gallery-dl" ? (
                  <ImageIcon size={28} aria-hidden="true" />
                ) : (
                  <Film size={28} aria-hidden="true" />
                )}
              </div>

              <div className="explore-source-meta">
                <div className="explore-source-badges">
                  <span className="badge badge-ok">{result.platform}</span>
                  <span className="badge badge-kind">
                    {formatSourceKindLabel(result.sourceKind)}
                  </span>
                  <span className="badge">{result.engineId}</span>
                  <span className="badge">{rangeSummary}</span>
                </div>

                <h2 className="explore-source-title">{result.title}</h2>

                <div className="explore-source-subline">
                  {result.uploader && (
                    <span>
                      By <strong>{result.uploader}</strong>
                    </span>
                  )}
                  {result.resolvedSourceUrl &&
                    result.resolvedSourceUrl !== result.sourceUrl && (
                      <span className="mono" title={result.resolvedSourceUrl}>
                        Tab: {result.resolvedSourceUrl}
                      </span>
                    )}
                </div>

                {result.description && (
                  <p className="explore-source-desc" title={result.description}>
                    {result.description}
                  </p>
                )}
              </div>
            </div>

            {import.meta.env.DEV && result.warnings.length > 0 && (
              <div className="warn-box explore-source-warnings">
                <strong>Source Warnings (Dev Only):</strong>
                {result.warnings.map((w, idx) => (
                  <div key={idx} className="mono">
                    {w}
                  </div>
                ))}
              </div>
            )}
          </section>

          {selectionWarning && (
            <div className="warn-box explore-selection-warning" role="alert">
              <ShieldAlert size={15} aria-hidden="true" />
              <span>{selectionWarning}</span>
            </div>
          )}

          {/* Toolbar */}
          <section
            className="explore-toolbar"
            aria-label="Selection and Download Options"
          >
            <div className="explore-toolbar-group">
              <button
                type="button"
                className="btn"
                onClick={handleToggleSelectAll}
                disabled={filteredItems.length === 0}
              >
                {allVisibleSelected
                  ? `Deselect All (${filteredItems.length})`
                  : `Select All (${Math.min(filteredItems.length, MAX_EXPLORE_SELECTION)})`}
              </button>

              <div className="explore-preset-select-wrap">
                <ThemedSelect
                  value="pick"
                  onChange={(val) => {
                    const n = Number(val);
                    if (Number.isFinite(n) && n > 0) {
                      handlePickFirstN(n);
                    }
                  }}
                  ariaLabel="Quick select count"
                  disabled={filteredItems.length === 0}
                  options={[
                    { value: "pick", label: "Quick Select..." },
                    { value: "10", label: "First 10 items" },
                    { value: "20", label: "First 20 items" },
                    { value: "30", label: "First 30 items" },
                    { value: "40", label: "First 40 items" },
                    { value: "50", label: "First 50 (Max)" },
                  ]}
                />
              </div>

              <span
                className={`explore-selected-bubble ${
                  selectedEntryList.length >= MAX_EXPLORE_SELECTION ? "is-cap" : ""
                }`}
              >
                {selectedEntryList.length} / {MAX_EXPLORE_SELECTION} selected
              </span>

              <div
                className="explore-view-toggle"
                role="group"
                aria-label="Items layout mode"
              >
                <button
                  type="button"
                  className={`explore-view-btn ${
                    viewMode === "grid" ? "is-active" : ""
                  }`}
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid view"
                  aria-pressed={viewMode === "grid"}
                  title="Grid view"
                >
                  <LayoutGrid size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`explore-view-btn ${
                    viewMode === "list" ? "is-active" : ""
                  }`}
                  onClick={() => setViewMode("list")}
                  aria-label="List view"
                  aria-pressed={viewMode === "list"}
                  title="List view"
                >
                  <List size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="explore-download-dock">
              <div className="explore-select-wrap">
                <ThemedSelect
                  value={formatChoice}
                  options={formatSelectOptions}
                  onChange={handleFormatChange}
                  ariaLabel="Download format"
                  disabled={result.engineId === "gallery-dl"}
                />
              </div>

              <div className="explore-select-wrap is-quality">
                <ThemedSelect
                  value={qualityKey}
                  options={qualitySelectOptions}
                  onChange={setQualityKey}
                  ariaLabel="Download quality"
                  disabled={result.engineId === "gallery-dl"}
                />
              </div>

              <div
                className="explore-folder-pill"
                title={downloadsDir || "Default Downloads"}
              >
                <FolderOpen size={14} aria-hidden="true" />
                <span className="explore-folder-path">
                  {downloadsDir || "Default Downloads"}
                </span>
              </div>

              <button
                type="button"
                className="btn"
                onClick={() => void browseDownloadsDir()}
                disabled={!tauriAvailable}
              >
                Browse
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleOpenConfirmDownload()}
                disabled={selectedEntryList.length === 0}
              >
                <Download size={15} aria-hidden="true" />
                <span>Download ({selectedEntryList.length})</span>
              </button>
            </div>
          </section>

          {/* In-Collection Keyword & Media-Type Filter Bar */}
          {loadedItems.length > 0 && (
            <div className="explore-filter-bar" role="region" aria-label="Filter loaded items">
              <div className="explore-filter-search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter loaded items by title or creator..."
                  aria-label="Filter loaded items"
                />
                {filterQuery && (
                  <button
                    type="button"
                    className="explore-filter-clear"
                    onClick={() => setFilterQuery("")}
                    aria-label="Clear filter"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="explore-filter-chips" role="group" aria-label="Media type filter">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "video", label: "Videos" },
                    { id: "image", label: "Images" },
                    { id: "audio", label: "Audio" },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    className={`explore-channel-tab-btn ${
                      mediaFilter === chip.id ? "is-active" : ""
                    }`}
                    onClick={() => setMediaFilter(chip.id)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <div className="explore-filter-sort">
                <ThemedSelect
                  value={sortMode}
                  onChange={(val) => setSortMode(val as ExploreSortMode)}
                  ariaLabel="Sort loaded items"
                  options={[
                    { value: "default", label: "Sort: Original Order" },
                    { value: "title", label: "Sort: Title (A–Z)" },
                    { value: "duration_desc", label: "Sort: Longest First" },
                    { value: "duration_asc", label: "Sort: Shortest First" },
                    { value: "views_desc", label: "Sort: Most Viewed" },
                  ]}
                />
              </div>
            </div>
          )}

          {/* Items Grid / List */}
          {loadedItems.length === 0 ? (
            <div className="explore-empty-state">
              <h2>No downloadable items found on this page</h2>
              <p>
                The source returned 0 entries. Try a direct channel{" "}
                <code>/videos</code> tab, playlist URL, or another board.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="explore-empty-state">
              <h2>No items match your filter</h2>
              <p>
                Try clearing the search text or switching back to{" "}
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setFilterQuery("");
                    setMediaFilter("all");
                  }}
                >
                  All Media
                </button>
              </p>
            </div>
          ) : (
            <div
              className={
                viewMode === "grid"
                  ? "explore-items-grid"
                  : "explore-items-list"
              }
            >
              {filteredItems.map((item) => {
                const key = getItemKey(item);
                const checkboxId = `explore-item-${key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
                const isSelected = selectedEntries.has(key);
                const durationLabel = formatDuration(item.durationSeconds);
                const viewsLabel = formatViewCount(item.viewCount);
                const showThumb =
                  Boolean(item.thumbnailUrl) && !brokenThumbKeys.has(key);
                const queueItem = queueItemByExploreId.get(item.id);
                const isGalleryFallback =
                  item.mediaKind === "image" || item.engineId === "gallery-dl";

                const progressPercent =
                  queueItem?.downloadState === "completed"
                    ? 100
                    : queueItem?.progress?.percent ?? null;

                return (
                  <article
                    key={key}
                    className={`explore-item-card ${
                      isSelected ? "is-selected" : ""
                    } ${viewMode === "list" ? "is-list" : ""}`}
                  >
                    <div className="explore-item-media">
                      <label
                        htmlFor={checkboxId}
                        className="explore-item-check-label"
                        title={`Select ${item.title}`}
                      >
                        <input
                          id={checkboxId}
                          type="checkbox"
                          className="explore-item-checkbox"
                          aria-label={`Select ${item.title}`}
                          checked={isSelected}
                          onChange={() => toggleItemSelection(item)}
                        />
                      </label>

                      <button
                        type="button"
                        className="explore-item-thumb-btn"
                        onClick={() => toggleItemSelection(item)}
                        tabIndex={-1}
                        aria-hidden="true"
                      >
                        {showThumb ? (
                          <img
                            src={item.thumbnailUrl!}
                            alt=""
                            loading="lazy"
                            className="explore-item-thumb"
                            onError={() => {
                              setBrokenThumbKeys((prev) => {
                                const next = new Set(prev);
                                next.add(key);
                                return next;
                              });
                            }}
                          />
                        ) : (
                          <div className="explore-item-fallback">
                            {isGalleryFallback ? (
                              <ImageIcon size={26} aria-hidden="true" />
                            ) : (
                              <Film size={26} aria-hidden="true" />
                            )}
                          </div>
                        )}
                      </button>

                      <span className="explore-item-index-badge">
                        #{item.index}
                      </span>

                      {item.ext && (
                        <span className="explore-item-ext-badge">
                          {item.ext}
                        </span>
                      )}

                      {durationLabel && (
                        <span className="explore-item-corner-badge">
                          {durationLabel}
                        </span>
                      )}
                    </div>

                    <div className="explore-item-body">
                      <label
                        htmlFor={checkboxId}
                        className="explore-item-title-label"
                      >
                        <h3 className="explore-item-title" title={item.title}>
                          {item.title}
                        </h3>
                      </label>

                      <div className="explore-item-meta">
                        {item.uploader && (
                          <span
                            className="explore-item-meta-piece"
                            title={item.uploader}
                          >
                            <User size={12} aria-hidden="true" />
                            <span>{item.uploader}</span>
                          </span>
                        )}
                        {item.publishedAt && (
                          <span className="explore-item-meta-piece">
                            <Calendar size={12} aria-hidden="true" />
                            <span>{item.publishedAt}</span>
                          </span>
                        )}
                        {viewsLabel && (
                          <span className="explore-item-meta-piece">
                            <Eye size={12} aria-hidden="true" />
                            <span>{viewsLabel}</span>
                          </span>
                        )}
                      </div>

                      {queueItem && (
                        <div className="explore-item-transfer">
                          <div className="explore-item-transfer-head">
                            <span
                              className={`badge ${getQueueBadgeClass(queueItem)}`}
                            >
                              {queueItem.downloadState === "completed" && (
                                <CheckCircle2 size={11} aria-hidden="true" />
                              )}
                              <span>{formatQueueStateLabel(queueItem)}</span>
                            </span>

                            <div className="explore-item-transfer-actions">
                              {(queueItem.downloadState === "queued" ||
                                queueItem.downloadState === "downloading") && (
                                <button
                                  type="button"
                                  className="btn btn-danger explore-mini-btn"
                                  onClick={() => cancelItem(queueItem.id)}
                                >
                                  <X size={12} aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              )}

                              {(queueItem.downloadState === "failed" ||
                                queueItem.downloadState === "cancelled") && (
                                <button
                                  type="button"
                                  className="btn explore-mini-btn"
                                  onClick={() => retryItem(queueItem.id)}
                                >
                                  <RotateCcw size={12} aria-hidden="true" />
                                  <span>Retry</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <progress
                            className={`explore-progress ${
                              queueItem.downloadState === "completed"
                                ? "is-completed"
                                : queueItem.downloadState === "failed"
                                ? "is-failed"
                                : ""
                            }`.trim()}
                            max={100}
                            value={
                              queueItem.downloadState === "completed"
                                ? 100
                                : queueItem.downloadState === "failed" ||
                                  queueItem.downloadState === "cancelled"
                                ? 0
                                : progressPercent ?? undefined
                            }
                            aria-label={`Download progress for ${item.title}`}
                          />

                          <div className="explore-transfer-caption">
                            <span>
                              {queueItem.downloadState === "failed"
                                ? queueItem.error?.summary ?? "Download failed"
                                : queueItem.downloadState === "completed"
                                ? queueItem.completedFile
                                  ? formatBytes(queueItem.completedFile.sizeBytes)
                                  : "Completed"
                                : queueItem.progress?.message ??
                                  "Waiting in queue"}
                            </span>
                            <span>
                              {progressPercent != null
                                ? `${progressPercent.toFixed(0)}%`
                                : ""}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {result.hasMore && (
            <div className="explore-pagination">
              <button
                type="button"
                className="btn"
                onClick={handleLoadMore}
                disabled={loadingMore || loading}
              >
                {loadingMore ? (
                  <Loader2
                    size={15}
                    className="explore-spin"
                    aria-hidden="true"
                  />
                ) : null}
                <span>
                  {loadingMore ? "Loading More..." : "Load More"}
                </span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Pre-Download Confirmation & Disk Storage Preflight Modal */}
      {confirmModal.open && (
        <div
          className="explore-confirm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="explore-confirm-title"
        >
          <div className="explore-confirm-modal">
            <div className="explore-confirm-head">
              <h2 id="explore-confirm-title">Confirm Batch Download</h2>
              <button
                type="button"
                className="explore-icon-clear-btn"
                aria-label="Close confirmation dialog"
                onClick={() =>
                  setConfirmModal((prev) => ({ ...prev, open: false }))
                }
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="explore-confirm-summary">
              <div className="explore-confirm-row">
                <span>Selected Media Items</span>
                <strong>
                  {selectedEntryList.length} item
                  {selectedEntryList.length === 1 ? "" : "s"}
                </strong>
              </div>
              <div className="explore-confirm-row">
                <span>Format &amp; Quality</span>
                <strong>
                  {formatChoice.toUpperCase()} ·{" "}
                  {qualitySelectOptions.find((q) => q.value === qualityKey)
                    ?.label ?? qualityKey}
                </strong>
              </div>
              <div className="explore-confirm-row">
                <span>Destination Folder</span>
                <strong className="mono">{confirmModal.targetDir}</strong>
              </div>
              <div className="explore-confirm-row">
                <span>
                  <HardDrive size={13} aria-hidden="true" /> Available Disk Space
                </span>
                <strong>
                  {confirmModal.loadingDisk
                    ? "Checking drive..."
                    : confirmModal.freeBytes != null
                    ? formatBytes(confirmModal.freeBytes)
                    : "Unavailable"}
                </strong>
              </div>
            </div>

            {confirmModal.freeBytes != null &&
              confirmModal.freeBytes < 2 * 1024 * 1024 * 1024 && (
                <div className="warn-box">
                  <ShieldAlert size={15} aria-hidden="true" />
                  <span>
                    Low free storage detected ({formatBytes(confirmModal.freeBytes)} remaining). Consider reducing item count or picking a lower resolution.
                  </span>
                </div>
              )}

            <p className="explore-confirm-note">
              You can monitor live download progress, pause, cancel, or return back to Explore anytime from the Downloads view.
            </p>

            <div className="explore-confirm-actions">
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setConfirmModal((prev) => ({ ...prev, open: false }))
                }
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmStartDownloads}
              >
                <Download size={15} aria-hidden="true" />
                <span>Start Download ({selectedEntryList.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
