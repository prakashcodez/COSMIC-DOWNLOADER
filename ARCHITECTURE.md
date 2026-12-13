# Cosmic Downloader — Architecture & Cosmic Media Core (`ARCHITECTURE.md`)

---

## 1. Technology Stack Evaluation

| Layer | Choice | Evaluation & Rationale |
| :--- | :--- | :--- |
| **UI** | React 19 + TypeScript + Vite | Matches Cosmic Cutz's React + Vite stack so design tokens, fonts (`Inter`, `Sora`), and components share a familiar ecosystem. TypeScript enforces strict contract safety with Cosmic Media Core. |
| **Desktop Shell** | Tauri v2 (Rust + WebView2) | Lightweight native Windows binary (~10MB vs ~150MB Electron), uses existing Edge WebView2 (`158.0.4370.61` verified on this machine), and provides safe native child-process spawning without Node/Electron overhead. |
| **Core Engine Layer** | Rust (`cosmic-media-core` crate) | Compiles to a reusable Rust library crate. Can be embedded in Tauri IPC commands today and reused inside **Cosmic Cutz** later (via Rust/Tauri or a lightweight local CLI/IPC bridge). |
| **Media Engines** | Official executables (`yt-dlp`, `gallery-dl`, `ffmpeg`/`ffprobe`, + `node`/`deno` for EJS) | Avoids GPL/AGPL source contamination; engines can be updated independently of the app binary. |
| **Persistence** | SQLite (Phase 3+) | Deferred until download history, queue persistence, and settings storage are needed. Avoids premature schema/ORM complexity in Phase 1–2. |

> **Environment Gap Identified in Phase 0:** `Node v24.14.1`, `npm 11.11.0`, `Git 2.55.0`, `WebView2 158.0.4370.61`, `yt-dlp 2026.10.26`, `gallery-dl 1.32.22`, and `ffmpeg 9.0.1` are present. **`rustc`/`cargo` and Visual Studio C++ Build Tools (MSVC)** are **not yet installed** and are required before compiling Tauri/Rust in Phase 1.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    UI["React + TypeScript UI\n(Capability-Driven Controls)"] <-->|Tauri IPC / Typed Events| Core["Cosmic Media Core\n(Rust Crate: cosmic-media-core)"]
    Core --> Router["Engine Router & Health Check"]
    Router --> YtDlp["YtDlpAdapter\n(yt-dlp.exe + EJS)"]
    Router --> GalleryDl["GalleryDlAdapter\n(gallery-dl.exe)"]
    Router --> Ffmpeg["FfmpegAdapter\n(ffmpeg.exe / ffprobe.exe)"]
    Core -.->|Phase 3+| Sqlite["SQLite Store\n(History & Queue)"]
```

### Key Architectural Principles
1. **Engine Independence:** Each engine (`YtDlpAdapter`, `GalleryDlAdapter`, `FfmpegAdapter`) implements a common `MediaEngine` trait. Adding, updating, or replacing an engine never requires redesigning the React frontend.
2. **Capability-Driven Frontend:** The frontend **never** hardcodes resolutions (e.g. `1080p`, `4K`) or container lists. It renders controls dynamically from `EngineCapabilities` and `MediaInfo.formats`.
3. **Safe Process Execution:** All external binaries are invoked via `tokio::process::Command::new(exe_path).args(&args)` using explicit argument arrays—**never** via `cmd.exe /C` or shell string concatenation. URLs are validated (`http://` or `https://` scheme) before passing to engines, and `stdout` is strictly separated from `stderr` so `WARNING:` lines never corrupt JSON parsing.
4. **Reuse in Cosmic Cutz:** `cosmic-media-core` has zero UI or Tauri-window dependencies. Its pure Rust types and async process runners can be imported directly by Cosmic Cutz (or exposed as a local sidecar) for source intake.

---

## 3. Cosmic Media Core — Standardized Data Contracts

### 3.1 `EngineCapabilities`
Returned per engine (and aggregated on startup) so the UI knows what each installed tool can do:
```typescript
export type EngineId = "yt-dlp" | "gallery-dl" | "ffmpeg";

export interface EngineCapabilities {
  engineId: EngineId;
  available: boolean;
  version: string | null;
  executablePath: string | null;
  supportsVideo: boolean;
  supportsAudioExtraction: boolean;
  supportsPlaylists: boolean;
  supportsGalleries: boolean;
  supportsSubtitles: boolean;
  supportsThumbnails: boolean;
  supportsProgressPercentage: boolean;
  warnings: string[]; // e.g. "No JS runtime configured for YouTube EJS"
}
```

### 3.2 `MediaInfo` & `FormatOption`
Normalized metadata returned by `inspect_url(url)` regardless of whether `yt-dlp` or `gallery-dl` handled it:
```typescript
export type MediaKind = "video" | "audio" | "image" | "gallery" | "playlist";

export interface FormatOption {
  formatId: string;          // Engine-specific ID (e.g. "602+139", "original")
  label: string;             // Human-readable (e.g. "1080p · MP4 (h264 + aac)")
  ext: string;               // "mp4", "webm", "m4a", "jpg", "png"
  kind: "video+audio" | "video_only" | "audio_only" | "image";
  width: number | null;
  height: number | null;
  fps: number | null;
  vcodec: string | null;
  acodec: string | null;
  filesizeBytes: number | null;
  isEstimatedSize: boolean;
}

export interface MediaItemSummary {
  id: string;
  title: string;
  url: string;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

export interface MediaInfo {
  engineId: EngineId;
  sourceUrl: string;
  kind: MediaKind;
  id: string;
  title: string;
  uploader: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  formats: FormatOption[];   // Filtered (excludes storyboards/mhtml)
  items: MediaItemSummary[]; // Populated for playlists / galleries
  warnings: string[];
}
```

### 3.3 `DownloadRequest`
```typescript
export interface DownloadRequest {
  jobId: string;
  engineId: EngineId;
  sourceUrl: string;
  outputDir: string;
  formatId: string | null;       // Null = engine best/default
  extractAudioOnly: boolean;
  audioFormat: "mp3" | "m4a" | "opus" | "flac" | null;
  includeThumbnail: boolean;
  includeSubtitles: boolean;
  playlistItems: string | null;  // e.g. "1-5" or null
}
```

### 3.4 `DownloadProgress`
Emitted over Tauri events as each engine streams progress:
```typescript
export type JobStage =
  | "queued"
  | "inspecting"
  | "downloading"
  | "post_processing"
  | "completed"
  | "failed"
  | "cancelled";

export interface DownloadProgress {
  jobId: string;
  engineId: EngineId;
  stage: JobStage;
  streamLabel: string | null;    // e.g. "video", "audio", "item 2/5"
  downloadedBytes: number | null;
  totalBytes: number | null;     // May be null for HLS/fragmented streams
  percent: number | null;        // 0..100 when totalBytes is known
  speedBytesPerSec: number | null;
  etaSeconds: number | null;
  message: string | null;
}
```

### 3.5 `EngineError`
Structured, user-actionable errors mapped from exit codes and `stderr`:
```typescript
export type ErrorCategory =
  | "unsupported_url"
  | "not_found"
  | "auth_required"
  | "drm_protected"
  | "network_error"
  | "missing_dependency"
  | "cancelled"
  | "process_failed";

export interface EngineError {
  category: ErrorCategory;
  engineId: EngineId;
  exitCode: number | null;
  summary: string;       // Plain-language message for UI
  rawDetail: string;     // Exact stderr/diagnostic snippet
  recoverable: boolean;
}
```

### 3.6 `CompletedFile`
Verified on disk (and optionally inspected via `ffprobe` for video/audio):
```typescript
export interface CompletedFile {
  jobId: string;
  engineId: EngineId;
  filePath: string;
  fileName: string;
  extension: string;
  sizeBytes: number;
  mediaKind: MediaKind;
  thumbnailPath: string | null;
  completedAtIso: string;
}
```
