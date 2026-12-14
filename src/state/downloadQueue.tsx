import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  buildDownloadRequestFields,
  coerceFormatForMedia,
  coerceQualityKeyForFormat,
  getDefaultFormatForMedia,
  type FormatChoice,
} from "../lib/formatOptions.ts";
import {
  detectPlatformHint,
  isValidHttpUrl,
  looksLikeCollectionUrl,
} from "../lib/urlUtils.ts";
import type {
  CompletedFile,
  DownloadProgress,
  DownloadRequest,
  EngineDiscoveryReport,
  EngineError,
  EngineId,
  ExploreHandoff,
  ExploreItem,
  MediaInfo,
  StorageReport,
} from "../types/mediaCore.ts";

const OUTPUT_DIR_STORAGE_KEY = "cosmic_downloader_output_dir";
const RECENT_STORAGE_KEY = "cosmic_downloader_recent_files";
const QUICK_SETTINGS_STORAGE_KEY = "cosmic_downloader_quick_settings";
const MAX_CONCURRENT_ANALYSES = 2;
const DEFAULT_MAX_CONCURRENT_DOWNLOADS = 2;

export interface QuickDownloadSettings {
  videoContainer: "mp4" | "webm";
  preferBestQuality: boolean;
  preferBestImageOriginal: boolean;
  audioFormat: "mp3" | "m4a";
}

export const DEFAULT_QUICK_DOWNLOAD_SETTINGS: QuickDownloadSettings = {
  videoContainer: "mp4",
  preferBestQuality: true,
  preferBestImageOriginal: true,
  audioFormat: "mp3",
};

export type QueueAnalysisState = "pending" | "analyzing" | "ready" | "error";

export type QueueDownloadState =
  | "idle"
  | "queued"
  | "downloading"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export interface RecentDownloadEntry extends CompletedFile {
  thumbnailUrl?: string | null;
  sourceUrl?: string | null;
}

export interface BatchQueueItem {
  id: string;
  url: string;
  sourceType: "home" | "explore";
  selected: boolean;
  title: string;
  platform: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  engineId: EngineId | null;
  mediaInfo: MediaInfo | null;
  isCollection: boolean;
  analysisState: QueueAnalysisState;
  analysisError: EngineError | null;
  downloadState: QueueDownloadState;
  userModifiedFormat: boolean;
  formatChoice: FormatChoice;
  qualityKey: string;
  outputDirOverride?: string | null;
  playlistItems?: string | null;
  exploreItemId?: string | null;
  exploreSourceUrl?: string | null;
  progress: DownloadProgress | null;
  completedFile: CompletedFile | null;
  error: EngineError | null;
  activeJobId: string | null;
  addedAtMs: number;
}

export interface EnqueueExploreItemsParams {
  sourceUrl: string;
  platform: string;
  items: ExploreItem[];
  formatChoice: FormatChoice;
  qualityKey: string;
  outputDir?: string;
}

interface DownloadQueueContextValue {
  tauriAvailable: boolean;
  downloadsDir: string;
  setDownloadsDir: (dir: string) => void;
  browseDownloadsDir: () => Promise<string | null>;
  maxConcurrentDownloads: number;
  setMaxConcurrentDownloads: (cap: number) => void;
  items: BatchQueueItem[];
  recentDownloads: RecentDownloadEntry[];
  recordCompletedFile: (
    file: CompletedFile,
    thumbnailUrl?: string | null,
    sourceUrl?: string | null
  ) => void;
  removeRecentByPath: (filePath: string) => void;
  pruneDeletedRecentDownloads: () => Promise<void>;
  quickSettings: QuickDownloadSettings;
  updateQuickSettings: (next: Partial<QuickDownloadSettings>) => void;
  pendingExploreHandoff: ExploreHandoff | null;
  handoffToExplore: (
    handoff: ExploreHandoff,
    navigateToExplore?: () => void
  ) => void;
  clearExploreHandoff: () => void;
  engineDiscovery: EngineDiscoveryReport | null;
  setEngineDiscovery: (report: EngineDiscoveryReport | null) => void;
  addUrlsToBatch: (
    urls: string[],
    options?: { autoQueueDownload?: boolean }
  ) => { addedCount: number; skippedDuplicates: number };
  enqueueExploreItems: (params: EnqueueExploreItemsParams) => number;
  analyzeItem: (id: string) => void;
  toggleSelectItem: (id: string) => void;
  setAllSelected: (selected: boolean) => void;
  setItemFormat: (id: string, formatChoice: FormatChoice) => void;
  setItemQuality: (id: string, qualityKey: string) => void;
  applyFormatToSelected: (
    formatChoice: FormatChoice,
    qualityKey: string
  ) => void;
  startItem: (id: string) => void;
  startSelected: () => void;
  startAll: () => void;
  pauseItem: (id: string) => void;
  pauseAll: () => void;
  resumeItem: (id: string) => void;
  cancelItem: (id: string) => void;
  cancelActive: () => void;
  retryItem: (id: string) => void;
  removeItem: (id: string) => void;
  clearCompleted: () => void;
}

const DownloadQueueContext = createContext<DownloadQueueContextValue | null>(
  null
);

function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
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
    summary: typeof err === "string" ? err : "Unexpected command failure.",
    rawDetail: JSON.stringify(err),
    recoverable: true,
  };
}

function loadPersistedOutputDir(): string {
  try {
    return localStorage.getItem(OUTPUT_DIR_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function savePersistedOutputDir(dir: string): void {
  try {
    if (dir.trim()) {
      localStorage.setItem(OUTPUT_DIR_STORAGE_KEY, dir);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadRecentFiles(): RecentDownloadEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveRecentFiles(items: RecentDownloadEntry[]): void {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // Ignore storage errors
  }
}

function loadQuickSettings(): QuickDownloadSettings {
  try {
    const raw = localStorage.getItem(QUICK_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_QUICK_DOWNLOAD_SETTINGS;
    return { ...DEFAULT_QUICK_DOWNLOAD_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_QUICK_DOWNLOAD_SETTINGS;
  }
}

function saveQuickSettings(settings: QuickDownloadSettings): void {
  try {
    localStorage.setItem(QUICK_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function makeQueueItemId(prefix = "q"): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function DownloadQueueProvider({ children }: { children: ReactNode }) {
  const tauriAvailable = isTauriRuntime();

  const [downloadsDir, setDownloadsDirState] = useState<string>(
    loadPersistedOutputDir
  );
  const [maxConcurrentDownloads, setMaxConcurrentDownloadsState] = useState<number>(
    DEFAULT_MAX_CONCURRENT_DOWNLOADS
  );
  const [items, setItems] = useState<BatchQueueItem[]>([]);
  const [recentDownloads, setRecentDownloads] =
    useState<RecentDownloadEntry[]>(loadRecentFiles);
  const [quickSettings, setQuickSettings] =
    useState<QuickDownloadSettings>(loadQuickSettings);
  const [pendingExploreHandoff, setPendingExploreHandoff] =
    useState<ExploreHandoff | null>(null);
  const [engineDiscovery, setEngineDiscovery] =
    useState<EngineDiscoveryReport | null>(null);
  const [pumpTick, setPumpTick] = useState(0);

  const itemsRef = useRef<BatchQueueItem[]>(items);
  const downloadsDirRef = useRef<string>(downloadsDir);
  const activeAnalysisIdsRef = useRef<Set<string>>(new Set());
  const activeDownloadIdsRef = useRef<Set<string>>(new Set());
  const pauseRequestedIdsRef = useRef<Set<string>>(new Set());
  const cancelRequestedIdsRef = useRef<Set<string>>(new Set());

  itemsRef.current = items;
  downloadsDirRef.current = downloadsDir;

  const triggerPump = useCallback(() => {
    setPumpTick((t) => t + 1);
  }, []);

  const setDownloadsDir = useCallback((dir: string) => {
    setDownloadsDirState(dir);
    downloadsDirRef.current = dir;
    savePersistedOutputDir(dir);
  }, []);

  const setMaxConcurrentDownloads = useCallback((cap: number) => {
    const clamped = Math.max(1, Math.min(3, Math.round(cap)));
    setMaxConcurrentDownloadsState(clamped);
  }, []);

  const recordCompletedFile = useCallback(
    (
      file: CompletedFile,
      thumbnailUrl?: string | null,
      sourceUrl?: string | null
    ) => {
      const entry: RecentDownloadEntry = {
        ...file,
        thumbnailUrl: thumbnailUrl ?? null,
        sourceUrl: sourceUrl ?? null,
      };
      setRecentDownloads((prev) => {
        const next = [
          entry,
          ...prev.filter((r) => r.filePath !== file.filePath),
        ].slice(0, 12);
        saveRecentFiles(next);
        return next;
      });
    },
    []
  );

  const removeRecentByPath = useCallback((filePath: string) => {
    const norm = filePath.trim().toLowerCase();
    setRecentDownloads((prev) => {
      const next = prev.filter((r) => r.filePath.trim().toLowerCase() !== norm);
      if (next.length !== prev.length) {
        saveRecentFiles(next);
      }
      return next;
    });
  }, []);

  const pruneDeletedRecentDownloads = useCallback(async () => {
    if (!tauriAvailable) return;
    setRecentDownloads((curr) => {
      if (curr.length === 0) return curr;
      const paths = curr.map((r) => r.filePath);
      invoke<string[]>("filter_existing_files", { paths })
        .then((existing) => {
          const validSet = new Set(existing.map((p) => p.toLowerCase()));
          setRecentDownloads((latest) => {
            const next = latest.filter((r) =>
              validSet.has(r.filePath.toLowerCase())
            );
            if (next.length !== latest.length) {
              saveRecentFiles(next);
            }
            return next;
          });
        })
        .catch(() => {});
      return curr;
    });
  }, [tauriAvailable]);

  const updateQuickSettings = useCallback(
    (patch: Partial<QuickDownloadSettings>) => {
      setQuickSettings((prev) => {
        const next = { ...prev, ...patch };
        saveQuickSettings(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    if (!tauriAvailable) return;
    void pruneDeletedRecentDownloads();
    const onFocus = () => {
      void pruneDeletedRecentDownloads();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [pruneDeletedRecentDownloads, tauriAvailable]);

  // Initialize default downloads dir from Rust StorageReport if not persisted yet
  useEffect(() => {
    if (!tauriAvailable) return;
    invoke<StorageReport>("get_storage_report")
      .then((st) => {
        if (!downloadsDirRef.current && st.paths.defaultDownloadsDir) {
          setDownloadsDir(st.paths.defaultDownloadsDir);
        }
      })
      .catch(() => {
        // Ignore initial storage failure
      });
  }, [setDownloadsDir, tauriAvailable]);

  // Listen to download progress events across the entire app
  useEffect(() => {
    if (!tauriAvailable) return;
    const unlistenPromise = listen<DownloadProgress>(
      "cosmic://download-progress",
      (event) => {
        const payload = event.payload;
        setItems((prev) => {
          let changed = false;
          const next = prev.map((item) => {
            if (item.activeJobId !== payload.jobId) return item;
            changed = true;
            return { ...item, progress: payload };
          });
          return changed ? next : prev;
        });
      }
    );

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [tauriAvailable]);

  const browseDownloadsDir = useCallback(async (): Promise<string | null> => {
    if (!tauriAvailable) return null;
    const picked = await invoke<string | null>("pick_download_folder", {
      defaultDir: downloadsDirRef.current || null,
    });
    if (picked) {
      setDownloadsDir(picked);
    }
    return picked;
  }, [setDownloadsDir, tauriAvailable]);

  const handoffToExplore = useCallback(
    (handoff: ExploreHandoff, navigateToExplore?: () => void) => {
      setPendingExploreHandoff(handoff);
      navigateToExplore?.();
    },
    []
  );

  const clearExploreHandoff = useCallback(() => {
    setPendingExploreHandoff(null);
  }, []);

  const runAnalysis = useCallback(
    async (itemId: string, url: string) => {
      try {
        if (!tauriAvailable) {
          throw {
            category: "missing_dependency",
            engineId: null,
            exitCode: null,
            summary: "Tauri desktop runtime required for URL analysis.",
            rawDetail: "window.__TAURI_INTERNALS__ not available.",
            recoverable: true,
          } satisfies EngineError;
        }

        const info = await invoke<MediaInfo>("inspect_url", { url });
        const detectedCollection =
          info.kind === "playlist" ||
          info.kind === "gallery" ||
          info.items.length > 1;

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== itemId) return item;
            const nextFormat = item.userModifiedFormat
              ? coerceFormatForMedia(item.formatChoice, info)
              : getDefaultFormatForMedia(info);
            const nextQuality = coerceQualityKeyForFormat(
              nextFormat,
              item.qualityKey,
              info
            );

            // If a queued item resolves to a collection, hold in idle so user sees Move to Explore
            const nextDownloadState =
              detectedCollection && item.downloadState === "queued"
                ? "idle"
                : item.downloadState;

            return {
              ...item,
              title: info.title || item.title,
              platform: info.platform || item.platform,
              thumbnailUrl: info.thumbnailUrl ?? item.thumbnailUrl,
              durationSeconds: info.durationSeconds ?? item.durationSeconds,
              engineId: info.engineId,
              mediaInfo: info,
              isCollection: detectedCollection,
              analysisState: "ready",
              analysisError: null,
              formatChoice: nextFormat,
              qualityKey: nextQuality,
              downloadState: nextDownloadState,
            };
          })
        );
      } catch (err) {
        const parsedErr = parseInvokeError(err);
        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== itemId) return item;
            return {
              ...item,
              analysisState: "error",
              analysisError: parsedErr,
              downloadState:
                item.downloadState === "queued" ? "failed" : item.downloadState,
              error:
                item.downloadState === "queued" ? parsedErr : item.error,
            };
          })
        );
      } finally {
        activeAnalysisIdsRef.current.delete(itemId);
        triggerPump();
      }
    },
    [tauriAvailable, triggerPump]
  );

  const runDownload = useCallback(
    async (snapshot: BatchQueueItem) => {
      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const resolvedEngine: EngineId =
        snapshot.engineId ?? snapshot.mediaInfo?.engineId ?? "yt-dlp";
      const targetOutputDir =
        snapshot.outputDirOverride || downloadsDirRef.current;

      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== snapshot.id) return item;
          return {
            ...item,
            downloadState: "downloading",
            activeJobId: jobId,
            error: null,
            progress: {
              jobId,
              engineId: resolvedEngine,
              stage: "queued",
              streamLabel: null,
              downloadedBytes: null,
              totalBytes: null,
              percent: null,
              speedBytesPerSec: null,
              etaSeconds: null,
              message: "Starting engine process...",
            },
          };
        })
      );

      try {
        if (!tauriAvailable) {
          throw {
            category: "missing_dependency",
            engineId: resolvedEngine,
            exitCode: null,
            summary: "Tauri desktop runtime required for downloads.",
            rawDetail: "window.__TAURI_INTERNALS__ not available.",
            recoverable: true,
          } satisfies EngineError;
        }

        if (!targetOutputDir.trim()) {
          throw {
            category: "invalid_url",
            engineId: resolvedEngine,
            exitCode: null,
            summary: "Select a destination folder before downloading.",
            rawDetail: "outputDir is empty.",
            recoverable: true,
          } satisfies EngineError;
        }

        const fields = buildDownloadRequestFields(
          snapshot.formatChoice,
          snapshot.qualityKey,
          snapshot.mediaInfo
        );

        const request: DownloadRequest = {
          jobId,
          engineId: resolvedEngine,
          sourceUrl: snapshot.mediaInfo?.sourceUrl || snapshot.url,
          outputDir: targetOutputDir,
          formatId: fields.formatId,
          extractAudioOnly: fields.extractAudioOnly,
          audioFormat: fields.audioFormat,
          container: fields.container,
          maxHeight: fields.maxHeight,
          audioQuality: fields.audioQuality,
          includeThumbnail: true,
          includeSubtitles: false,
          playlistItems: snapshot.playlistItems ?? null,
        };

        const result = await invoke<CompletedFile>("start_download", {
          request,
        });

        recordCompletedFile(
          result,
          snapshot.thumbnailUrl ?? snapshot.mediaInfo?.thumbnailUrl,
          snapshot.url
        );

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== snapshot.id) return item;
            return {
              ...item,
              downloadState: "completed",
              activeJobId: null,
              completedFile: result,
              error: null,
              progress: {
                jobId,
                engineId: result.engineId,
                stage: "completed",
                streamLabel: null,
                downloadedBytes: result.sizeBytes,
                totalBytes: result.sizeBytes,
                percent: 100,
                speedBytesPerSec: null,
                etaSeconds: 0,
                message: "Completed & verified",
              },
            };
          })
        );
      } catch (err) {
        const parsedErr = parseInvokeError(err);
        const wasPause = pauseRequestedIdsRef.current.has(snapshot.id);
        const wasCancel =
          cancelRequestedIdsRef.current.has(snapshot.id) ||
          parsedErr.category === "cancelled";

        pauseRequestedIdsRef.current.delete(snapshot.id);
        cancelRequestedIdsRef.current.delete(snapshot.id);

        setItems((prev) =>
          prev.map((item) => {
            if (item.id !== snapshot.id) return item;
            if (wasPause) {
              return {
                ...item,
                downloadState: "paused",
                activeJobId: null,
                error: null,
                progress: item.progress
                  ? { ...item.progress, message: "Paused" }
                  : null,
              };
            }
            if (wasCancel) {
              return {
                ...item,
                downloadState: "cancelled",
                activeJobId: null,
                error: null,
                progress: item.progress
                  ? { ...item.progress, stage: "cancelled", message: "Cancelled" }
                  : null,
              };
            }
            return {
              ...item,
              downloadState: "failed",
              activeJobId: null,
              error: parsedErr,
              progress: item.progress
                ? { ...item.progress, stage: "failed", message: parsedErr.summary }
                : null,
            };
          })
        );
      } finally {
        activeDownloadIdsRef.current.delete(snapshot.id);
        triggerPump();
      }
    },
    [recordCompletedFile, tauriAvailable, triggerPump]
  );

  // Bounded Concurrency Scheduler Pump (2 analyses, 2 downloads)
  useEffect(() => {
    const currentItems = itemsRef.current;

    // 1. Pump analyses (up to MAX_CONCURRENT_ANALYSES)
    for (const item of currentItems) {
      if (activeAnalysisIdsRef.current.size >= MAX_CONCURRENT_ANALYSES) break;
      if (
        item.analysisState === "pending" &&
        !activeAnalysisIdsRef.current.has(item.id)
      ) {
        activeAnalysisIdsRef.current.add(item.id);
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? { ...x, analysisState: "analyzing", analysisError: null }
              : x
          )
        );
        void runAnalysis(item.id, item.url);
      }
    }

    // 2. Pump downloads (up to maxConcurrentDownloads)
    for (const item of currentItems) {
      if (activeDownloadIdsRef.current.size >= maxConcurrentDownloads) break;
      const readyToDownload =
        item.downloadState === "queued" &&
        item.analysisState !== "analyzing" &&
        item.analysisState !== "pending" &&
        !item.isCollection &&
        !activeDownloadIdsRef.current.has(item.id) &&
        !pauseRequestedIdsRef.current.has(item.id) &&
        !cancelRequestedIdsRef.current.has(item.id);

      if (readyToDownload) {
        activeDownloadIdsRef.current.add(item.id);
        void runDownload(item);
      }
    }
  }, [items, maxConcurrentDownloads, pumpTick, runAnalysis, runDownload]);

  const addUrlsToBatch = useCallback(
    (
      urls: string[],
      options?: { autoQueueDownload?: boolean }
    ): { addedCount: number; skippedDuplicates: number } => {
      const autoQueue = Boolean(options?.autoQueueDownload);
      const existingUrls = new Set(itemsRef.current.map((i) => i.url));
      const newItems: BatchQueueItem[] = [];
      let skippedDuplicates = 0;

      for (const raw of urls) {
        const url = raw.trim();
        if (!isValidHttpUrl(url)) continue;
        if (existingUrls.has(url)) {
          skippedDuplicates++;
          continue;
        }
        existingUrls.add(url);

        const isCol = looksLikeCollectionUrl(url);
        const defaultFormat: FormatChoice = "mp4";
        const defaultQuality = coerceQualityKeyForFormat(defaultFormat, "best", null);

        newItems.push({
          id: makeQueueItemId("batch"),
          url,
          sourceType: "home",
          selected: true,
          title: url,
          platform: detectPlatformHint(url),
          thumbnailUrl: null,
          durationSeconds: null,
          engineId: null,
          mediaInfo: null,
          isCollection: isCol,
          analysisState: isCol ? "ready" : "pending",
          analysisError: null,
          downloadState: autoQueue && !isCol ? "queued" : "idle",
          userModifiedFormat: false,
          formatChoice: defaultFormat,
          qualityKey: defaultQuality,
          progress: null,
          completedFile: null,
          error: null,
          activeJobId: null,
          addedAtMs: Date.now(),
        });
      }

      if (newItems.length > 0) {
        setItems((prev) => [...prev, ...newItems]);
      }

      return { addedCount: newItems.length, skippedDuplicates };
    },
    []
  );

  const enqueueExploreItems = useCallback(
    (params: EnqueueExploreItemsParams): number => {
      const { sourceUrl, platform, items: exploreItems, formatChoice, qualityKey, outputDir } =
        params;
      if (exploreItems.length === 0) return 0;

      const existingKeys = new Set(
        itemsRef.current
          .filter(
            (i) =>
              i.downloadState === "queued" || i.downloadState === "downloading"
          )
          .map((i) => `${i.url}::${i.playlistItems ?? ""}`)
      );

      const additions: BatchQueueItem[] = [];
      for (const ex of exploreItems) {
        const isGalleryEngine = ex.engineId === "gallery-dl";
        const targetUrl =
          isGalleryEngine && ex.postUrl
            ? ex.postUrl
            : isGalleryEngine
            ? sourceUrl
            : ex.url;
        const playlistItems =
          isGalleryEngine && !ex.postUrl ? String(ex.index) : null;

        const dedupeKey = `${targetUrl}::${playlistItems ?? ""}`;
        if (existingKeys.has(dedupeKey)) continue;
        existingKeys.add(dedupeKey);

        const resolvedFormat: FormatChoice = isGalleryEngine
          ? "original"
          : formatChoice === "original"
          ? "mp4"
          : formatChoice;
        const resolvedQuality = coerceQualityKeyForFormat(
          resolvedFormat,
          qualityKey,
          null
        );

        additions.push({
          id: makeQueueItemId("exp"),
          url: targetUrl,
          sourceType: "explore",
          selected: true,
          title: ex.title || `${platform} #${ex.index}`,
          platform,
          thumbnailUrl: ex.thumbnailUrl,
          durationSeconds: ex.durationSeconds,
          engineId: ex.engineId,
          mediaInfo: null,
          isCollection: false,
          analysisState: "ready",
          analysisError: null,
          downloadState: "queued",
          userModifiedFormat: true,
          formatChoice: resolvedFormat,
          qualityKey: resolvedQuality,
          outputDirOverride: outputDir ?? null,
          playlistItems,
          exploreItemId: ex.id,
          exploreSourceUrl: sourceUrl,
          progress: null,
          completedFile: null,
          error: null,
          activeJobId: null,
          addedAtMs: Date.now(),
        });
      }

      if (additions.length > 0) {
        setItems((prev) => [...prev, ...additions]);
      }
      return additions.length;
    },
    []
  );

  const analyzeItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && item.analysisState !== "analyzing"
          ? { ...item, analysisState: "pending", analysisError: null }
          : item
      )
    );
  }, []);

  const toggleSelectItem = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  }, []);

  const setAllSelected = useCallback((selected: boolean) => {
    setItems((prev) => prev.map((item) => ({ ...item, selected })));
  }, []);

  const setItemFormat = useCallback(
    (id: string, formatChoice: FormatChoice) => {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextFormat = coerceFormatForMedia(formatChoice, item.mediaInfo);
          const nextQuality = coerceQualityKeyForFormat(
            nextFormat,
            item.qualityKey,
            item.mediaInfo
          );
          return {
            ...item,
            userModifiedFormat: true,
            formatChoice: nextFormat,
            qualityKey: nextQuality,
          };
        })
      );
    },
    []
  );

  const setItemQuality = useCallback((id: string, qualityKey: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const coerced = coerceQualityKeyForFormat(
          item.formatChoice,
          qualityKey,
          item.mediaInfo
        );
        return {
          ...item,
          userModifiedFormat: true,
          qualityKey: coerced,
        };
      })
    );
  }, []);

  const applyFormatToSelected = useCallback(
    (formatChoice: FormatChoice, qualityKey: string) => {
      setItems((prev) =>
        prev.map((item) => {
          if (
            !item.selected ||
            item.downloadState === "downloading" ||
            item.downloadState === "completed"
          ) {
            return item;
          }
          const nextFormat = coerceFormatForMedia(formatChoice, item.mediaInfo);
          const nextQuality = coerceQualityKeyForFormat(
            nextFormat,
            qualityKey,
            item.mediaInfo
          );
          return {
            ...item,
            userModifiedFormat: true,
            formatChoice: nextFormat,
            qualityKey: nextQuality,
          };
        })
      );
    },
    []
  );

  const startItem = useCallback((id: string) => {
    pauseRequestedIdsRef.current.delete(id);
    cancelRequestedIdsRef.current.delete(id);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id || item.isCollection) return item;
        if (
          item.downloadState === "downloading" ||
          item.downloadState === "completed"
        ) {
          return item;
        }
        return {
          ...item,
          analysisState:
            item.analysisState === "error" ? "pending" : item.analysisState,
          analysisError:
            item.analysisState === "error" ? null : item.analysisError,
          downloadState: "queued",
          error: null,
        };
      })
    );
  }, []);

  const startSelected = useCallback(() => {
    setItems((prev) =>
      prev.map((item) => {
        if (!item.selected || item.isCollection) return item;
        if (
          item.downloadState === "idle" ||
          item.downloadState === "paused" ||
          item.downloadState === "failed" ||
          item.downloadState === "cancelled"
        ) {
          pauseRequestedIdsRef.current.delete(item.id);
          cancelRequestedIdsRef.current.delete(item.id);
          return {
            ...item,
            analysisState:
              item.analysisState === "error" ? "pending" : item.analysisState,
            analysisError:
              item.analysisState === "error" ? null : item.analysisError,
            downloadState: "queued",
            error: null,
          };
        }
        return item;
      })
    );
  }, []);

  const startAll = useCallback(() => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.isCollection) return item;
        if (
          item.downloadState === "idle" ||
          item.downloadState === "paused" ||
          item.downloadState === "failed" ||
          item.downloadState === "cancelled"
        ) {
          pauseRequestedIdsRef.current.delete(item.id);
          cancelRequestedIdsRef.current.delete(item.id);
          return {
            ...item,
            analysisState:
              item.analysisState === "error" ? "pending" : item.analysisState,
            analysisError:
              item.analysisState === "error" ? null : item.analysisError,
            downloadState: "queued",
            error: null,
          };
        }
        return item;
      })
    );
  }, []);

  const pauseItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (!target) return;

      if (target.downloadState === "queued") {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, downloadState: "paused" } : item
          )
        );
        return;
      }

      if (target.downloadState === "downloading" && target.activeJobId) {
        pauseRequestedIdsRef.current.add(id);
        if (tauriAvailable) {
          invoke("cancel_download", { jobId: target.activeJobId }).catch(
            () => {}
          );
        }
      }
    },
    [tauriAvailable]
  );

  const pauseAll = useCallback(() => {
    const current = itemsRef.current;
    const activeJobIds: string[] = [];

    for (const item of current) {
      if (item.downloadState === "downloading" && item.activeJobId) {
        pauseRequestedIdsRef.current.add(item.id);
        activeJobIds.push(item.activeJobId);
      }
    }

    setItems((prev) =>
      prev.map((item) =>
        item.downloadState === "queued"
          ? { ...item, downloadState: "paused" }
          : item
      )
    );

    if (tauriAvailable) {
      for (const jobId of activeJobIds) {
        invoke("cancel_download", { jobId }).catch(() => {});
      }
    }
  }, [tauriAvailable]);

  const resumeItem = useCallback((id: string) => {
    pauseRequestedIdsRef.current.delete(id);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id && item.downloadState === "paused"
          ? { ...item, downloadState: "queued", error: null }
          : item
      )
    );
  }, []);

  const cancelItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (!target) return;

      if (
        target.downloadState === "queued" ||
        target.downloadState === "paused"
      ) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, downloadState: "cancelled" } : item
          )
        );
        return;
      }

      if (target.downloadState === "downloading" && target.activeJobId) {
        cancelRequestedIdsRef.current.add(id);
        if (tauriAvailable) {
          invoke("cancel_download", { jobId: target.activeJobId }).catch(
            () => {}
          );
        }
      }
    },
    [tauriAvailable]
  );

  const cancelActive = useCallback(() => {
    const current = itemsRef.current;
    const activeJobIds: string[] = [];

    for (const item of current) {
      if (item.downloadState === "downloading" && item.activeJobId) {
        cancelRequestedIdsRef.current.add(item.id);
        activeJobIds.push(item.activeJobId);
      }
    }

    setItems((prev) =>
      prev.map((item) =>
        item.downloadState === "queued" || item.downloadState === "paused"
          ? { ...item, downloadState: "cancelled" }
          : item
      )
    );

    if (tauriAvailable) {
      for (const jobId of activeJobIds) {
        invoke("cancel_download", { jobId }).catch(() => {});
      }
    }
  }, [tauriAvailable]);

  const retryItem = useCallback((id: string) => {
    pauseRequestedIdsRef.current.delete(id);
    cancelRequestedIdsRef.current.delete(id);
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id || item.isCollection) return item;
        return {
          ...item,
          analysisState:
            item.analysisState === "error" ? "pending" : item.analysisState,
          analysisError:
            item.analysisState === "error" ? null : item.analysisError,
          downloadState: "queued",
          error: null,
          progress: null,
        };
      })
    );
  }, []);

  const removeItem = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((i) => i.id === id);
      if (
        target &&
        target.downloadState === "downloading" &&
        target.activeJobId &&
        tauriAvailable
      ) {
        cancelRequestedIdsRef.current.add(id);
        invoke("cancel_download", { jobId: target.activeJobId }).catch(
          () => {}
        );
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
    },
    [tauriAvailable]
  );

  const clearCompleted = useCallback(() => {
    setItems((prev) =>
      prev.filter(
        (item) =>
          item.downloadState !== "completed" &&
          item.downloadState !== "cancelled"
      )
    );
  }, []);

  const value = useMemo<DownloadQueueContextValue>(
    () => ({
      tauriAvailable,
      downloadsDir,
      setDownloadsDir,
      browseDownloadsDir,
      maxConcurrentDownloads,
      setMaxConcurrentDownloads,
      items,
      recentDownloads,
      recordCompletedFile,
      removeRecentByPath,
      pruneDeletedRecentDownloads,
      quickSettings,
      updateQuickSettings,
      pendingExploreHandoff,
      handoffToExplore,
      clearExploreHandoff,
      engineDiscovery,
      setEngineDiscovery,
      addUrlsToBatch,
      enqueueExploreItems,
      analyzeItem,
      toggleSelectItem,
      setAllSelected,
      setItemFormat,
      setItemQuality,
      applyFormatToSelected,
      startItem,
      startSelected,
      startAll,
      pauseItem,
      pauseAll,
      resumeItem,
      cancelItem,
      cancelActive,
      retryItem,
      removeItem,
      clearCompleted,
    }),
    [
      tauriAvailable,
      downloadsDir,
      setDownloadsDir,
      browseDownloadsDir,
      maxConcurrentDownloads,
      setMaxConcurrentDownloads,
      items,
      recentDownloads,
      recordCompletedFile,
      removeRecentByPath,
      pruneDeletedRecentDownloads,
      quickSettings,
      updateQuickSettings,
      pendingExploreHandoff,
      handoffToExplore,
      clearExploreHandoff,
      engineDiscovery,
      addUrlsToBatch,
      enqueueExploreItems,
      analyzeItem,
      toggleSelectItem,
      setAllSelected,
      setItemFormat,
      setItemQuality,
      applyFormatToSelected,
      startItem,
      startSelected,
      startAll,
      pauseItem,
      pauseAll,
      resumeItem,
      cancelItem,
      cancelActive,
      retryItem,
      removeItem,
      clearCompleted,
    ]
  );

  return (
    <DownloadQueueContext.Provider value={value}>
      {children}
    </DownloadQueueContext.Provider>
  );
}

export function useDownloadQueue(): DownloadQueueContextValue {
  const ctx = useContext(DownloadQueueContext);
  if (!ctx) {
    throw new Error(
      "useDownloadQueue must be used within a DownloadQueueProvider"
    );
  }
  return ctx;
}
