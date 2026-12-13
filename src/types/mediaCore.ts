/**
 * Cosmic Media Core — Standardized Frontend TypeScript Contracts (Phase 1A)
 *
 * Mirrors `crates/cosmic-media-core` Rust structs so the frontend stays
 * capability-driven and engine-independent.
 */

export type EngineId = "yt-dlp" | "gallery-dl" | "ffmpeg" | "ffprobe" | "node";

export type EngineOwnership =
  | "managed"
  | "external"
  | "missing"
  | "incompatible";

export type MediaKind = "video" | "audio" | "image" | "gallery" | "playlist";

export type JobStage =
  | "queued"
  | "inspecting"
  | "downloading"
  | "post_processing"
  | "verifying"
  | "completed"
  | "failed"
  | "cancelled";

export type ErrorCategory =
  | "invalid_url"
  | "unsupported_url"
  | "not_found"
  | "auth_required"
  | "drm_protected"
  | "network_error"
  | "missing_dependency"
  | "verification_failed"
  | "cancelled"
  | "process_failed";

export interface EngineStatus {
  engineId: EngineId;
  ownership: EngineOwnership;
  ready: boolean;
  version: string | null;
  executablePath: string | null;
  binarySizeBytes: number | null;
  supportsVideo: boolean;
  supportsAudioExtraction: boolean;
  supportsPlaylists: boolean;
  supportsGalleries: boolean;
  supportsSubtitles: boolean;
  supportsThumbnails: boolean;
  supportsProgressPercentage: boolean;
  warnings: string[];
}

export interface EngineDiscoveryReport {
  engines: EngineStatus[];
  jsRuntimeAvailable: boolean;
  jsRuntimeName: string | null;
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
  platform: string;
  extractorKey: string | null;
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
  engineId: EngineId | null;
  exitCode: number | null;
  summary: string;
  rawDetail: string;
  recoverable: boolean;
}

export interface VerifiedStreamInfo {
  codecType: string;
  codecName: string;
  width: number | null;
  height: number | null;
  sampleRate: string | null;
}

export interface VerifiedMediaReport {
  formatName: string;
  durationSeconds: number | null;
  bitRate: number | null;
  streams: VerifiedStreamInfo[];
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
  verified: VerifiedMediaReport | null;
  warnings: string[];
  completedAtIso: string;
}

export interface AppStoragePaths {
  appDataRoot: string;
  enginesDir: string;
  manifestsDir: string;
  licensesDir: string;
  tempDir: string;
  cacheDir: string;
  thumbnailsDir: string;
  logsDir: string;
  dataDir: string;
  defaultDownloadsDir: string;
}

export interface EngineStorageEntry {
  engineId: EngineId;
  ownership: EngineOwnership;
  path: string | null;
  sizeBytes: number;
}

export interface StorageReport {
  paths: AppStoragePaths;
  appExecutableBytes: number;
  managedEnginesBytes: number;
  runtimeDependenciesBytes: number;
  totalEngineStorageBytes: number;
  cacheBytes: number;
  tempBytes: number;
  databaseBytes: number;
  logsBytes: number;
  totalAppOwnedBytes: number;
  externalEngines: EngineStorageEntry[];
  availableDiskBytes: number | null;
  totalDiskBytes: number | null;
}
