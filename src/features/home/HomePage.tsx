import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  CheckCircle,
  ClipboardText,
  DownloadSimple,
  FilmStrip,
  FolderOpen,
  LinkSimple,
  MagnifyingGlass,
  Sparkle,
  Warning,
  X,
} from "@phosphor-icons/react";
import heroDark from "../../assets/hero-astronaut-dark.png";
import heroLight from "../../assets/hero-astronaut-light.png";
import type { ResolvedTheme } from "../../lib/theme";
import type {
  CompletedFile,
  DownloadProgress,
  DownloadRequest,
  EngineDiscoveryReport,
  EngineError,
  MediaInfo,
  StorageReport,
} from "../../types/mediaCore";

const RECENT_STORAGE_KEY = "cosmic_downloader_recent_files";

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

function loadRecentFiles(): CompletedFile[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentFiles(items: CompletedFile[]): void {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(items.slice(0, 8)));
  } catch {
    // Ignore storage errors
  }
}

interface HomePageProps {
  resolvedTheme: ResolvedTheme;
  discovery: EngineDiscoveryReport | null;
  onRefreshDiscovery: () => void;
}

export function HomePage({
  resolvedTheme,
  discovery,
  onRefreshDiscovery,
}: HomePageProps) {
  const tauriAvailable = isTauriRuntime();
  const [urlInput, setUrlInput] = useState("");
  const [outputDir, setOutputDir] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [downloadMode, setDownloadMode] = useState<"video" | "audio">("video");
  const [selectedFormatId, setSelectedFormatId] = useState("");
  const [audioFormat, setAudioFormat] = useState<"mp3" | "m4a" | "opus" | "flac">("mp3");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [completed, setCompleted] = useState<CompletedFile | null>(null);
  const [recentFiles, setRecentFiles] = useState<CompletedFile[]>(loadRecentFiles);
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

  const videoFormats = useMemo(() => {
    if (!mediaInfo) return [];
    return mediaInfo.formats.filter((f) => f.kind !== "audio_only");
  }, [mediaInfo]);

  const supportsAudioExtraction = useMemo(() => {
    if (!mediaInfo || !discovery) return false;
    const eng = discovery.engines.find((e) => e.engineId === mediaInfo.engineId);
    const ffmpegReady = discovery.engines.some(
      (e) => e.engineId === "ffmpeg" && e.ready
    );
    return Boolean(eng?.supportsAudioExtraction && ffmpegReady);
  }, [mediaInfo, discovery]);

  async function handlePasteClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) {
        setUrlInput(text.trim());
      }
    } catch {
      // Clipboard API may require focus/permission in browser preview
    }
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
      setDownloadMode(info.kind === "audio" ? "audio" : "video");
      const firstVideo =
        info.formats.find((f) => f.kind === "video+audio") ??
        info.formats.find((f) => f.kind === "video_only") ??
        info.formats[0];
      setSelectedFormatId(firstVideo ? firstVideo.formatId : "");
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

    const request: DownloadRequest = {
      jobId,
      engineId: mediaInfo.engineId,
      sourceUrl: mediaInfo.sourceUrl,
      outputDir,
      formatId:
        downloadMode === "audio" ? null : selectedFormatId || null,
      extractAudioOnly: downloadMode === "audio",
      audioFormat: downloadMode === "audio" ? audioFormat : null,
      includeThumbnail: true,
      includeSubtitles: false,
      playlistItems: null,
    };

    try {
      const result = await invoke<CompletedFile>("start_download", { request });
      setCompleted(result);
      const updated = [
        result,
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

  const keyEngines = ["yt-dlp", "gallery-dl", "ffmpeg"] as const;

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

      {/* Compact Astronaut Hero */}
      <section className="home-hero" aria-label="Overview">
        <div className="home-hero-copy">
          <p className="home-hero-eyebrow">Cosmic Downloader · Local-First</p>
          <h1 className="home-hero-title">
            Download Media from <span className="accent">Anywhere.</span>
          </h1>
          <p className="home-hero-subtitle">
            Paste any authorized link to auto-detect the platform, inspect real
            available qualities, and save verified media locally.
          </p>

          <div className="home-hero-engines">
            {keyEngines.map((id) => {
              const found = discovery?.engines.find((e) => e.engineId === id);
              const ready = Boolean(found?.ready);
              return (
                <span
                  key={id}
                  className={`hero-engine-chip ${
                    ready ? "is-ready" : "is-missing"
                  }`}
                >
                  <span className="hero-engine-dot" aria-hidden="true" />
                  <span>
                    {id}{" "}
                    {found?.version
                      ? `(${found.version.split("-")[0]})`
                      : ready
                      ? "(ready)"
                      : "(checking)"}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        <div className="home-hero-art" aria-hidden="true">
          <img
            src={resolvedTheme === "light" ? heroLight : heroDark}
            alt=""
          />
        </div>
      </section>

      {/* Prominent Universal URL Input */}
      <section className="url-bar-panel" aria-label="Analyze Media URL">
        <form className="url-bar-form" onSubmit={handleAnalyze}>
          <LinkSimple size={18} className="url-bar-icon" aria-hidden="true" />
          <input
            className="url-bar-input"
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste a YouTube, Wikimedia, Instagram, X, or media link..."
            aria-label="Media URL"
            required
          />

          {urlInput ? (
            <button
              type="button"
              className="url-bar-icon-action"
              onClick={() => {
                setUrlInput("");
                setError(null);
              }}
              title="Clear URL"
              aria-label="Clear URL"
            >
              <X size={15} />
            </button>
          ) : (
            <button
              type="button"
              className="url-bar-icon-action"
              onClick={handlePasteClipboard}
              title="Paste from clipboard"
              aria-label="Paste from clipboard"
            >
              <ClipboardText size={16} />
            </button>
          )}

          <span
            className={`url-bar-chip ${mediaInfo ? "is-detected" : ""}`}
            title="Platform is detected automatically upon analysis"
          >
            <Sparkle size={12} weight="fill" />
            <span>
              {mediaInfo
                ? `${mediaInfo.platform} · ${mediaInfo.engineId}`
                : "Auto-detect"}
            </span>
          </span>

          <button
            type="submit"
            className="btn btn-primary url-bar-submit"
            disabled={inspecting || downloading || !urlInput.trim()}
          >
            <MagnifyingGlass size={15} weight="bold" />
            <span>{inspecting ? "Analyzing..." : "Analyze"}</span>
          </button>
        </form>

        <div className="url-bar-hint">
          <span>
            Supports authorized public media via local engines. DRM and private
            bypassing are not supported.
          </span>
          <span className="url-bar-quick">
            Test link:
            <button
              type="button"
              className="link-btn"
              onClick={() =>
                setUrlInput("https://www.youtube.com/watch?v=jNQXAC9IVRw")
              }
            >
              Public YouTube Sample (19s)
            </button>
          </span>
        </div>

        {error && (
          <div className="error-box" role="alert">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Warning size={16} weight="fill" />
              <strong>
                [{error.category}] {error.summary}
              </strong>
              {error.exitCode != null && <span>(exit {error.exitCode})</span>}
            </div>
            {error.rawDetail && (
              <div className="mono" style={{ marginTop: 6 }}>
                {error.rawDetail}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Real Media Inspection, Quality Selection & Download */}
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
                  {mediaInfo.formats.length} verified format
                  {mediaInfo.formats.length === 1 ? "" : "s"}
                </span>
              </div>

              <h2 className="media-title">{mediaInfo.title}</h2>
              <div className="media-meta-line">
                {mediaInfo.uploader ? `By ${mediaInfo.uploader} · ` : ""}
                Duration: {formatDuration(mediaInfo.durationSeconds)}
              </div>

              <div className="media-controls">
                <div className="controls-row">
                  {mediaInfo.engineId === "yt-dlp" && (
                    <div className="field-group">
                      <label>Mode</label>
                      <div className="mode-toggle" role="group" aria-label="Download mode">
                        <button
                          type="button"
                          className={downloadMode === "video" ? "is-active" : ""}
                          onClick={() => setDownloadMode("video")}
                          disabled={downloading}
                        >
                          Video
                        </button>
                        <button
                          type="button"
                          className={downloadMode === "audio" ? "is-active" : ""}
                          onClick={() => setDownloadMode("audio")}
                          disabled={downloading || !supportsAudioExtraction}
                          title={
                            supportsAudioExtraction
                              ? "Extract audio track with FFmpeg"
                              : "Requires FFmpeg"
                          }
                        >
                          Audio Only
                        </button>
                      </div>
                    </div>
                  )}

                  {downloadMode === "video" ? (
                    <div className="field-group" style={{ flex: "1 1 260px" }}>
                      <label htmlFor="quality-select">
                        Available Quality &amp; Format
                      </label>
                      <select
                        id="quality-select"
                        className="select"
                        value={selectedFormatId}
                        onChange={(e) => setSelectedFormatId(e.target.value)}
                        disabled={downloading}
                      >
                        <option value="">Engine Best Available</option>
                        {videoFormats.map((f) => (
                          <option key={f.formatId} value={f.formatId}>
                            {f.label}
                            {f.filesizeBytes
                              ? ` (${f.isEstimatedSize ? "~" : ""}${formatBytes(
                                  f.filesizeBytes
                                )})`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="field-group" style={{ minWidth: 160 }}>
                      <label htmlFor="audio-format-select">Audio Format</label>
                      <select
                        id="audio-format-select"
                        className="select"
                        value={audioFormat}
                        onChange={(e) =>
                          setAudioFormat(
                            e.target.value as "mp3" | "m4a" | "opus" | "flac"
                          )
                        }
                        disabled={downloading}
                      >
                        <option value="mp3">MP3 (FFmpeg)</option>
                        <option value="m4a">M4A (AAC)</option>
                        <option value="opus">Opus</option>
                        <option value="flac">FLAC (Lossless)</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="controls-row">
                  <div className="field-group" style={{ flex: "1 1 300px" }}>
                    <label htmlFor="output-dir-input">Save To Folder</label>
                    <div className="destination-row">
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

      {/* Lower Summary: Real Session Downloads + Live Engine Status */}
      <div className="home-lower-grid">
        <section className="panel">
          <div className="panel-header">
            <h2>Recent Downloads</h2>
            <span className="badge">{recentFiles.length}</span>
          </div>

          {recentFiles.length === 0 ? (
            <div className="empty-state">
              No downloads completed in this session yet. Analyze an authorized
              link above to inspect real formats and download.
            </div>
          ) : (
            <div className="recent-list">
              {recentFiles.map((item) => (
                <div className="recent-item" key={item.filePath}>
                  <div className="recent-item-meta">
                    <strong title={item.fileName}>{item.fileName}</strong>
                    <span>
                      {item.extension.toUpperCase()} ·{" "}
                      {formatBytes(item.sizeBytes)} ·{" "}
                      {item.verified
                        ? item.verified.streams
                            .map((s) =>
                              s.width && s.height
                                ? `${s.height}p ${s.codecName}`
                                : s.codecName
                            )
                            .join(" + ")
                        : "Saved"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleOpenFolder(item.filePath)}
                  >
                    <FolderOpen size={14} />
                    <span>Open</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>Local Engines</h2>
            <button
              type="button"
              className="link-btn"
              onClick={onRefreshDiscovery}
              disabled={!tauriAvailable}
            >
              Recheck
            </button>
          </div>

          {!discovery ? (
            <div className="empty-state">
              {tauriAvailable
                ? "Checking local engines..."
                : "Engine detection runs inside the Tauri desktop app."}
            </div>
          ) : (
            <div className="engine-list">
              {discovery.engines.map((eng) => (
                <div className="engine-row" key={eng.engineId}>
                  <div className="engine-row-left">
                    <strong>{eng.engineId}</strong>
                    <span>
                      {eng.version ?? "Not found"} · {eng.ownership}
                    </span>
                  </div>
                  <span
                    className={`badge ${
                      eng.ready
                        ? "badge-ok"
                        : eng.ownership === "missing"
                        ? "badge-err"
                        : "badge-warn"
                    }`}
                  >
                    {eng.ready ? "Ready" : eng.ownership}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
