import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clipboard,
  Clock,
  Compass,
  Download,
  ExternalLink,
  Film,
  Folder,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Link2,
  ListPlus,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import heroDark from "../../assets/0880bd3a-e6bb-41d6-a9df-63804cd6e280.png";
import heroLight from "../../assets/4a10f2c0-1d83-4457-a2e4-de8f366558b8.png";
import {
  ThemedSelect,
  type ThemedSelectOption,
} from "../../components/ui/ThemedSelect";
import type { AppRoute } from "../../components/layout/TopBar";
import {
  buildDownloadRequestFields,
  coerceFormatForMedia,
  coerceQualityKeyForFormat,
  getDefaultFormatForMedia,
  getFormatOptions,
  getQualityOptionsForFormat,
  type FormatChoice,
} from "../../lib/formatOptions";
import type { ResolvedTheme } from "../../lib/theme";
import {
  detectPlatformHint,
  extractUrlsFromText,
  isValidHttpUrl,
  looksLikeCollectionUrl,
  normalizePastedUrlText,
} from "../../lib/urlUtils";
import {
  useDownloadQueue,
  type BatchQueueItem,
} from "../../state/downloadQueue";
import type {
  CompletedFile,
  DownloadProgress,
  DownloadRequest,
  EngineDiscoveryReport,
  EngineError,
  MediaInfo,
} from "../../types/mediaCore";

function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx++;
  }
  return `${value.toFixed(2)} ${units[unitIdx]}`;
}

function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "—";
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  const hrs = Math.floor(mins / 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins % 60).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function parentFolderPath(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf("\\"), filePath.lastIndexOf("/"));
  return idx > 0 ? filePath.slice(0, idx) : filePath;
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

function getBatchStatusBadge(item: BatchQueueItem): {
  label: string;
  className: string;
} {
  switch (item.downloadState) {
    case "completed":
      return { label: "Completed", className: "badge badge-ok" };
    case "failed":
      return { label: "Failed", className: "badge badge-err" };
    case "cancelled":
      return { label: "Cancelled", className: "badge badge-warn" };
    case "paused":
      return { label: "Paused", className: "badge badge-warn" };
    case "downloading":
      return { label: "Downloading", className: "badge badge-accent" };
    case "queued":
      return { label: "Queued", className: "badge badge-accent" };
    default:
      break;
  }

  switch (item.analysisState) {
    case "analyzing":
      return { label: "Analyzing", className: "badge badge-accent" };
    case "pending":
      return { label: "Pending", className: "badge" };
    case "error":
      return { label: "Failed", className: "badge badge-err" };
    case "ready":
      return { label: "Ready", className: "badge badge-ok" };
  }
}

function renderMediaTypeIcon(item: BatchQueueItem) {
  if (item.isCollection) return <Compass size={16} aria-hidden="true" />;
  if (item.formatChoice === "audio_only" || item.mediaInfo?.kind === "audio") {
    return <Music size={16} aria-hidden="true" />;
  }
  if (
    item.formatChoice === "original" ||
    item.engineId === "gallery-dl" ||
    item.mediaInfo?.kind === "image"
  ) {
    return <ImageIcon size={16} aria-hidden="true" />;
  }
  return <Film size={16} aria-hidden="true" />;
}

interface HomePageProps {
  resolvedTheme: ResolvedTheme;
  discovery: EngineDiscoveryReport | null;
  onRefreshDiscovery: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function HomePage({
  resolvedTheme,
  discovery,
  onRefreshDiscovery,
  onNavigate,
}: HomePageProps) {
  const {
    tauriAvailable,
    downloadsDir,
    setDownloadsDir,
    browseDownloadsDir,
    items: batchItems,
    recentDownloads,
    recordCompletedFile,
    pruneDeletedRecentDownloads,
    quickSettings,
    handoffToExplore,
    addUrlsToBatch,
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
  } = useDownloadQueue();

  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const activeJobIdRef = useRef<string | null>(null);

  const [urlInput, setUrlInput] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [quickDownloading, setQuickDownloading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [singleFormat, setSingleFormat] = useState<FormatChoice>("mp4");
  const [singleQualityKey, setSingleQualityKey] = useState<string>("best");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [completed, setCompleted] = useState<CompletedFile | null>(null);
  const [error, setError] = useState<EngineError | null>(null);
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);

  // Bulk toolbar format/quality state
  const [bulkFormat, setBulkFormat] = useState<FormatChoice>("mp4");
  const [bulkQualityKey, setBulkQualityKey] = useState<string>("best");

  activeJobIdRef.current = activeJobId;

  useEffect(() => {
    void pruneDeletedRecentDownloads();
  }, [pruneDeletedRecentDownloads]);

  // Listen to progress events strictly for the active single-item download
  useEffect(() => {
    if (!tauriAvailable) return;
    const unlistenPromise = listen<DownloadProgress>(
      "cosmic://download-progress",
      (event) => {
        if (
          activeJobIdRef.current &&
          event.payload.jobId === activeJobIdRef.current
        ) {
          setProgress(event.payload);
        }
      }
    );
    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [tauriAvailable]);

  // Keep native indeterminate checkbox state synced
  const selectedCount = useMemo(
    () => batchItems.filter((item) => item.selected).length,
    [batchItems]
  );
  const allSelected =
    batchItems.length > 0 && selectedCount === batchItems.length;
  const someSelected = selectedCount > 0 && selectedCount < batchItems.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  // URL analysis & collection detection
  const extractedInputUrls = useMemo(
    () => extractUrlsFromText(urlInput),
    [urlInput]
  );
  const trimmedInput = urlInput.trim();
  const singleCandidateUrl =
    extractedInputUrls.length === 1 ? extractedInputUrls[0] : trimmedInput;
  const inputLooksLikeCollection =
    extractedInputUrls.length <= 1 && looksLikeCollectionUrl(singleCandidateUrl);
  const mediaInfoIsCollection = Boolean(
    mediaInfo &&
      (mediaInfo.kind === "playlist" ||
        mediaInfo.kind === "gallery" ||
        mediaInfo.items.length > 1)
  );
  const showExploreHandoff = inputLooksLikeCollection || mediaInfoIsCollection;

  const detectedHeroPlatform = useMemo(() => {
    if (mediaInfo) return `${mediaInfo.platform} · ${mediaInfo.engineId}`;
    if (singleCandidateUrl && isValidHttpUrl(singleCandidateUrl)) {
      return `${detectPlatformHint(singleCandidateUrl)} detected`;
    }
    if (extractedInputUrls.length > 1) {
      return `${extractedInputUrls.length} URLs ready for Batch`;
    }
    return "Auto-detect Platform";
  }, [extractedInputUrls.length, mediaInfo, singleCandidateUrl]);

  // Single-item linked <ThemedSelect> options
  const singleFormatOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getFormatOptions(mediaInfo).map((opt) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description,
      })),
    [mediaInfo]
  );

  const singleQualityOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getQualityOptionsForFormat(singleFormat, mediaInfo).map((opt) => ({
        value: opt.key,
        label: opt.label,
        description: opt.description,
        badge: opt.sizeBytes != null ? formatBytes(opt.sizeBytes) : undefined,
      })),
    [mediaInfo, singleFormat]
  );

  // Bulk toolbar linked <ThemedSelect> options
  const bulkFormatOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getFormatOptions(null).map((opt) => ({
        value: opt.value,
        label: opt.label,
        description: opt.description,
      })),
    []
  );

  const bulkQualityOptions = useMemo<ThemedSelectOption[]>(
    () =>
      getQualityOptionsForFormat(bulkFormat, null).map((opt) => ({
        value: opt.key,
        label: opt.label,
        description: opt.description,
      })),
    [bulkFormat]
  );

  // Batch counts for toolbar enablement
  const batchStats = useMemo(() => {
    let active = 0;
    let completedCount = 0;
    let clearable = 0;
    let startable = 0;
    let selectedStartable = 0;
    let pausable = 0;

    for (const item of batchItems) {
      if (
        item.downloadState === "downloading" ||
        item.downloadState === "queued"
      ) {
        active++;
        pausable++;
      }
      if (item.downloadState === "paused") {
        active++;
      }
      if (item.downloadState === "completed") {
        completedCount++;
        clearable++;
      }
      if (item.downloadState === "cancelled") {
        clearable++;
      }
      const canStart =
        !item.isCollection &&
        (item.downloadState === "idle" ||
          item.downloadState === "paused" ||
          item.downloadState === "failed" ||
          item.downloadState === "cancelled");
      if (canStart) {
        startable++;
        if (item.selected) selectedStartable++;
      }
    }

    return {
      active,
      completedCount,
      clearable,
      startable,
      selectedStartable,
      pausable,
    };
  }, [batchItems]);

  const ffmpegReady = useMemo(
    () =>
      Boolean(
        discovery?.engines.some((e) => e.engineId === "ffmpeg" && e.ready)
      ),
    [discovery]
  );

  function handleUrlPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const raw = e.clipboardData.getData("text");
    if (!raw) return;
    if (/[\r\n]/.test(raw)) {
      e.preventDefault();
      const normalized = normalizePastedUrlText(raw);
      const inputEl = e.currentTarget;
      const start = inputEl.selectionStart ?? urlInput.length;
      const end = inputEl.selectionEnd ?? urlInput.length;
      const prefix = urlInput.slice(0, start);
      const suffix = urlInput.slice(end);
      const needsLeadSpace = prefix.length > 0 && !/\s$/.test(prefix);
      const needsTrailSpace = suffix.length > 0 && !/^\s/.test(suffix);
      const combined =
        prefix +
        (needsLeadSpace ? " " : "") +
        normalized +
        (needsTrailSpace ? " " : "") +
        suffix;
      setUrlInput(combined.replace(/\s{2,}/g, " ").trim());
      setError(null);
      setBatchFeedback(null);
    }
  }

  async function handlePasteClipboard() {
    try {
      let raw = "";
      if (tauriAvailable) {
        raw = await invoke<string>("read_clipboard_text");
      }
      if (!raw || !raw.trim()) {
        raw = await navigator.clipboard.readText();
      }
      const normalized = normalizePastedUrlText(raw);
      if (normalized) {
        setUrlInput(normalized);
        setError(null);
        setBatchFeedback(null);
      }
      urlInputRef.current?.focus();
    } catch {
      urlInputRef.current?.focus();
    }
  }

  function handleMoveCollectionToExplore(url: string, titleHint?: string) {
    setUrlInput("");
    setMediaInfo(null);
    setCompleted(null);
    setProgress(null);
    setError(null);
    setBatchFeedback(null);
    handoffToExplore(
      { url, titleHint, autoRun: true },
      () => onNavigate("explore")
    );
  }

  function handleAddToBatch() {
    setError(null);
    const urls = extractUrlsFromText(urlInput);
    if (urls.length === 0) {
      setBatchFeedback(
        "Enter or paste one or more valid http:// or https:// URLs to add to the batch queue."
      );
      urlInputRef.current?.focus();
      return;
    }

    const { addedCount, skippedDuplicates } = addUrlsToBatch(urls);
    setUrlInput("");
    if (addedCount > 0 && skippedDuplicates > 0) {
      setBatchFeedback(
        `Added ${addedCount} item${addedCount === 1 ? "" : "s"} to batch (${skippedDuplicates} duplicate${skippedDuplicates === 1 ? "" : "s"} skipped).`
      );
    } else if (addedCount > 0) {
      setBatchFeedback(
        `Added ${addedCount} item${addedCount === 1 ? "" : "s"} to batch queue.`
      );
    } else {
      setBatchFeedback(
        `All ${skippedDuplicates} URL${skippedDuplicates === 1 ? " is" : "s are"} already in the batch queue.`
      );
    }
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBatchFeedback(null);

    if (extractedInputUrls.length > 1) {
      handleAddToBatch();
      return;
    }

    const targetUrl = singleCandidateUrl;
    if (!isValidHttpUrl(targetUrl)) {
      setError({
        category: "invalid_url",
        engineId: null,
        exitCode: null,
        summary: "Enter a valid http:// or https:// media URL.",
        rawDetail: targetUrl || "Empty URL input.",
        recoverable: true,
      });
      urlInputRef.current?.focus();
      return;
    }

    if (!tauriAvailable) {
      setError({
        category: "missing_dependency",
        engineId: null,
        exitCode: null,
        summary:
          "Browser preview cannot invoke local Rust engines. Launch the desktop app or START_DEV.bat to analyze URLs.",
        rawDetail:
          "window.__TAURI_INTERNALS__ is not present in browser preview.",
        recoverable: true,
      });
      return;
    }

    setInspecting(true);
    setMediaInfo(null);
    setCompleted(null);
    setProgress(null);

    try {
      const info = await invoke<MediaInfo>("inspect_url", { url: targetUrl });
      setMediaInfo(info);
      const nextFormat = getDefaultFormatForMedia(info);
      setSingleFormat(nextFormat);
      setSingleQualityKey(coerceQualityKeyForFormat(nextFormat, "best", info));
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setInspecting(false);
    }
  }

  function handleSingleFormatChange(value: string) {
    const nextFormat = coerceFormatForMedia(value as FormatChoice, mediaInfo);
    setSingleFormat(nextFormat);
    setSingleQualityKey((prev) =>
      coerceQualityKeyForFormat(nextFormat, prev, mediaInfo)
    );
  }

  function handleBulkFormatChange(value: string) {
    const nextFormat = value as FormatChoice;
    setBulkFormat(nextFormat);
    setBulkQualityKey((prev) =>
      coerceQualityKeyForFormat(nextFormat, prev, null)
    );
  }

  async function handleBrowseFolder() {
    if (!tauriAvailable) return;
    try {
      await browseDownloadsDir();
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  async function runDownloadForMedia(
    targetMedia: MediaInfo,
    fmt: FormatChoice,
    qKey: string
  ) {
    if (!tauriAvailable) return;
    if (!downloadsDir.trim()) {
      setError({
        category: "invalid_url",
        engineId: targetMedia.engineId,
        exitCode: null,
        summary: "Select a destination folder before downloading.",
        rawDetail: "downloadsDir is empty.",
        recoverable: true,
      });
      return;
    }

    const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    activeJobIdRef.current = jobId;
    setActiveJobId(jobId);
    setDownloading(true);
    setError(null);
    setCompleted(null);
    setProgress({
      jobId,
      engineId: targetMedia.engineId,
      stage: "queued",
      streamLabel: null,
      downloadedBytes: null,
      totalBytes: null,
      percent: null,
      speedBytesPerSec: null,
      etaSeconds: null,
      message: "Starting engine process...",
    });

    const fields = buildDownloadRequestFields(fmt, qKey, targetMedia);

    const request: DownloadRequest = {
      jobId,
      engineId: targetMedia.engineId,
      sourceUrl: targetMedia.sourceUrl,
      outputDir: downloadsDir,
      formatId: fields.formatId,
      extractAudioOnly: fields.extractAudioOnly,
      audioFormat: fields.audioFormat,
      container: fields.container,
      maxHeight: fields.maxHeight,
      audioQuality: fields.audioQuality,
      includeThumbnail: true,
      includeSubtitles: false,
      playlistItems: null,
    };

    try {
      const result = await invoke<CompletedFile>("start_download", { request });
      setCompleted(result);
      recordCompletedFile(result, targetMedia.thumbnailUrl, targetMedia.sourceUrl);
      onRefreshDiscovery();
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setDownloading(false);
      activeJobIdRef.current = null;
      setActiveJobId(null);
    }
  }

  async function handleQuickDownload() {
    setError(null);
    setBatchFeedback(null);

    if (extractedInputUrls.length > 1) {
      const { addedCount, skippedDuplicates } = addUrlsToBatch(
        extractedInputUrls,
        { autoQueueDownload: true }
      );
      setUrlInput("");
      setBatchFeedback(
        addedCount > 0
          ? `Quick Download started ${addedCount} batch item${addedCount === 1 ? "" : "s"}${
              skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicate skipped)` : ""
            }.`
          : `All ${skippedDuplicates} URLs are already queued.`
      );
      return;
    }

    const targetUrl = singleCandidateUrl;
    if (!isValidHttpUrl(targetUrl)) {
      setError({
        category: "invalid_url",
        engineId: null,
        exitCode: null,
        summary: "Enter a valid http:// or https:// media URL for Quick Download.",
        rawDetail: targetUrl || "Empty URL input.",
        recoverable: true,
      });
      urlInputRef.current?.focus();
      return;
    }

    if (!tauriAvailable) {
      setError({
        category: "missing_dependency",
        engineId: null,
        exitCode: null,
        summary:
          "Browser preview cannot invoke local Rust engines. Launch the desktop app or START_DEV.bat to download.",
        rawDetail: "window.__TAURI_INTERNALS__ is not present in browser preview.",
        recoverable: true,
      });
      return;
    }

    setQuickDownloading(true);
    setInspecting(true);
    setCompleted(null);
    setProgress(null);

    try {
      const info = await invoke<MediaInfo>("inspect_url", { url: targetUrl });
      setMediaInfo(info);

      if (
        info.kind === "playlist" ||
        info.kind === "gallery" ||
        info.items.length > 1
      ) {
        setBatchFeedback(
          "Collection detected — click Move to Explore to choose which items to download."
        );
        return;
      }

      const preferredFormat: FormatChoice =
        info.engineId === "gallery-dl" ||
        (info.kind === "image" && quickSettings.preferBestImageOriginal)
          ? "original"
          : info.kind === "audio"
          ? "audio_only"
          : quickSettings.videoContainer;

      const resolvedFormat = coerceFormatForMedia(preferredFormat, info);
      const resolvedQuality = coerceQualityKeyForFormat(
        resolvedFormat,
        resolvedFormat === "audio_only" ? "320k" : "best",
        info
      );

      setSingleFormat(resolvedFormat);
      setSingleQualityKey(resolvedQuality);
      setInspecting(false);

      await runDownloadForMedia(info, resolvedFormat, resolvedQuality);
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setInspecting(false);
      setQuickDownloading(false);
    }
  }

  async function handleSingleDownload() {
    if (!mediaInfo || !tauriAvailable) return;
    await runDownloadForMedia(mediaInfo, singleFormat, singleQualityKey);
  }

  async function handleCancelSingle() {
    if (!activeJobId || !tauriAvailable) return;
    try {
      await invoke("cancel_download", { jobId: activeJobId });
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  async function handleShowInFolder(targetPath: string) {
    if (!tauriAvailable) return;
    try {
      await invoke("show_in_folder", { path: targetPath });
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  async function handleOpenWithDefaultApp(targetPath: string) {
    if (!tauriAvailable) return;
    try {
      await invoke("open_with_default_app", { path: targetPath });
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  return (
    <div className="home-page">
      {!tauriAvailable && (
        <div className="preview-notice" role="status">
          <span>
            <strong>Browser Visual Preview Mode:</strong> UI layout and themes
            are live, but Rust engine execution requires Tauri (run{" "}
            <code>START_DEV.bat</code> or the desktop app).
          </span>
        </div>
      )}

      {/* Seamless Unboxed Cosmic Blue Astronaut Hero */}
      <section
        className="home-hero-seamless"
        aria-label="Analyze and Download Media"
      >
        <img
          src={heroLight}
          alt=""
          className={`home-hero-bg home-hero-bg-light ${
            resolvedTheme === "light" ? "is-active" : ""
          }`}
          aria-hidden="true"
        />
        <img
          src={heroDark}
          alt=""
          className={`home-hero-bg home-hero-bg-dark ${
            resolvedTheme === "dark" ? "is-active" : ""
          }`}
          aria-hidden="true"
        />
        <div className="home-hero-scrim" aria-hidden="true" />
        <svg
          className="home-hero-organic-bottom"
          viewBox="0 0 1440 110"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0,48 C180,92 360,26 570,54 C760,80 940,34 1140,62 C1270,80 1365,44 1440,56 L1440,110 L0,110 Z" />
        </svg>

        <div className="home-hero-inner-wrap">
          <div className="home-hero-inner">
            <h1 className="home-hero-title">
              What do you want to <span className="accent">download?</span>
            </h1>

            <form
              className="hero-url-form"
              onSubmit={handleAnalyze}
              aria-label="Media URL intake"
            >
              <div className="url-input-shell">
                <Link2
                  size={17}
                  className="url-bar-icon"
                  aria-hidden="true"
                />
                <input
                  ref={urlInputRef}
                  className="url-bar-input"
                  type="text"
                  inputMode="url"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="go"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (error) setError(null);
                  }}
                  onPaste={handleUrlPaste}
                  placeholder="Paste one or more URLs (YouTube, X, Pinterest, Instagram...)"
                  aria-label="Media URL or multi-URL list"
                />

                {urlInput && (
                  <button
                    type="button"
                    className="url-clear-btn"
                    onClick={() => {
                      setUrlInput("");
                      setError(null);
                      setBatchFeedback(null);
                      urlInputRef.current?.focus();
                    }}
                    title="Clear URL"
                    aria-label="Clear URL"
                  >
                    <X size={15} />
                  </button>
                )}

                <button
                  type="button"
                  className="paste-cta-btn"
                  onClick={handlePasteClipboard}
                  title="Paste link(s) from clipboard"
                  aria-label="Paste from clipboard"
                >
                  <Clipboard size={14} />
                  <span>Paste</span>
                </button>
              </div>

              <div className="hero-url-actions">
                <button
                  type="button"
                  className="btn btn-primary hero-primary-cta"
                  onClick={handleQuickDownload}
                  disabled={quickDownloading || inspecting || downloading || !urlInput.trim()}
                  title="Download right away using your Quick Download best quality settings"
                >
                  {quickDownloading ? (
                    <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                  ) : (
                    <Download size={16} aria-hidden="true" />
                  )}
                  <span>
                    {quickDownloading ? "Quick Downloading..." : "Quick Download"}
                  </span>
                </button>

                <button
                  type="button"
                  className="btn hero-batch-cta"
                  onClick={handleAddToBatch}
                  disabled={!urlInput.trim()}
                  title="Add URL(s) to the parallel batch queue below"
                >
                  <ListPlus size={16} />
                  <span>Add to Batch</span>
                </button>

                <button
                  type="submit"
                  className="btn hero-analyze-cta"
                  disabled={inspecting || quickDownloading || downloading || !urlInput.trim()}
                >
                  {inspecting && !quickDownloading ? (
                    <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                  ) : (
                    <ScanSearch size={16} aria-hidden="true" />
                  )}
                  <span>
                    {inspecting && !quickDownloading ? "Analyzing..." : "Analyze"}
                  </span>
                </button>
              </div>
            </form>

            {showExploreHandoff && (
              <div className="collection-handoff-banner" role="region" aria-label="Collection detected">
                <div className="collection-handoff-copy">
                  <Compass
                    size={18}
                    className="collection-handoff-icon"
                    aria-hidden="true"
                  />
                  <div>
                    <strong>Channel, Playlist, Board or Gallery Detected</strong>
                    <span>
                      Browse items, preview thumbnails, and select what to
                      download in Explore.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    handleMoveCollectionToExplore(
                      mediaInfoIsCollection && mediaInfo
                        ? mediaInfo.sourceUrl
                        : singleCandidateUrl,
                      mediaInfoIsCollection && mediaInfo?.title
                        ? mediaInfo.title
                        : undefined
                    )
                  }
                >
                  <Compass size={15} />
                  <span>Move to Explore</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}

            {batchFeedback && (
              <div className="hero-status-note" role="status" aria-live="polite">
                <span>{batchFeedback}</span>
                <button
                  type="button"
                  className="url-clear-btn"
                  onClick={() => setBatchFeedback(null)}
                  aria-label="Dismiss batch status"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="hero-badges-row">
              <span className="hero-pill pill-blue">
                <Zap size={13} aria-hidden="true" />
                <span>{detectedHeroPlatform}</span>
              </span>
              <span className="hero-pill pill-green">
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>
                  {ffmpegReady ? "FFmpeg Mux & Audio Ready" : "Best Quality"}
                </span>
              </span>
              <span className="hero-pill pill-amber">
                <ShieldCheck size={13} aria-hidden="true" />
                <span>Safe &amp; Local Download</span>
              </span>
            </div>

            {error && (
              <div className="error-box" role="alert" style={{ marginTop: 2 }}>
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
          </div>
        </div>
      </section>

      <div className="home-content-band">
        {/* Single-Item Inspection & Linked <ThemedSelect> Download Card */}
        {mediaInfo && (
          <section className="panel media-card" aria-label="Inspected Media">
            <div className="media-card-header">
              <div className="media-badges">
                <span className="badge badge-ok">{mediaInfo.platform}</span>
                <span className="badge">{mediaInfo.engineId}</span>
                <span className="badge">{mediaInfo.kind}</span>
                <span className="badge">
                  {mediaInfo.formats.length} detected streams
                </span>
              </div>
              <button
                type="button"
                className="url-clear-btn"
                onClick={() => {
                  setMediaInfo(null);
                  setCompleted(null);
                  setProgress(null);
                }}
                title="Close inspected media card"
                aria-label="Close inspected media card"
              >
                <X size={15} />
              </button>
            </div>

            <div className="media-card-top">
              <div className="media-thumb-wrap">
                {mediaInfo.thumbnailUrl ? (
                  <img src={mediaInfo.thumbnailUrl} alt={mediaInfo.title} />
                ) : mediaInfo.engineId === "gallery-dl" ? (
                  <ImageIcon size={32} aria-hidden="true" />
                ) : (
                  <Film size={32} aria-hidden="true" />
                )}
                {mediaInfo.durationSeconds != null && (
                  <span className="media-duration-badge">
                    {formatDuration(mediaInfo.durationSeconds)}
                  </span>
                )}
              </div>

              <div className="media-details">
                <h2 className="media-title">{mediaInfo.title}</h2>
                <div className="media-meta-line">
                  {mediaInfo.uploader ? `By ${mediaInfo.uploader} · ` : ""}
                  {mediaInfo.durationSeconds != null
                    ? `Duration: ${formatDuration(mediaInfo.durationSeconds)}`
                    : `Engine: ${mediaInfo.engineId}`}
                </div>

                {mediaInfoIsCollection ? (
                  <div className="collection-handoff-banner">
                    <div className="collection-handoff-copy">
                      <Compass
                        size={18}
                        className="collection-handoff-icon"
                        aria-hidden="true"
                      />
                      <div>
                        <strong>
                          This URL contains{" "}
                          {mediaInfo.items.length > 1
                            ? `${mediaInfo.items.length}+ items`
                            : `a ${mediaInfo.kind}`}
                        </strong>
                        <span>
                          Open it in Explore to browse and download selected
                          items cleanly.
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        handleMoveCollectionToExplore(
                          mediaInfo.sourceUrl,
                          mediaInfo.title
                        )
                      }
                    >
                      <Compass size={15} />
                      <span>Move to Explore</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                ) : (
                  <div className="media-controls">
                    <div className="media-select-grid">
                      <div className="selector-block">
                        <label
                          htmlFor="single-format-select"
                          className="selector-label"
                        >
                          Format / Container
                        </label>
                        <ThemedSelect
                          id="single-format-select"
                          value={singleFormat}
                          options={singleFormatOptions}
                          onChange={handleSingleFormatChange}
                          disabled={downloading}
                          ariaLabel="Format or container"
                          minMenuWidth={220}
                        />
                      </div>

                      <div className="selector-block">
                        <label
                          htmlFor="single-quality-select"
                          className="selector-label"
                        >
                          Quality
                        </label>
                        <ThemedSelect
                          id="single-quality-select"
                          value={singleQualityKey}
                          options={singleQualityOptions}
                          onChange={setSingleQualityKey}
                          disabled={downloading}
                          ariaLabel="Media quality"
                          minMenuWidth={240}
                        />
                      </div>
                    </div>

                    <div className="destination-action-row">
                      <div className="destination-field">
                        <label
                          htmlFor="output-dir-input"
                          className="selector-label"
                        >
                          Save To Folder
                        </label>
                        <div className="destination-input-wrap">
                          <input
                            id="output-dir-input"
                            className="input"
                            type="text"
                            value={downloadsDir}
                            onChange={(e) => setDownloadsDir(e.target.value)}
                            placeholder="Select destination folder..."
                            disabled={downloading}
                          />
                          <button
                            type="button"
                            className="btn"
                            onClick={handleBrowseFolder}
                            disabled={downloading}
                          >
                            <FolderOpen size={15} />
                            <span>Browse</span>
                          </button>
                        </div>
                      </div>

                      <div className="single-action-buttons">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleSingleDownload}
                          disabled={downloading || !downloadsDir.trim()}
                          title="Download and verify with FFprobe"
                        >
                          {downloading ? (
                            <Loader2
                              size={15}
                              className="spin-icon"
                              aria-hidden="true"
                            />
                          ) : (
                            <Download size={15} aria-hidden="true" />
                          )}
                          <span>
                            {downloading ? "Downloading..." : "Download"}
                          </span>
                        </button>

                        {downloading && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={handleCancelSingle}
                          >
                            <X size={15} />
                            <span>Cancel</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {mediaInfo.warnings.length > 0 && (
              <div className="warn-box">
                <strong>Extraction Warnings (Reported by Engine):</strong>
                {mediaInfo.warnings.map((w, idx) => (
                  <div key={idx} className="mono" style={{ marginTop: 3 }}>
                    {w}
                  </div>
                ))}
              </div>
            )}

            {progress && (
              <div>
                <div className="progress-header-line">
                  <span>
                    Stage: <strong>{progress.stage}</strong>
                    {progress.streamLabel ? ` (${progress.streamLabel})` : ""}
                    {progress.message ? ` — ${progress.message}` : ""}
                  </span>
                  <span>
                    {progress.percent != null
                      ? `${progress.percent.toFixed(1)}%`
                      : formatBytes(progress.downloadedBytes)}
                    {progress.totalBytes
                      ? ` / ${formatBytes(progress.totalBytes)}`
                      : ""}
                    {progress.speedBytesPerSec
                      ? ` · ${formatBytes(progress.speedBytesPerSec)}/s`
                      : ""}
                    {progress.etaSeconds != null
                      ? ` · ETA ${progress.etaSeconds}s`
                      : ""}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.min(100, progress.percent ?? 0)}%` }}
                  />
                </div>
              </div>
            )}

            {completed && (
              <div className="completed-card">
                <div className="completed-info">
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <CheckCircle2 size={17} aria-hidden="true" />
                    <strong>
                      Download Verified ({formatBytes(completed.sizeBytes)})
                    </strong>
                  </div>
                  <span className="mono">{completed.filePath}</span>
                  {completed.verified && (
                    <span>
                      FFprobe: {completed.verified.formatName} ·{" "}
                      {completed.verified.durationSeconds?.toFixed(2) ?? "—"}s ·{" "}
                      {completed.verified.streams
                        .map(
                          (s) =>
                            `${s.codecType}: ${s.codecName}${
                              s.width && s.height
                                ? ` ${s.width}×${s.height}`
                                : ""
                            }`
                        )
                        .join(" | ")}
                    </span>
                  )}
                </div>

                <div className="completed-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleOpenWithDefaultApp(completed.filePath)}
                  >
                    <ExternalLink size={15} />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleShowInFolder(completed.filePath)}
                  >
                    <FolderOpen size={15} />
                    <span>Show in Folder</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Compact Real-Time Download Statistics Strip */}
        <section className="home-stats-strip" aria-label="Download Statistics">
          <div className="home-stat-card">
            <div className="home-stat-icon stat-blue" aria-hidden="true">
              <CheckCircle2 size={16} />
            </div>
            <div className="home-stat-copy">
              <strong>{recentDownloads.length}</strong>
              <span>Saved Downloads</span>
            </div>
          </div>

          <div className="home-stat-card">
            <div className="home-stat-icon stat-indigo" aria-hidden="true">
              <HardDrive size={16} />
            </div>
            <div className="home-stat-copy">
              <strong>
                {formatBytes(
                  recentDownloads.reduce(
                    (sum, item) => sum + (item.sizeBytes ?? 0),
                    0
                  )
                )}
              </strong>
              <span>Total Saved Size</span>
            </div>
          </div>

          <div className="home-stat-card">
            <div className="home-stat-icon stat-amber" aria-hidden="true">
              <ListPlus size={16} />
            </div>
            <div className="home-stat-copy">
              <strong>
                {batchItems.length}
                {batchStats.active > 0 ? ` (${batchStats.active} active)` : ""}
              </strong>
              <span>Batch Queue</span>
            </div>
          </div>

          <div className="home-stat-card">
            <div className="home-stat-icon stat-green" aria-hidden="true">
              <BarChart3 size={16} />
            </div>
            <div className="home-stat-copy">
              <strong>
                {recentDownloads.filter((d) => d.mediaKind === "video").length}V ·{" "}
                {recentDownloads.filter((d) => d.mediaKind === "image").length}I ·{" "}
                {recentDownloads.filter((d) => d.mediaKind === "audio").length}A
              </strong>
              <span>Media Breakdown</span>
            </div>
          </div>
        </section>

        {/* Home Bottom Batch Queue Panel (10-20+ Items Usable) */}
        <section className="panel batch-panel" aria-label="Batch Download Queue">
          <div className="section-heading" style={{ marginBottom: 0 }}>
            <h2>
              <ListPlus size={18} aria-hidden="true" />
              <span>Batch Queue</span>
              {batchItems.length > 0 && (
                <span className="badge">
                  {batchItems.length} item{batchItems.length === 1 ? "" : "s"}
                  {batchStats.active > 0 ? ` · ${batchStats.active} active` : ""}
                  {batchStats.completedCount > 0
                    ? ` · ${batchStats.completedCount} done`
                    : ""}
                </span>
              )}
            </h2>

            <div className="batch-header-meta">
              <div
                className="batch-dir-pill"
                title={downloadsDir || "No destination folder selected"}
              >
                <Folder size={13} aria-hidden="true" />
                <span className="batch-dir-path">
                  {downloadsDir || "Select destination folder..."}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleBrowseFolder}
              >
                <FolderOpen size={14} />
                <span>Browse</span>
              </button>
            </div>
          </div>

          <div className="batch-toolbar">
            <div className="batch-toolbar-group">
              <label className="batch-select-all">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  className="batch-checkbox"
                  checked={allSelected}
                  disabled={batchItems.length === 0}
                  onChange={(e) => setAllSelected(e.target.checked)}
                />
                <span>
                  {selectedCount > 0
                    ? `${selectedCount} selected`
                    : "Select All"}
                </span>
              </label>

              <div className="batch-bulk-select">
                <ThemedSelect
                  size="sm"
                  value={bulkFormat}
                  options={bulkFormatOptions}
                  onChange={handleBulkFormatChange}
                  disabled={batchItems.length === 0}
                  ariaLabel="Bulk format for selected items"
                  minMenuWidth={190}
                />
              </div>

              <div className="batch-bulk-quality">
                <ThemedSelect
                  size="sm"
                  value={bulkQualityKey}
                  options={bulkQualityOptions}
                  onChange={setBulkQualityKey}
                  disabled={batchItems.length === 0}
                  ariaLabel="Bulk quality for selected items"
                  minMenuWidth={210}
                />
              </div>

              <button
                type="button"
                className="btn btn-sm"
                disabled={selectedCount === 0}
                onClick={() => applyFormatToSelected(bulkFormat, bulkQualityKey)}
              >
                Apply to Selected
              </button>
            </div>

            <div className="batch-toolbar-group">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={batchStats.selectedStartable === 0}
                onClick={startSelected}
              >
                <Play size={13} />
                <span>Start Selected</span>
              </button>

              <button
                type="button"
                className="btn btn-sm"
                disabled={batchStats.startable === 0}
                onClick={startAll}
              >
                <Download size={13} />
                <span>Start All</span>
              </button>

              <button
                type="button"
                className="btn btn-sm"
                disabled={batchStats.pausable === 0}
                onClick={pauseAll}
              >
                <Pause size={13} />
                <span>Pause All</span>
              </button>

              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={batchStats.active === 0}
                onClick={cancelActive}
              >
                <X size={13} />
                <span>Cancel Active</span>
              </button>

              <button
                type="button"
                className="btn btn-sm"
                disabled={batchStats.clearable === 0}
                onClick={clearCompleted}
              >
                <Trash2 size={13} />
                <span>Clear Completed</span>
              </button>
            </div>
          </div>

          {batchItems.length === 0 ? (
            <div className="empty-state">
              Paste one or more URLs above and click{" "}
              <strong>Add to Batch</strong> to inspect and download items in
              parallel (up to 2 concurrent downloads).
            </div>
          ) : (
            <div
              className="batch-queue-list"
              role="list"
              aria-label="Queued download items"
            >
              {batchItems.map((item) => {
                const statusBadge = getBatchStatusBadge(item);
                const rowFormatOptions: ThemedSelectOption[] = getFormatOptions(
                  item.mediaInfo
                ).map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                  description: opt.description,
                }));
                const rowQualityOptions: ThemedSelectOption[] =
                  getQualityOptionsForFormat(
                    item.formatChoice,
                    item.mediaInfo
                  ).map((opt) => ({
                    value: opt.key,
                    label: opt.label,
                    description: opt.description,
                    badge:
                      opt.sizeBytes != null
                        ? formatBytes(opt.sizeBytes)
                        : undefined,
                  }));

                const selectorsDisabled =
                  item.downloadState === "downloading" ||
                  item.downloadState === "completed" ||
                  item.analysisState === "analyzing";

                const pct =
                  item.downloadState === "completed"
                    ? 100
                    : item.progress?.percent ?? null;

                const showProgress =
                  item.downloadState === "downloading" ||
                  item.downloadState === "paused" ||
                  (item.downloadState === "completed" && item.progress != null);

                const activeError = item.error ?? item.analysisError;

                return (
                  <div
                    key={item.id}
                    role="listitem"
                    className={`batch-item-row ${
                      item.selected ? "is-selected" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="batch-checkbox"
                      checked={item.selected}
                      onChange={() => toggleSelectItem(item.id)}
                      aria-label={`Select ${item.title}`}
                    />

                    <div className="batch-item-thumb">
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt="" />
                      ) : (
                        renderMediaTypeIcon(item)
                      )}
                    </div>

                    <div className="batch-item-main">
                      <div className="batch-item-title-line">
                        <span className="batch-item-title" title={item.title}>
                          {item.title}
                        </span>
                        <span className="badge">{item.platform}</span>
                        {item.durationSeconds != null && (
                          <span className="badge">
                            {formatDuration(item.durationSeconds)}
                          </span>
                        )}
                      </div>

                      {showProgress ? (
                        <div className="batch-item-progress">
                          <div className="batch-item-progress-meta">
                            <span>
                              <span className={statusBadge.className}>
                                {statusBadge.label}
                              </span>{" "}
                              {item.progress?.message
                                ? `· ${item.progress.message}`
                                : ""}
                            </span>
                            <span>
                              {pct != null ? `${pct.toFixed(1)}%` : "Working..."}
                              {item.progress?.speedBytesPerSec
                                ? ` · ${formatBytes(item.progress.speedBytesPerSec)}/s`
                                : ""}
                              {item.progress?.etaSeconds != null
                                ? ` · ETA ${item.progress.etaSeconds}s`
                                : ""}
                            </span>
                          </div>
                          <div className="batch-progress-track">
                            <div
                              className="batch-progress-fill"
                              style={{ width: `${Math.min(100, pct ?? 0)}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="batch-item-subline">
                          <span className={statusBadge.className}>
                            {statusBadge.label}
                          </span>
                          {item.isCollection && (
                            <span className="badge badge-accent">
                              Collection
                            </span>
                          )}
                          <span
                            className="batch-item-url"
                            title={activeError?.summary ?? item.url}
                          >
                            {activeError ? activeError.summary : item.url}
                          </span>
                        </div>
                      )}
                    </div>

                    {item.isCollection ? (
                      <div className="batch-item-collection-note">
                        Channel / playlist / gallery — open in Explore
                      </div>
                    ) : (
                      <div className="batch-item-selectors">
                        <ThemedSelect
                          size="sm"
                          value={item.formatChoice}
                          options={rowFormatOptions}
                          onChange={(val) =>
                            setItemFormat(item.id, val as FormatChoice)
                          }
                          disabled={selectorsDisabled}
                          ariaLabel={`Format for ${item.title}`}
                          minMenuWidth={185}
                        />
                        <ThemedSelect
                          size="sm"
                          value={item.qualityKey}
                          options={rowQualityOptions}
                          onChange={(val) => setItemQuality(item.id, val)}
                          disabled={selectorsDisabled}
                          ariaLabel={`Quality for ${item.title}`}
                          minMenuWidth={210}
                        />
                      </div>
                    )}

                    <div className="batch-item-actions">
                      {item.isCollection ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            const titleHint =
                              item.title !== item.url ? item.title : undefined;
                            removeItem(item.id);
                            handoffToExplore(
                              { url: item.url, titleHint },
                              () => onNavigate("explore")
                            );
                          }}
                        >
                          <Compass size={13} />
                          <span>Move to Explore</span>
                        </button>
                      ) : (
                        <>
                          {item.downloadState === "idle" &&
                            item.analysisState === "error" && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => analyzeItem(item.id)}
                                title="Re-analyze URL"
                              >
                                <RotateCcw size={13} />
                                <span>Analyze</span>
                              </button>
                            )}

                          {item.downloadState === "idle" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => startItem(item.id)}
                              title="Start download"
                            >
                              <Play size={13} />
                              <span>Start</span>
                            </button>
                          )}

                          {(item.downloadState === "queued" ||
                            item.downloadState === "downloading") && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => pauseItem(item.id)}
                                title="Pause download"
                              >
                                <Pause size={13} />
                                <span>Pause</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger btn-icon-sm"
                                onClick={() => cancelItem(item.id)}
                                title="Cancel download"
                                aria-label={`Cancel ${item.title}`}
                              >
                                <X size={13} />
                              </button>
                            </>
                          )}

                          {item.downloadState === "paused" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => resumeItem(item.id)}
                                title="Resume download"
                              >
                                <Play size={13} />
                                <span>Resume</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger btn-icon-sm"
                                onClick={() => cancelItem(item.id)}
                                title="Cancel download"
                                aria-label={`Cancel ${item.title}`}
                              >
                                <X size={13} />
                              </button>
                            </>
                          )}

                          {(item.downloadState === "failed" ||
                            item.downloadState === "cancelled") && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => retryItem(item.id)}
                              title="Retry download"
                            >
                              <RotateCcw size={13} />
                              <span>Retry</span>
                            </button>
                          )}

                          {item.downloadState === "completed" &&
                            item.completedFile && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() =>
                                    handleOpenWithDefaultApp(
                                      item.completedFile!.filePath
                                    )
                                  }
                                  title="Open file"
                                >
                                  <ExternalLink size={13} />
                                  <span>Open</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-icon-sm"
                                  onClick={() =>
                                    handleShowInFolder(
                                      item.completedFile!.filePath
                                    )
                                  }
                                  title="Show in Folder"
                                  aria-label={`Show ${item.title} in folder`}
                                >
                                  <FolderOpen size={13} />
                                </button>
                              </>
                            )}
                        </>
                      )}

                      <button
                        type="button"
                        className="btn btn-sm btn-icon-sm"
                        onClick={() => removeItem(item.id)}
                        title="Remove from queue"
                        aria-label={`Remove ${item.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recently Downloaded (Synced with DownloadQueueProvider) */}
        <section className="panel recent-panel" aria-label="Recently Downloaded">
          <div className="section-heading">
            <h2>
              <Clock size={17} aria-hidden="true" />
              <span>Recently Downloaded</span>
            </h2>
            <button
              type="button"
              className="view-all-btn"
              onClick={() => onNavigate("downloads")}
            >
              <span>View All</span>
              <ArrowRight size={14} />
            </button>
          </div>

          {recentDownloads.length === 0 ? (
            <div className="empty-state">
              No downloads completed yet. Paste a link above and click Analyze
              or Add to Batch to start.
            </div>
          ) : (
            <div className="recent-table-list">
              {recentDownloads.map((item) => (
                <div className="recent-row" key={item.filePath}>
                  <div className="recent-thumb">
                    {item.thumbnailUrl ? (
                      <img src={item.thumbnailUrl} alt="" />
                    ) : item.mediaKind === "image" ? (
                      <ImageIcon size={18} aria-hidden="true" />
                    ) : item.mediaKind === "audio" ? (
                      <Music size={18} aria-hidden="true" />
                    ) : (
                      <Film size={18} aria-hidden="true" />
                    )}
                    {item.verified?.durationSeconds != null && (
                      <span className="recent-thumb-dur">
                        {formatDuration(item.verified.durationSeconds)}
                      </span>
                    )}
                  </div>
                  <div className="recent-main">
                    <strong title={item.fileName}>{item.fileName}</strong>
                    <span>
                      {item.verified
                        ? item.verified.streams
                            .map((s) =>
                              s.width && s.height
                                ? `${s.height}p ${s.codecName}`
                                : s.codecName
                            )
                            .join(" + ")
                        : "Verified media"}
                    </span>
                  </div>
                  <span className="badge badge-ok">
                    {item.extension.toUpperCase()}
                  </span>
                  <span className="recent-size">
                    {formatBytes(item.sizeBytes)}
                  </span>
                  <span
                    className="recent-folder"
                    title={parentFolderPath(item.filePath)}
                  >
                    <Folder size={13} aria-hidden="true" />
                    <span>{parentFolderPath(item.filePath)}</span>
                  </span>
                  <div className="recent-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleOpenWithDefaultApp(item.filePath)}
                      title="Open file"
                    >
                      <ExternalLink size={14} />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => handleShowInFolder(item.filePath)}
                      title="Reveal file in Explorer"
                    >
                      <FolderOpen size={14} />
                      <span>Show in Folder</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
