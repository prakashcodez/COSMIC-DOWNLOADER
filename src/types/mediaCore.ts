/**
 * Cosmic Media Core — Standardized Frontend TypeScript Contracts (Phase 0)
 *
 * These types mirror the Rust structs in `crates/cosmic-media-core` so the
 * React UI remains strictly capability-driven and engine-independent.
 */

export type EngineId = "yt-dlp" | "gallery-dl" | "ffmpeg";

export type MediaKind = "video" | "audio" | "image" | "gallery" | "playlist";

export type JobStage =
  | "queued"
  | "inspecting"
  | "downloading"
  | "post_processing"
  | "completed"
  | "failed"
  | "cancelled";

export type ErrorCategory =
  | "unsupported_url"
  | "not_found"
  | "auth_required"
  | "drm_protected"
  | "network_error"
  | "missing_dependency"
  | "cancelled"
  | "process_failed";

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
  warnings: string[];
}

export interface FormatOption {
  formatId: string;
  label: string;
  ext: string;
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
  formats: FormatOption[];
  items: MediaItemSummary[];
  warnings: string[];
}

export interface DownloadRequest {
  jobId: string;
  engineId: EngineId;
  sourceUrl: string;
  outputDir: string;
  formatId: string | null;
  extractAudioOnly: boolean;
  audioFormat: "mp3" | "m4a" | "opus" | "flac" | null;
  includeThumbnail: boolean;
  includeSubtitles: boolean;
  playlistItems: string | null;
}

export interface DownloadProgress {
  jobId: string;
  engineId: EngineId;
  stage: JobStage;
  streamLabel: string | null;
  downloadedBytes: number | null;
  totalBytes: number | null;
  percent: number | null;
  speedBytesPerSec: number | null;
  etaSeconds: number | null;
  message: string | null;
}

export interface EngineError {
  category: ErrorCategory;
  engineId: EngineId;
  exitCode: number | null;
  summary: string;
  rawDetail: string;
  recoverable: boolean;
}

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
