import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Download, RefreshCw, Search, X } from "lucide-react";
import {
  ThemedSelect,
  type ThemedSelectOption,
} from "../../components/ui/ThemedSelect";
import type {
  CompletedFile,
  DownloadProgress,
  DownloadRequest,
  EngineDiscoveryReport,
  EngineError,
  MediaInfo,
  StorageReport,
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
      // Fall through to plain-text wrapper
    }
  }
  return {
    category: "process_failed",
    engineId: null,
    exitCode: null,
    summary: typeof err === "string" ? err : "Unexpected command error",
    rawDetail: JSON.stringify(err),
    recoverable: true,
  };
}

interface DiagnosticsPageProps {
  onDiscoveryChange?: (report: EngineDiscoveryReport) => void;
}

export function DiagnosticsPage({ onDiscoveryChange }: DiagnosticsPageProps) {
  const [discovery, setDiscovery] = useState<EngineDiscoveryReport | null>(null);
  const [storage, setStorage] = useState<StorageReport | null>(null);
  const [urlInput, setUrlInput] = useState(
    "https://www.youtube.com/watch?v=jNQXAC9IVRw"
  );
  const [outputDir, setOutputDir] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInfo | null>(null);
  const [selectedFormatId, setSelectedFormatId] = useState<string>("");
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [completed, setCompleted] = useState<CompletedFile | null>(null);
  const [error, setError] = useState<EngineError | null>(null);

  async function refreshEnvironment() {
    try {
      const [eng, st] = await Promise.all([
        invoke<EngineDiscoveryReport>("discover_engines"),
        invoke<StorageReport>("get_storage_report"),
      ]);
      setDiscovery(eng);
      onDiscoveryChange?.(eng);
      setStorage(st);
      if (!outputDir && st.paths.defaultDownloadsDir) {
        setOutputDir(st.paths.defaultDownloadsDir);
      }
    } catch (e) {
      setError(parseInvokeError(e));
    }
  }

  useEffect(() => {
    refreshEnvironment();

    const unlistenPromise = listen<DownloadProgress>(
      "cosmic://download-progress",
      (event) => {
        setProgress(event.payload);
      }
    );

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  async function handleInspect(e: React.FormEvent) {
    e.preventDefault();
    setInspecting(true);
    setError(null);
    setMediaInfo(null);
    setCompleted(null);
    setProgress(null);

    try {
      const info = await invoke<MediaInfo>("inspect_url", { url: urlInput });
      setMediaInfo(info);
      const bestDefault =
        info.formats.find((f) => f.kind === "video+audio") ??
        info.formats.find((f) => f.kind === "video_only") ??
        info.formats[0];
      setSelectedFormatId(bestDefault ? bestDefault.formatId : "");
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setInspecting(false);
    }
  }

  async function handleDownload() {
    if (!mediaInfo) return;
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
      outputDir: outputDir || storage?.paths.defaultDownloadsDir || "",
      formatId: selectedFormatId || null,
      extractAudioOnly: false,
      audioFormat: null,
      includeThumbnail: true,
      includeSubtitles: false,
      playlistItems: null,
    };

    try {
      const result = await invoke<CompletedFile>("start_download", { request });
      setCompleted(result);
      await refreshEnvironment();
    } catch (err) {
      setError(parseInvokeError(err));
    } finally {
      setDownloading(false);
      setActiveJobId(null);
    }
  }

  async function handleCancel() {
    if (!activeJobId) return;
    try {
      await invoke("cancel_download", { jobId: activeJobId });
    } catch (err) {
      setError(parseInvokeError(err));
    }
  }

  const formatOptions = useMemo<ThemedSelectOption[]>(() => {
    const base: ThemedSelectOption[] = [
      { value: "", label: "Engine Best Automatic" },
    ];
    if (!mediaInfo) return base;
    for (const f of mediaInfo.formats) {
      base.push({
        value: f.formatId,
        label: f.label,
        description: `${f.ext.toUpperCase()} · ${f.kind}`,
        badge: f.filesizeBytes ? `~${formatBytes(f.filesizeBytes)}` : undefined,
      });
    }
    return base;
  }, [mediaInfo]);

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <p className="page-eyebrow">Development Diagnostics</p>
          <h1 className="page-title">Phase 1A Technical Harness</h1>
          <p className="page-subtitle">
            Engine discovery, storage isolation, URL inspection, download &amp;
            FFprobe verification.
          </p>
        </div>
        <button type="button" className="btn" onClick={refreshEnvironment}>
          <RefreshCw size={14} />
          <span>Refresh Status</span>
        </button>
      </header>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-header">
            <h2>1. Engine Discovery &amp; Ownership</h2>
            {discovery && (
              <span
                className={`badge ${
                  discovery.jsRuntimeAvailable ? "badge-ok" : "badge-warn"
                }`}
              >
                {discovery.jsRuntimeAvailable
                  ? `JS Runtime: ${discovery.jsRuntimeName}`
                  : "No JS Runtime"}
              </span>
            )}
          </div>
          {!discovery ? (
            <p>Detecting engines...</p>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Engine</th>
                  <th>Ownership</th>
                  <th>Version</th>
                  <th>Size</th>
                  <th>Path</th>
                </tr>
              </thead>
              <tbody>
                {discovery.engines.map((eng) => (
                  <tr key={eng.engineId}>
                    <td>
                      <strong>{eng.engineId}</strong>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          eng.ready
                            ? "badge-ok"
                            : eng.ownership === "missing"
                            ? "badge-err"
                            : "badge-warn"
                        }`}
                      >
                        {eng.ownership}
                      </span>
                    </td>
                    <td>{eng.version ?? "—"}</td>
                    <td>{formatBytes(eng.binarySizeBytes)}</td>
                    <td className="mono">{eng.executablePath ?? "Not found"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {discovery && discovery.warnings.length > 0 && (
            <div className="warn-box">
              {discovery.warnings.map((w, i) => (
                <div key={i}>{w}</div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>2. App-Owned Storage Architecture</h2>
            {storage && (
              <span className="badge badge-ok">
                Free: {formatBytes(storage.availableDiskBytes)}
              </span>
            )}
          </div>
          {!storage ? (
            <p>Inspecting storage paths...</p>
          ) : (
            <div className="kv-grid">
              <span className="kv-key">AppData Root</span>
              <span className="mono">{storage.paths.appDataRoot}</span>
              <span className="kv-key">Managed Engines Dir</span>
              <span className="mono">{storage.paths.enginesDir}</span>
              <span className="kv-key">Default Downloads Dir</span>
              <span className="mono">{storage.paths.defaultDownloadsDir}</span>
              <span className="kv-key">App Executable</span>
              <span>{formatBytes(storage.appExecutableBytes)}</span>
              <span className="kv-key">Managed Engines</span>
              <span>{formatBytes(storage.managedEnginesBytes)}</span>
              <span className="kv-key">Cache / Temp / Logs / DB</span>
              <span>
                {formatBytes(storage.cacheBytes)} /{" "}
                {formatBytes(storage.tempBytes)} /{" "}
                {formatBytes(storage.logsBytes)} /{" "}
                {formatBytes(storage.databaseBytes)}
              </span>
              <span className="kv-key">Total App-Owned</span>
              <strong>{formatBytes(storage.totalAppOwnedBytes)}</strong>
              <span className="kv-key">External Engines (Excluded)</span>
              <span>
                {storage.externalEngines.length} detected (
                {formatBytes(
                  storage.externalEngines.reduce(
                    (acc, e) => acc + e.sizeBytes,
                    0
                  )
                )}
                )
              </span>
            </div>
          )}
        </section>
      </div>

      <section className="panel">
        <div className="panel-header">
          <h2>3. Authorized Media Test (Inspect → Download → FFprobe)</h2>
        </div>

        <form className="url-form" onSubmit={handleInspect}>
          <input
            className="input"
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste an authorized media URL..."
            required
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={inspecting || downloading}
          >
            <Search size={14} />
            <span>{inspecting ? "Inspecting..." : "Analyze URL"}</span>
          </button>
        </form>

        {error && (
          <div className="error-box" role="alert">
            <strong>
              [{error.category}] {error.summary}
            </strong>
            {error.exitCode != null && (
              <span> (exit code: {error.exitCode})</span>
            )}
            <div className="mono" style={{ marginTop: 6 }}>
              {error.rawDetail}
            </div>
          </div>
        )}

        {mediaInfo && (
          <div style={{ marginTop: 14 }}>
            <div className="meta-row">
              {mediaInfo.thumbnailUrl && (
                <img
                  className="meta-thumb"
                  src={mediaInfo.thumbnailUrl}
                  alt={mediaInfo.title}
                />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <span className="badge badge-ok">{mediaInfo.platform}</span>
                  <span className="badge">{mediaInfo.engineId}</span>
                  <span className="badge">{mediaInfo.kind}</span>
                </div>
                <h3 style={{ margin: "6px 0 4px", fontSize: 15 }}>
                  {mediaInfo.title}
                </h3>
                <div style={{ color: "var(--app-text-secondary)", fontSize: 12 }}>
                  Uploader: {mediaInfo.uploader ?? "—"} · Duration:{" "}
                  {mediaInfo.durationSeconds != null
                    ? `${Math.round(mediaInfo.durationSeconds)}s`
                    : "—"}{" "}
                  · Formats (filtered): {mediaInfo.formats.length}
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    marginTop: 12,
                    alignItems: "center",
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ minWidth: 240, maxWidth: 420, flex: "1 1 260px" }}>
                    <ThemedSelect
                      value={selectedFormatId}
                      options={formatOptions}
                      onChange={setSelectedFormatId}
                      disabled={downloading}
                      ariaLabel="Select raw media format"
                    />
                  </div>

                  <input
                    className="input"
                    value={outputDir}
                    onChange={(e) => setOutputDir(e.target.value)}
                    placeholder="Output folder"
                    disabled={downloading}
                    style={{ minWidth: 260 }}
                  />

                  <button
                    className="btn btn-primary"
                    type="button"
                    onClick={handleDownload}
                    disabled={downloading}
                  >
                    <Download size={14} />
                    <span>{downloading ? "Downloading..." : "Download & Verify"}</span>
                  </button>

                  {downloading && (
                    <button
                      className="btn btn-danger"
                      type="button"
                      onClick={handleCancel}
                    >
                      <X size={14} />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {mediaInfo.warnings.length > 0 && (
              <div className="warn-box">
                <strong>Extraction Warnings:</strong>
                {mediaInfo.warnings.map((w, idx) => (
                  <div key={idx} className="mono">
                    {w}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {progress && (
          <div style={{ marginTop: 14 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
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
                {progress.speedBytesPerSec
                  ? ` · ${formatBytes(progress.speedBytesPerSec)}/s`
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
          <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-header" style={{ marginBottom: 8 }}>
              <h2>Verified Completed File (FFprobe)</h2>
              <span className="badge badge-ok">Verified on Disk</span>
            </div>
            <div className="kv-grid">
              <span className="kv-key">File Path</span>
              <span className="mono">{completed.filePath}</span>
              <span className="kv-key">File Size</span>
              <span>{formatBytes(completed.sizeBytes)}</span>
              <span className="kv-key">Thumbnail Saved</span>
              <span className="mono">{completed.thumbnailPath ?? "None"}</span>
              {completed.verified && (
                <>
                  <span className="kv-key">Container / Duration</span>
                  <span>
                    {completed.verified.formatName} ·{" "}
                    {completed.verified.durationSeconds?.toFixed(2) ?? "—"}s ·{" "}
                    {completed.verified.bitRate
                      ? `${Math.round(completed.verified.bitRate / 1000)} kbps`
                      : "—"}
                  </span>
                  <span className="kv-key">Streams</span>
                  <span>
                    {completed.verified.streams
                      .map(
                        (s) =>
                          `${s.codecType}: ${s.codecName}${
                            s.width && s.height ? ` (${s.width}x${s.height})` : ""
                          }`
                      )
                      .join(" | ")}
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
