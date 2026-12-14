import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  File as FileIcon,
  Film,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  MediaViewerModal,
  type MediaViewerModalHandle,
} from "../../components/MediaViewerModal.tsx";
import {
  ThemedSelect,
  type ThemedSelectOption,
} from "../../components/ui/ThemedSelect.tsx";
import { useDownloadQueue } from "../../state/downloadQueue.tsx";
import type {
  CategoryCounts,
  DownloadCategory,
  DownloadedMediaItem,
  DownloadsScanResult,
  EngineError,
  VerifiedMediaReport,
} from "../../types/mediaCore.ts";
import "../../styles/downloads.css";

type CategoryFilter = "all" | DownloadCategory;
type SortOption =
  | "newest"
  | "oldest"
  | "name_asc"
  | "name_desc"
  | "largest"
  | "smallest";
type ViewMode = "grid" | "list";

interface StatusFeedback {
  tone: "ok" | "warn" | "err";
  message: string;
}

const SORT_OPTIONS: ThemedSelectOption[] = [
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "name_desc", label: "Name Z–A" },
  { value: "largest", label: "Largest" },
  { value: "smallest", label: "Smallest" },
];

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
    summary: typeof err === "string" ? err : "Unexpected operation failure.",
    rawDetail: JSON.stringify(err),
    recoverable: true,
  };
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIdx]}`;
}

function formatRelativeTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString();
}

function formatFullDateTime(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleString();
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function parentFolderPath(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/"));
  return idx > 0 ? filePath.slice(0, idx) : filePath;
}

function renderCategoryIcon(category: DownloadCategory, size = 24) {
  switch (category) {
    case "video":
      return <Film size={size} aria-hidden="true" />;
    case "image":
      return <ImageIcon size={size} aria-hidden="true" />;
    case "audio":
      return <Music size={size} aria-hidden="true" />;
    case "archive":
      return <Archive size={size} aria-hidden="true" />;
    default:
      return <FileIcon size={size} aria-hidden="true" />;
  }
}

function nextFrameAndDelay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      window.setTimeout(resolve, ms);
    });
  });
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export interface DownloadsPageProps {
  onBackToExplore?: () => void;
}

export function DownloadsPage({ onBackToExplore }: DownloadsPageProps = {}) {
  const {
    tauriAvailable,
    downloadsDir,
    items: queueItems,
    recentDownloads,
    removeRecentByPath,
    pruneDeletedRecentDownloads,
    pauseItem,
    resumeItem,
    cancelItem,
    retryItem,
    removeItem,
  } = useDownloadQueue();

  const [scanResult, setScanResult] = useState<DownloadsScanResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [viewerItem, setViewerItem] = useState<DownloadedMediaItem | null>(null);
  const [inlineMediaError, setInlineMediaError] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(() => new Set());
  const [deletingFilePath, setDeletingFilePath] = useState<string | null>(null);
  const [inlineReloadToken, setInlineReloadToken] = useState(0);
  const [feedback, setFeedback] = useState<StatusFeedback | null>(null);

  const [probeCache, setProbeCache] = useState<
    Record<string, VerifiedMediaReport | null>
  >({});
  const [probingPath, setProbingPath] = useState<string | null>(null);

  const inlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const inlineAudioRef = useRef<HTMLAudioElement | null>(null);
  const modalRef = useRef<MediaViewerModalHandle | null>(null);
  const scanRequestIdRef = useRef(0);

  const pauseInlineMedia = useCallback(() => {
    for (const el of [inlineVideoRef.current, inlineAudioRef.current]) {
      if (!el) continue;
      try {
        el.pause();
      } catch {
        // Ignore pause error
      }
    }
  }, []);

  const unloadInlineMedia = useCallback(() => {
    for (const el of [inlineVideoRef.current, inlineAudioRef.current]) {
      if (!el) continue;
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch {
        // Ignore media release error
      }
    }
  }, []);

  const performScan = useCallback(
    async (folderOverride?: string) => {
      if (!tauriAvailable) return;
      const targetFolder = folderOverride ?? downloadsDir;
      const reqId = ++scanRequestIdRef.current;
      setLoading(true);
      try {
        const res = await invoke<DownloadsScanResult>("scan_downloads_folder", {
          folderPath: targetFolder,
        });
        if (reqId !== scanRequestIdRef.current) return;
        setScanResult(res);
        setSelectedItemId((prev) => {
          if (prev && res.items.some((i) => i.id === prev)) {
            return prev;
          }
          return res.items[0]?.id ?? null;
        });
      } catch (err) {
        if (reqId !== scanRequestIdRef.current) return;
        const parsed = parseInvokeError(err);
        setFeedback({ tone: "err", message: parsed.summary });
      } finally {
        if (reqId === scanRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [downloadsDir, tauriAvailable]
  );

  // Scan on mount, when downloadsDir changes, and whenever recentDownloads updates
  const latestRecentPath = recentDownloads[0]?.filePath ?? "";
  useEffect(() => {
    void performScan();
  }, [performScan, recentDownloads.length, latestRecentPath]);

  // Reset category filter to "all" if "other" disappears after deletions
  useEffect(() => {
    if (
      categoryFilter === "other" &&
      (scanResult?.counts.other ?? 0) === 0
    ) {
      setCategoryFilter("all");
    }
  }, [categoryFilter, scanResult?.counts.other]);

  const counts: CategoryCounts = scanResult?.counts ?? {
    all: 0,
    video: 0,
    image: 0,
    audio: 0,
    archive: 0,
    other: 0,
  };

  const filteredItems = useMemo(() => {
    const rawItems = scanResult?.items ?? [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = rawItems.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.fileName.toLowerCase().includes(q) ||
        item.extension.toLowerCase().includes(q) ||
        item.filePath.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return (
            a.modifiedAtMs - b.modifiedAtMs ||
            a.fileName.localeCompare(b.fileName, undefined, { sensitivity: "base" })
          );
        case "name_asc":
          return a.fileName.localeCompare(b.fileName, undefined, {
            sensitivity: "base",
          });
        case "name_desc":
          return b.fileName.localeCompare(a.fileName, undefined, {
            sensitivity: "base",
          });
        case "largest":
          return (
            b.sizeBytes - a.sizeBytes ||
            b.modifiedAtMs - a.modifiedAtMs
          );
        case "smallest":
          return (
            a.sizeBytes - b.sizeBytes ||
            b.modifiedAtMs - a.modifiedAtMs
          );
        case "newest":
        default:
          return (
            b.modifiedAtMs - a.modifiedAtMs ||
            a.fileName.localeCompare(b.fileName, undefined, { sensitivity: "base" })
          );
      }
    });

    return sorted;
  }, [categoryFilter, scanResult?.items, searchQuery, sortBy]);

  const selectedItem = useMemo(() => {
    const allItems = (scanResult?.items ?? []).filter(
      (i) => i.filePath !== deletingFilePath
    );
    if (selectedItemId) {
      const exact = allItems.find((i) => i.id === selectedItemId);
      if (exact) return exact;
    }
    const firstAvailable = filteredItems.find(
      (i) => i.filePath !== deletingFilePath
    );
    return firstAvailable ?? null;
  }, [deletingFilePath, filteredItems, scanResult?.items, selectedItemId]);

  useEffect(() => {
    setInlineMediaError(false);
  }, [selectedItem?.id]);

  // On-demand FFprobe details for selected video/audio items
  useEffect(() => {
    if (!tauriAvailable || !selectedItem) return;
    if (selectedItem.category !== "video" && selectedItem.category !== "audio") {
      return;
    }
    if (Object.prototype.hasOwnProperty.call(probeCache, selectedItem.filePath)) {
      return;
    }

    let cancelled = false;
    const targetPath = selectedItem.filePath;
    setProbingPath(targetPath);

    invoke<VerifiedMediaReport>("probe_media_details", {
      filePath: targetPath,
    })
      .then((report) => {
        if (cancelled) return;
        setProbeCache((prev) => ({ ...prev, [targetPath]: report }));
      })
      .catch(() => {
        if (cancelled) return;
        setProbeCache((prev) => ({ ...prev, [targetPath]: null }));
      })
      .finally(() => {
        if (!cancelled) {
          setProbingPath((curr) => (curr === targetPath ? null : curr));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [probeCache, selectedItem, tauriAvailable]);

  const handleOpenExternal = useCallback(
    async (item: DownloadedMediaItem) => {
      if (!tauriAvailable) return;
      try {
        await invoke("open_with_default_app", { path: item.filePath });
      } catch (err) {
        setFeedback({ tone: "err", message: parseInvokeError(err).summary });
      }
    },
    [tauriAvailable]
  );

  const handleOpenItem = useCallback(
    async (item: DownloadedMediaItem) => {
      setSelectedItemId(item.id);
      if (item.previewSupported) {
        pauseInlineMedia();
        setViewerItem(item);
        return;
      }
      await handleOpenExternal(item);
    },
    [handleOpenExternal, pauseInlineMedia]
  );

  const handleShowInFolder = useCallback(
    async (item: DownloadedMediaItem) => {
      if (!tauriAvailable) return;
      try {
        await invoke("show_in_folder", { path: item.filePath });
      } catch (err) {
        setFeedback({ tone: "err", message: parseInvokeError(err).summary });
      }
    },
    [tauriAvailable]
  );

  const handleDeleteItem = useCallback(
    async (item: DownloadedMediaItem) => {
      if (!tauriAvailable) return;
      if (deletingIds.has(item.id)) return;

      const previousSelectedId = selectedItem?.id ?? selectedItemId;
      const nextAfterDelete =
        filteredItems.find((i) => i.id !== item.id)?.id ??
        scanResult?.items.find((i) => i.id !== item.id)?.id ??
        null;

      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
      setDeletingFilePath(item.filePath);

      try {
        // CRITICAL: Release WebView2 file handles before Windows SHFileOperationW
        const loadedInInline = selectedItem?.filePath === item.filePath;
        const loadedInModal = viewerItem?.filePath === item.filePath;

        if (loadedInInline) {
          unloadInlineMedia();
          setSelectedItemId(nextAfterDelete);
        }
        if (loadedInModal) {
          modalRef.current?.unloadMedia();
          setViewerItem(null);
        }
        if (loadedInInline || loadedInModal) {
          await nextFrameAndDelay(45);
        }

        try {
          await invoke("move_to_recycle_bin", { path: item.filePath });
        } catch (firstErr) {
          // One short retry in case WebView2 / Windows indexer held a brief lock
          await delayMs(120);
          try {
            await invoke("move_to_recycle_bin", { path: item.filePath });
          } catch {
            throw firstErr;
          }
        }

        // Immediately remove from UI state and recalculate counts & total size
        setScanResult((prev) => {
          if (!prev) return prev;
          const remaining = prev.items.filter((x) => x.id !== item.id);
          const nextCounts: CategoryCounts = {
            all: remaining.length,
            video: 0,
            image: 0,
            audio: 0,
            archive: 0,
            other: 0,
          };
          let nextTotalSize = 0;
          for (const rem of remaining) {
            nextTotalSize += rem.sizeBytes;
            nextCounts[rem.category] += 1;
          }
          return {
            ...prev,
            items: remaining,
            totalCount: remaining.length,
            totalSizeBytes: nextTotalSize,
            counts: nextCounts,
          };
        });

        setSelectedItemId((curr) =>
          curr === item.id || curr === null ? nextAfterDelete : curr
        );
        setDeletingFilePath((curr) =>
          curr === item.filePath ? null : curr
        );

        setProbeCache((prev) => {
          if (!(item.filePath in prev)) return prev;
          const next = { ...prev };
          delete next[item.filePath];
          return next;
        });

        removeRecentByPath(item.filePath);
        void pruneDeletedRecentDownloads();

        setFeedback({
          tone: "ok",
          message: `Moved "${item.fileName}" to Recycle Bin.`,
        });
      } catch (err) {
        setDeletingFilePath((curr) =>
          curr === item.filePath ? null : curr
        );
        if (previousSelectedId === item.id) {
          setSelectedItemId(previousSelectedId);
          setInlineMediaError(false);
          setInlineReloadToken((t) => t + 1);
          requestAnimationFrame(() => {
            for (const el of [inlineVideoRef.current, inlineAudioRef.current]) {
              if (!el) continue;
              try {
                if (!el.getAttribute("src")) {
                  el.setAttribute("src", convertFileSrc(item.filePath));
                }
                el.load();
              } catch {
                // Ignore reload error
              }
            }
          });
        }
        setFeedback({ tone: "err", message: parseInvokeError(err).summary });
      } finally {
        setDeletingIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    },
    [
      deletingIds,
      filteredItems,
      pruneDeletedRecentDownloads,
      removeRecentByPath,
      scanResult?.items,
      selectedItem?.filePath,
      selectedItem?.id,
      selectedItemId,
      tauriAvailable,
      unloadInlineMedia,
      viewerItem?.filePath,
    ]
  );

  const categoryTabs = useMemo(() => {
    const base: Array<{
      id: CategoryFilter;
      label: string;
      count: number;
    }> = [
      { id: "all", label: "All", count: counts.all },
      { id: "video", label: "Videos", count: counts.video },
      { id: "image", label: "Images", count: counts.image },
      { id: "audio", label: "Audio", count: counts.audio },
      { id: "archive", label: "Archives", count: counts.archive },
    ];
    if (counts.other > 0) {
      base.push({ id: "other", label: "Other", count: counts.other });
    }
    return base;
  }, [counts]);

  const selectedProbe = selectedItem
    ? probeCache[selectedItem.filePath] ?? null
    : null;
  const isProbingSelected =
    Boolean(selectedItem) && probingPath === selectedItem?.filePath;

  const selectedVideoStream = selectedProbe?.streams.find(
    (s) => s.codecType === "video"
  );
  const selectedCodecsSummary = selectedProbe?.streams.length
    ? selectedProbe.streams
        .map((s) => `${s.codecType}: ${s.codecName}`)
        .join(" · ")
    : null;

  return (
    <div className="downloads-page">
      {/* Header */}
      <header className="downloads-header">
        <div className="downloads-header-main">
          <div className="downloads-title-row">
            <h1>Downloads</h1>
            <span className="downloads-summary-pill">
              {scanResult
                ? `${scanResult.totalCount} ${
                    scanResult.totalCount === 1 ? "item" : "items"
                  } · ${formatBytes(scanResult.totalSizeBytes)}`
                : loading
                ? "Scanning..."
                : "0 items"}
            </span>
          </div>
        </div>

        <div className="downloads-header-actions">
          {onBackToExplore && (
            <button
              type="button"
              className="btn downloads-back-explore-btn"
              onClick={onBackToExplore}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to Explore</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void performScan()}
            disabled={!tauriAvailable || loading}
          >
            <RefreshCw
              size={15}
              className={loading ? "is-spinning" : ""}
              aria-hidden="true"
            />
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>
        </div>
      </header>

      {!tauriAvailable && (
        <div className="downloads-banner is-warn" role="status">
          <span className="downloads-banner-copy">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>
              <strong>Browser Visual Preview Mode:</strong> Folder scanning,
              Recycle Bin, and FFprobe details require the Tauri desktop runtime.
            </span>
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`downloads-banner is-${feedback.tone}`}
          role={feedback.tone === "err" ? "alert" : "status"}
        >
          <span className="downloads-banner-copy">
            {feedback.tone === "ok" ? (
              <CheckCircle2 size={16} aria-hidden="true" />
            ) : (
              <AlertTriangle size={16} aria-hidden="true" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            className="downloads-banner-close"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Search, Category Filter Tabs, Sort & Grid/List Toggle */}
      <section className="downloads-controls-bar" aria-label="Filter and sort downloads">
        <div className="downloads-controls-top">
          <div className="downloads-search-shell">
            <Search
              size={15}
              className="downloads-search-icon"
              aria-hidden="true"
            />
            <input
              type="search"
              className="downloads-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search downloads..."
              aria-label="Search downloads"
            />
            {searchQuery && (
              <button
                type="button"
                className="downloads-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="downloads-controls-right">
            <div className="downloads-sort-wrap">
              <ThemedSelect
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={(val) => setSortBy(val as SortOption)}
                ariaLabel="Sort downloads"
                minMenuWidth={180}
              />
            </div>

            <div
              className="downloads-view-toggle"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                className={`downloads-view-btn ${
                  viewMode === "grid" ? "is-active" : ""
                }`}
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
              >
                <LayoutGrid size={14} aria-hidden="true" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                className={`downloads-view-btn ${
                  viewMode === "list" ? "is-active" : ""
                }`}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
              >
                <List size={14} aria-hidden="true" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        <div
          className="downloads-category-tabs"
          role="tablist"
          aria-label="Filter by media category"
        >
          {categoryTabs.map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`downloads-cat-tab ${active ? "is-active" : ""}`}
                onClick={() => setCategoryFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="downloads-cat-count">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Downloads / Queue Tasks Section */}
      {(() => {
        const activeOrPending = queueItems.filter(
          (q) => q.downloadState !== "completed"
        );
        if (activeOrPending.length === 0) return null;
        return (
          <section
            className="panel downloads-active-tasks"
            aria-label="Active Download Tasks"
          >
            <div className="downloads-active-head">
              <div className="downloads-active-title">
                <Loader2
                  size={15}
                  className={
                    activeOrPending.some((q) => q.downloadState === "downloading")
                      ? "is-spinning"
                      : ""
                  }
                  aria-hidden="true"
                />
                <h2>Active Tasks</h2>
                <span className="badge badge-kind">
                  {activeOrPending.length} task
                  {activeOrPending.length === 1 ? "" : "s"}
                </span>
              </div>
              {onBackToExplore && (
                <button
                  type="button"
                  className="btn"
                  onClick={onBackToExplore}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Return to Explore</span>
                </button>
              )}
            </div>

            <div className="downloads-active-list">
              {activeOrPending.map((task) => {
                const pct = task.progress?.percent ?? null;
                return (
                  <div key={task.id} className="downloads-active-row">
                    <div className="downloads-active-meta">
                      <strong title={task.title}>{task.title}</strong>
                      <span className="downloads-active-sub">
                        {task.platform} ·{" "}
                        {task.downloadState === "failed"
                          ? task.error?.summary ?? "Failed"
                          : task.progress?.message ?? task.downloadState}
                        {pct != null ? ` (${pct.toFixed(0)}%)` : ""}
                      </span>
                    </div>

                    <div className="downloads-active-progress-wrap">
                      <progress
                        className="downloads-active-progress"
                        max={100}
                        value={pct ?? undefined}
                        aria-label={`Progress for ${task.title}`}
                      />
                    </div>

                    <div className="downloads-active-controls">
                      {task.downloadState === "downloading" && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => pauseItem(task.id)}
                          title="Pause"
                        >
                          <Pause size={13} aria-hidden="true" />
                        </button>
                      )}
                      {task.downloadState === "paused" && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => resumeItem(task.id)}
                          title="Resume"
                        >
                          <Play size={13} aria-hidden="true" />
                        </button>
                      )}
                      {(task.downloadState === "queued" ||
                        task.downloadState === "downloading") && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => cancelItem(task.id)}
                          title="Cancel"
                        >
                          <X size={13} aria-hidden="true" />
                        </button>
                      )}
                      {(task.downloadState === "failed" ||
                        task.downloadState === "cancelled") && (
                        <>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => retryItem(task.id)}
                            title="Retry"
                          >
                            <RotateCcw size={13} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => removeItem(task.id)}
                            title="Dismiss"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })()}

      {/* Main Split: Grid/List on Left + Sticky Preview & Details Panel on Right */}
      <div className="downloads-split">
        <section className="downloads-items-pane" aria-label="Downloaded files">
          {filteredItems.length === 0 ? (
            <div className="downloads-empty-card">
              <div className="downloads-empty-icon">
                <FolderOpen size={22} aria-hidden="true" />
              </div>
              <h2>
                {loading
                  ? "Scanning downloads folder..."
                  : (scanResult?.items.length ?? 0) === 0
                  ? "No downloaded files found"
                  : "No matching files"}
              </h2>
              <p>
                {loading
                  ? "Reading files and sidecar thumbnails from your downloads directory."
                  : (scanResult?.items.length ?? 0) === 0
                  ? "Completed downloads from Home or Explore will appear here automatically."
                  : "Try clearing your search query or switching to All categories."}
              </p>
              {searchQuery || categoryFilter !== "all" ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("all");
                  }}
                >
                  Reset Filters
                </button>
              ) : null}
            </div>
          ) : viewMode === "grid" ? (
            <div className="downloads-grid">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const isDeleting = deletingIds.has(item.id);
                const thumbSrc =
                  item.category === "image" && item.previewSupported
                    ? convertFileSrc(item.filePath)
                    : item.thumbnailPath
                    ? convertFileSrc(item.thumbnailPath)
                    : null;

                return (
                  <article
                    key={item.id}
                    className={`download-card ${isSelected ? "is-selected" : ""}`}
                  >
                    <button
                      type="button"
                      className="download-card-select-btn"
                      onClick={() => setSelectedItemId(item.id)}
                      onDoubleClick={() => void handleOpenItem(item)}
                      aria-label={`Select ${item.fileName}`}
                    >
                      <div className="download-card-thumb">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          <div
                            className={`download-thumb-fallback cat-${item.category}`}
                          >
                            {renderCategoryIcon(item.category, 28)}
                          </div>
                        )}
                        <span className="download-ext-badge">
                          {item.extension || item.category}
                        </span>
                        <span className="download-cat-badge">
                          {item.category}
                        </span>
                      </div>

                      <div className="download-card-body">
                        <h2 className="download-card-title" title={item.fileName}>
                          {item.fileName}
                        </h2>
                        <div className="download-card-meta">
                          <span>{formatBytes(item.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(item.modifiedAtMs)}</span>
                        </div>
                      </div>
                    </button>

                    <div className="download-card-actions">
                      <button
                        type="button"
                        className="dl-action-btn is-primary"
                        onClick={() => void handleOpenItem(item)}
                        disabled={isDeleting}
                      >
                        {item.previewSupported ? (
                          <Maximize2 size={13} aria-hidden="true" />
                        ) : (
                          <ExternalLink size={13} aria-hidden="true" />
                        )}
                        <span>Open</span>
                      </button>

                      <button
                        type="button"
                        className="dl-action-btn"
                        onClick={() => void handleShowInFolder(item)}
                        disabled={isDeleting}
                      >
                        <FolderOpen size={13} aria-hidden="true" />
                        <span>Show in Folder</span>
                      </button>

                      <button
                        type="button"
                        className="dl-action-btn is-danger"
                        onClick={() => void handleDeleteItem(item)}
                        disabled={isDeleting}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="downloads-list">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const isDeleting = deletingIds.has(item.id);
                const thumbSrc =
                  item.category === "image" && item.previewSupported
                    ? convertFileSrc(item.filePath)
                    : item.thumbnailPath
                    ? convertFileSrc(item.thumbnailPath)
                    : null;

                return (
                  <article
                    key={item.id}
                    className={`download-list-row ${isSelected ? "is-selected" : ""}`}
                  >
                    <button
                      type="button"
                      className="download-list-main"
                      onClick={() => setSelectedItemId(item.id)}
                      onDoubleClick={() => void handleOpenItem(item)}
                    >
                      <div className="download-list-thumb">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt=""
                            loading="lazy"
                            decoding="async"
                          />
                        ) : (
                          renderCategoryIcon(item.category, 18)
                        )}
                      </div>

                      <div className="download-list-info">
                        <span className="download-list-title" title={item.fileName}>
                          {item.fileName}
                        </span>
                        <div className="download-list-meta">
                          <span className="badge">
                            {item.extension.toUpperCase() || item.category}
                          </span>
                          <span>{formatBytes(item.sizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(item.modifiedAtMs)}</span>
                        </div>
                      </div>
                    </button>

                    <div className="download-list-actions">
                      <button
                        type="button"
                        className="dl-action-btn is-primary"
                        onClick={() => void handleOpenItem(item)}
                        disabled={isDeleting}
                      >
                        {item.previewSupported ? (
                          <Maximize2 size={13} aria-hidden="true" />
                        ) : (
                          <ExternalLink size={13} aria-hidden="true" />
                        )}
                        <span>Open</span>
                      </button>

                      <button
                        type="button"
                        className="dl-action-btn"
                        onClick={() => void handleShowInFolder(item)}
                        disabled={isDeleting}
                      >
                        <FolderOpen size={13} aria-hidden="true" />
                        <span>Show in Folder</span>
                      </button>

                      <button
                        type="button"
                        className="dl-action-btn is-danger"
                        onClick={() => void handleDeleteItem(item)}
                        disabled={isDeleting}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Sticky Inline Preview & Details Panel */}
        <aside
          className="downloads-preview-panel"
          aria-label="Selected file preview and details"
        >
          {!selectedItem ? (
            <div className="preview-unavailable">
              <FileIcon size={28} aria-hidden="true" />
              <strong>No file selected</strong>
              <p>
                Select a downloaded video, image, audio track, or archive from
                the list to inspect and preview it here.
              </p>
            </div>
          ) : (
            <>
              <div className="preview-panel-header">
                <div className="preview-panel-title-wrap">
                  <span className="preview-panel-eyebrow">
                    Preview &amp; Details
                  </span>
                  <h2 className="preview-panel-title" title={selectedItem.fileName}>
                    {selectedItem.fileName}
                  </h2>
                </div>
                <span className="badge">
                  {selectedItem.extension.toUpperCase() || selectedItem.category}
                </span>
              </div>

              <div className="preview-stage">
                {inlineMediaError ? (
                  <div className="preview-unavailable">
                    <AlertTriangle size={26} aria-hidden="true" />
                    <strong>Embedded preview error</strong>
                    <p>
                      WebView2 could not decode this stream directly. Open it in
                      your default Windows player instead.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleOpenExternal(selectedItem)}
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Open in Windows App</span>
                    </button>
                  </div>
                ) : !selectedItem.previewSupported ? (
                  <div className="preview-unavailable">
                    {renderCategoryIcon(selectedItem.category, 30)}
                    <strong>In-app preview unavailable</strong>
                    <p>
                      Files with <code>.{selectedItem.extension || "this"}</code>{" "}
                      format open in your default Windows application.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void handleOpenExternal(selectedItem)}
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      <span>Open</span>
                    </button>
                  </div>
                ) : selectedItem.filePath === deletingFilePath ? (
                  <div className="preview-unavailable">
                    <Loader2 size={24} className="is-spinning" aria-hidden="true" />
                    <strong>Releasing file for deletion...</strong>
                  </div>
                ) : selectedItem.category === "video" ? (
                  <video
                    ref={inlineVideoRef}
                    key={`${selectedItem.id}:${inlineReloadToken}`}
                    className="preview-stage-video"
                    src={convertFileSrc(selectedItem.filePath)}
                    poster={
                      selectedItem.thumbnailPath
                        ? convertFileSrc(selectedItem.thumbnailPath)
                        : undefined
                    }
                    controls
                    controlsList="nodownload"
                    preload="metadata"
                    onError={() => setInlineMediaError(true)}
                  />
                ) : selectedItem.category === "audio" ? (
                  <div className="preview-stage-audio">
                    <div className="preview-audio-artwork">
                      <div className="preview-audio-cover">
                        {selectedItem.thumbnailPath ? (
                          <img
                            src={convertFileSrc(selectedItem.thumbnailPath)}
                            alt=""
                          />
                        ) : (
                          <Music size={24} aria-hidden="true" />
                        )}
                      </div>
                      <div className="preview-audio-meta">
                        <strong title={selectedItem.fileName}>
                          {selectedItem.fileName}
                        </strong>
                        <span>
                          {selectedItem.extension.toUpperCase()} ·{" "}
                          {formatBytes(selectedItem.sizeBytes)}
                        </span>
                      </div>
                    </div>
                    <audio
                      ref={inlineAudioRef}
                      key={`${selectedItem.id}:${inlineReloadToken}`}
                      className="preview-audio-el"
                      src={convertFileSrc(selectedItem.filePath)}
                      controls
                      controlsList="nodownload"
                      preload="metadata"
                      onError={() => setInlineMediaError(true)}
                    />
                  </div>
                ) : (
                  <img
                    key={selectedItem.id}
                    className="preview-stage-image"
                    src={convertFileSrc(selectedItem.filePath)}
                    alt={selectedItem.fileName}
                    onError={() => setInlineMediaError(true)}
                  />
                )}
              </div>

              <div className="preview-actions-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleOpenItem(selectedItem)}
                  disabled={deletingIds.has(selectedItem.id)}
                >
                  {selectedItem.previewSupported ? (
                    <Maximize2 size={14} aria-hidden="true" />
                  ) : (
                    <ExternalLink size={14} aria-hidden="true" />
                  )}
                  <span>Open</span>
                </button>

                <button
                  type="button"
                  className="btn"
                  onClick={() => void handleShowInFolder(selectedItem)}
                  disabled={deletingIds.has(selectedItem.id)}
                >
                  <FolderOpen size={14} aria-hidden="true" />
                  <span>Show in Folder</span>
                </button>

                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleDeleteItem(selectedItem)}
                  disabled={deletingIds.has(selectedItem.id)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>
                    {deletingIds.has(selectedItem.id) ? "Deleting..." : "Delete"}
                  </span>
                </button>
              </div>

              <dl className="preview-details-grid">
                <dt className="preview-details-key">Type</dt>
                <dd className="preview-details-val">
                  {selectedItem.category.charAt(0).toUpperCase() +
                    selectedItem.category.slice(1)}{" "}
                  ({selectedItem.extension ? `.${selectedItem.extension}` : "file"})
                </dd>

                <dt className="preview-details-key">Size</dt>
                <dd className="preview-details-val">
                  {formatBytes(selectedItem.sizeBytes)}
                </dd>

                <dt className="preview-details-key">Modified</dt>
                <dd className="preview-details-val">
                  {formatFullDateTime(selectedItem.modifiedAtMs)}
                </dd>

                <dt className="preview-details-key">Location</dt>
                <dd
                  className="preview-details-val mono"
                  title={selectedItem.filePath}
                >
                  {parentFolderPath(selectedItem.filePath)}
                </dd>

                {(selectedItem.category === "video" ||
                  selectedItem.category === "audio") && (
                  <>
                    <dt className="preview-details-key">Resolution</dt>
                    <dd className="preview-details-val">
                      {isProbingSelected ? (
                        <span className="preview-probe-status">
                          <Loader2
                            size={12}
                            className="is-spinning"
                            aria-hidden="true"
                          />
                          Probing...
                        </span>
                      ) : selectedVideoStream?.width &&
                        selectedVideoStream?.height ? (
                        `${selectedVideoStream.width} × ${selectedVideoStream.height}`
                      ) : (
                        "—"
                      )}
                    </dd>

                    <dt className="preview-details-key">Duration</dt>
                    <dd className="preview-details-val">
                      {isProbingSelected
                        ? "Probing..."
                        : formatDuration(selectedProbe?.durationSeconds)}
                    </dd>

                    <dt className="preview-details-key">Codecs</dt>
                    <dd className="preview-details-val">
                      {isProbingSelected
                        ? "Probing..."
                        : selectedCodecsSummary ?? "—"}
                    </dd>

                    <dt className="preview-details-key">Bitrate</dt>
                    <dd className="preview-details-val">
                      {isProbingSelected
                        ? "Probing..."
                        : selectedProbe?.bitRate
                        ? `${Math.round(selectedProbe.bitRate / 1000)} kbps`
                        : "—"}
                    </dd>
                  </>
                )}
              </dl>
            </>
          )}
        </aside>
      </div>

      <MediaViewerModal
        ref={modalRef}
        item={viewerItem}
        probeReport={viewerItem ? probeCache[viewerItem.filePath] ?? null : null}
        deleting={viewerItem ? deletingIds.has(viewerItem.id) : false}
        onClose={() => setViewerItem(null)}
        onShowInFolder={(it) => void handleShowInFolder(it)}
        onOpenExternal={(it) => void handleOpenExternal(it)}
        onDelete={(it) => void handleDeleteItem(it)}
      />
    </div>
  );
}
