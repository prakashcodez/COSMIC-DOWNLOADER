import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowRight,
  CheckCircle,
  ClipboardText,
  ClockCounterClockwise,
  DownloadSimple,
  FilmStrip,
  Folder,
  FolderOpen,
  Lightning,
  LinkSimple,
  MusicNotes,
  ShieldCheck,
  Sparkle,
  Warning,
  X,
} from "@phosphor-icons/react";
import heroDark from "../../assets/hero-astronaut-dark.png";
import heroLight from "../../assets/hero-astronaut-light.png";
import { PlatformCards } from "../../components/PlatformCards";
import type { AppRoute } from "../../components/layout/TopBar";
import type { ResolvedTheme } from "../../lib/theme";
import type {
  CompletedFile,
  DownloadProgress,
  DownloadRequest,
  EngineDiscoveryReport,
  EngineError,
  FormatOption,
  MediaInfo,
  StorageReport,
} from "../../types/mediaCore";

const RECENT_STORAGE_KEY = "cosmic_downloader_recent_files";

interface RecentDownloadEntry extends CompletedFile {
  thumbnailUrl?: string | null;
}

function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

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

function loadRecentFiles(): RecentDownloadEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentFiles(items: RecentDownloadEntry[]): void {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage errors
  }
}

interface QualityButtonOption {
  key: string;
  label: string;
  formatId: string | null;
  sizeBytes: number | null;
}

type AudioModeChoice = "video_audio" | "video_only" | "audio_only";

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
  const tauriAvailable = isTauriRuntime();
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState("");
  const [outputDir, setOutputDir] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [audioMode, setAudioMode] = useState<AudioModeChoice>("video_audio");
  const [selectedQualityKey, setSelectedQualityKey] = useState<string>("best");
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "opus" | "flac">("mp3");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [completed, setCompleted] = useState<CompletedFile | null>(null);
  const [recentFiles, setRecentFiles] = useState<RecentDownloadEntry[]>(loadRecentFiles);
  const [error, setError] = useState<EngineError | null>(null);

  useEffect(() => {
    if (!tauriAvailable) return;

    invoke<StorageReport>("get_storage_report")
      .then((st) => {
        if (!outputDir && st.paths.defaultDownloadsDir) {
          setOutputDir(st.paths.defaultDownloadsDir);
        }
      })
      .catch(() => {
        // Ignore initial storage read failure
      });

    const unlistenPromise = listen<DownloadProgress>(
      "cosmic://download-progress",
      (event) => {
        setProgress(event.payload);
      }
    );

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [tauriAvailable]);

  const supportsAudioExtraction = useMemo(() => {
    if (!mediaInfo || !discovery) return false;
    const eng = discovery.engines.find((e) => e.engineId === mediaInfo.engineId);
    const ffmpegReady = discovery.engines.some(
      (e) => e.engineId === "ffmpeg" && e.ready
    );
    return Boolean(eng?.supportsAudioExtraction && ffmpegReady);
  }, [mediaInfo, discovery]);

  const qualityButtons = useMemo<QualityButtonOption[]>(() => {
    if (!mediaInfo) return [];
    const candidates = mediaInfo.formats.filter((f: FormatOption) => {
      if (audioMode === "video_only") {
        return f.kind === "video_only" || f.kind === "video+audio";
      }
      return f.kind === "video+audio" || f.kind === "video_only";
    });

    const byHeight = new Map<number, FormatOption>();
    for (const fmt of candidates) {
      if (!fmt.height) continue;
      const existing = byHeight.get(fmt.height);
      if (!existing) {
        byHeight.set(fmt.height, fmt);
        continue;
      }
      const fmtScore = (fmt.kind === "video+audio" ? 2 : 0) + (fmt.ext === "mp4" ? 1 : 0);
      const exScore =
        (existing.kind === "video+audio" ? 2 : 0) + (existing.ext === "mp4" ? 1 : 0);
      if (fmtScore > exScore) {
        byHeight.set(fmt.height, fmt);
      }
    }

    const sortedHeights = Array.from(byHeight.entries()).sort((a, b) => b[0] - a[0]);
    const buttons: QualityButtonOption[] = [
      {
        key: "best",
        label: "Best",
        formatId: null,
        sizeBytes: null,
      },
    ];

    for (const [height, fmt] of sortedHeights) {
      const label =
        height >= 2160
          ? "4K (2160p)"
          : height >= 1440
          ? "1440p"
          : `${height}p`;
      buttons.push({
        key: String(height),
        label,
        formatId: fmt.formatId,
        sizeBytes: fmt.filesizeBytes,
      });
    }

    return buttons;
  }, [mediaInfo, audioMode]);

  async function handlePasteClipboard() {
    try {
      if (tauriAvailable) {
        const text = await invoke<string>("read_clipboard_text");
        if (text && text.trim()) {
          setUrlInput(text.trim());
          setError(null);
          urlInputRef.current?.focus();
          return;
        }
      }
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrlInput(text.trim());
        setError(null);
      }
    } catch {
      urlInputRef.current?.focus();
    }
  }

  function handleSelectPlatform(hintUrl: string) {
    if (hintUrl && !urlInput.trim()) {
      setUrlInput(hintUrl);
    }
    urlInputRef.current?.focus();
  }

  async function handleAnalyze(e: React.FormEvent) {
    e.preventDefault();
    if (!tauriAvailable) {
      setError({
        category: "missing_dependency",
        engineId: null,
        exitCode: null,
        summary:
          "Browser preview cannot invoke local Rust engines. Launch the desktop app or START_DEV.bat to analyze URLs.",
        rawDetail: "window.__TAURI_INTERNALS__ is not present in browser preview.",
        recoverable: true,
      });
      return;
    }

    setInspecting(true);
    setError(null);
    setMediaInfo(null);
    setCompleted(null);
    setProgress(null);

    try {
      const info = await invoke<MediaInfo>("inspect_url", { url: urlInput });
      setMediaInfo(info);
      setAudioMode(info.kind === "audio" ? "audio_only" : "video_audio");
      setSelectedQualityKey("best");
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setInspecting(false);
    }
  }

  async function handleBrowseFolder() {
    if (!tauriAvailable) return;
    try {
      const picked = await invoke<string | null>("pick_download_folder", {
        defaultDir: outputDir || null,
      });
      if (picked) {
        setOutputDir(picked);
      }
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  async function handleDownload() {
    if (!mediaInfo || !tauriAvailable) return;
    const jobId = `job-${Date.now()}`;
    setActiveJobId(jobId);
    setDownloading(true);
    setError(null);
    setCompleted(null);
    setProgress({
      jobId,
      engineId: mediaInfo.engineId,
      stage: "queued",
      streamLabel: null,
      downloadedBytes: null,
      totalBytes: null,
      percent: null,
      speedBytesPerSec: null,
      etaSeconds: null,
      message: "Starting engine process...",
    });

    const chosenQuality = qualityButtons.find((q) => q.key === selectedQualityKey);
    const chosenFormatId =
      audioMode === "audio_only" ? null : chosenQuality?.formatId ?? null;

    const request: DownloadRequest = {
      jobId,
      engineId: mediaInfo.engineId,
      sourceUrl: mediaInfo.sourceUrl,
      outputDir,
      formatId: chosenFormatId,
      extractAudioOnly: audioMode === "audio_only",
      audioFormat: audioMode === "audio_only" ? audioFormat : null,
      includeThumbnail: true,
      includeSubtitles: false,
      playlistItems: null,
    };

    try {
      const result = await invoke<CompletedFile>("start_download", { request });
      setCompleted(result);
      const entry: RecentDownloadEntry = {
        ...result,
        thumbnailUrl: mediaInfo.thumbnailUrl,
      };
      const updated = [
        entry,
        ...recentFiles.filter((r) => r.filePath !== result.filePath),
      ].slice(0, 8);
      setRecentFiles(updated);
      saveRecentFiles(updated);
      onRefreshDiscovery();
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setDownloading(false);
      setActiveJobId(null);
    }
  }

  async function handleCancel() {
    if (!activeJobId || !tauriAvailable) return;
    try {
      await invoke("cancel_download", { jobId: activeJobId });
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  async function handleOpenFolder(targetPath: string) {
    if (!tauriAvailable) return;
    try {
      await invoke("open_in_explorer", { path: targetPath });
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
      <section className="home-hero-seamless" aria-label="Analyze and Download Media">
        <img
          src={resolvedTheme === "light" ? heroLight : heroDark}
          alt=""
          className="home-hero-bg"
          aria-hidden="true"
        />
        <div className="home-hero-scrim" aria-hidden="true" />

        <div className="home-hero-inner-wrap">
          <div className="home-hero-inner">
            <h1 className="home-hero-title">
              Download <span className="accent">anything.</span>
            </h1>

            <form className="hero-url-form" onSubmit={handleAnalyze}>
              <div className="url-input-shell">
                <LinkSimple
                  size={18}
                  className="url-bar-icon"
                  aria-hidden="true"
                />
                <input
                  ref={urlInputRef}
                  className="url-bar-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Paste a URL (YouTube, Instagram, X, Pinterest, etc.)"
                  aria-label="Media URL"
                  required
                />

                {urlInput && (
                  <button
                    type="button"
                    className="url-clear-btn"
                    onClick={() => {
                      setUrlInput("");
                      setError(null);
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
                  title="Paste link from clipboard"
                  aria-label="Paste from clipboard"
                >
                  <ClipboardText size={15} weight="duotone" />
                  <span>Paste</span>
                </button>
              </div>

              <div className="hero-analyze-row">
                <button
                  type="submit"
                  className="btn btn-primary hero-analyze-btn"
                  disabled={inspecting || downloading || !urlInput.trim()}
                >
                  <Sparkle size={16} weight="fill" />
                  <span>{inspecting ? "Analyzing..." : "Analyze"}</span>
                </button>
              </div>
            </form>

            <div className="hero-badges-row">
              <span className="hero-pill pill-blue">
                <Lightning size={13} weight="fill" />
                <span>
                  {mediaInfo
                    ? `${mediaInfo.platform} · ${mediaInfo.engineId}`
                    : "Auto-detect Platform"}
                </span>
              </span>
              <span className="hero-pill pill-green">
                <CheckCircle size={13} weight="fill" />
                <span>Find Best Quality</span>
              </span>
              <span className="hero-pill pill-amber">
                <ShieldCheck size={13} weight="fill" />
                <span>Safe &amp; Local Download</span>
              </span>
            </div>

            {error && (
              <div className="error-box" role="alert" style={{ marginTop: 2 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Warning size={16} weight="fill" />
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
        {/* Dynamic Inspection & Button-Based Quality Selection Card */}
        {mediaInfo && (
          <section className="panel media-card" aria-label="Inspected Media">
            <div className="media-card-top">
              <div className="media-thumb-wrap">
                {mediaInfo.thumbnailUrl ? (
                  <img src={mediaInfo.thumbnailUrl} alt={mediaInfo.title} />
                ) : (
                  <FilmStrip size={32} />
                )}
                {mediaInfo.durationSeconds != null && (
                  <span className="media-duration-badge">
                    {formatDuration(mediaInfo.durationSeconds)}
                  </span>
                )}
              </div>

              <div className="media-details">
                <div className="media-badges">
                  <span className="badge badge-ok">{mediaInfo.platform}</span>
                  <span className="badge">{mediaInfo.engineId}</span>
                  <span className="badge">{mediaInfo.kind}</span>
                  <span className="badge">
                    {mediaInfo.formats.length} detected streams
                  </span>
                </div>

                <h2 className="media-title">{mediaInfo.title}</h2>
                <div className="media-meta-line">
                  {mediaInfo.uploader ? `By ${mediaInfo.uploader} · ` : ""}
                  Duration: {formatDuration(mediaInfo.durationSeconds)}
                </div>

                <div className="media-controls">
                  {mediaInfo.engineId === "yt-dlp" && (
                    <div className="selector-block">
                      <span className="selector-label">Format &amp; Audio</span>
                      <div
                        className="pill-selector-group"
                        role="group"
                        aria-label="Format and audio selection"
                      >
                        <button
                          type="button"
                          className={`choice-pill ${
                            audioMode === "video_audio" ? "is-selected" : ""
                          }`}
                          onClick={() => setAudioMode("video_audio")}
                          disabled={downloading}
                        >
                          <FilmStrip size={14} />
                          <span>Video + Audio</span>
                        </button>
                        <button
                          type="button"
                          className={`choice-pill ${
                            audioMode === "video_only" ? "is-selected" : ""
                          }`}
                          onClick={() => setAudioMode("video_only")}
                          disabled={downloading}
                        >
                          <span>Video Only (No Audio)</span>
                        </button>
                        <button
                          type="button"
                          className={`choice-pill ${
                            audioMode === "audio_only" ? "is-selected" : ""
                          }`}
                          onClick={() => setAudioMode("audio_only")}
                          disabled={downloading || !supportsAudioExtraction}
                          title={
                            supportsAudioExtraction
                              ? "Extract audio track with FFmpeg"
                              : "Requires FFmpeg"
                          }
                        >
                          <MusicNotes size={14} />
                          <span>Audio Only</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {audioMode === "audio_only" ? (
                    <div className="selector-block">
                      <span className="selector-label">Audio Format</span>
                      <div
                        className="pill-selector-group"
                        role="group"
                        aria-label="Audio format selection"
                      >
                        {(["mp3", "m4a", "opus", "flac"] as const).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            className={`choice-pill ${
                              audioFormat === fmt ? "is-selected" : ""
                            }`}
                            onClick={() => setAudioFormat(fmt)}
                            disabled={downloading}
                          >
                            {fmt.toUpperCase()}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="selector-block">
                      <span className="selector-label">
                        Available Quality (Detected)
                      </span>
                      <div
                        className="pill-selector-group"
                        role="group"
                        aria-label="Available quality selection"
                      >
                        {qualityButtons.map((q) => (
                          <button
                            key={q.key}
                            type="button"
                            className={`choice-pill ${
                              selectedQualityKey === q.key ? "is-selected" : ""
                            }`}
                            onClick={() => setSelectedQualityKey(q.key)}
                            disabled={downloading}
                          >
                            <span>{q.label}</span>
                            {q.sizeBytes != null && (
                              <small>{formatBytes(q.sizeBytes)}</small>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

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
                          value={outputDir}
                          onChange={(e) => setOutputDir(e.target.value)}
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

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ height: 34, padding: "0 18px" }}
                      onClick={handleDownload}
                      disabled={
                        downloading ||
                        !outputDir.trim() ||
                        mediaInfo.engineId !== "yt-dlp"
                      }
                      title={
                        mediaInfo.engineId !== "yt-dlp"
                          ? "gallery-dl downloads arrive in a later phase"
                          : "Download and verify with FFprobe"
                      }
                    >
                      <DownloadSimple size={16} weight="bold" />
                      <span>{downloading ? "Downloading..." : "Download"}</span>
                    </button>

                    {downloading && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={handleCancel}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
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
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    fontSize: 12,
                  }}
                >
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
                    <CheckCircle size={17} weight="fill" />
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
                              s.width && s.height ? ` ${s.width}×${s.height}` : ""
                            }`
                        )
                        .join(" | ")}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn"
                  onClick={() => handleOpenFolder(completed.filePath)}
                >
                  <FolderOpen size={15} />
                  <span>Open Folder</span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* Unified 3D Folder Platform Cards */}
        <PlatformCards onSelectPlatform={handleSelectPlatform} />

        {/* Recently Downloaded (with View All -> Downloads) */}
        <section className="panel recent-panel" aria-label="Recently Downloaded">
          <div className="section-heading">
            <h2>
              <ClockCounterClockwise size={17} weight="duotone" />
              <span>Recently Downloaded</span>
            </h2>
            <button
              type="button"
              className="view-all-btn"
              onClick={() => onNavigate("downloads")}
            >
              <span>View All</span>
              <ArrowRight size={14} weight="bold" />
            </button>
          </div>

          {recentFiles.length === 0 ? (
            <div className="empty-state">
              No downloads completed yet. Paste a link above and click Analyze
              to start.
            </div>
          ) : (
            <div className="recent-table-list">
              {recentFiles.map((item) => (
                <div className="recent-row" key={item.filePath}>
                  <div className="recent-thumb">
                    {item.thumbnailUrl ? (
                      <img src={item.thumbnailUrl} alt="" />
                    ) : (
                      <FilmStrip size={18} />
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
                    <Folder size={13} />
                    <span>{parentFolderPath(item.filePath)}</span>
                  </span>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleOpenFolder(item.filePath)}
                    title="Reveal file in Explorer"
                  >
                    <FolderOpen size={15} />
                    <span>Open</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
