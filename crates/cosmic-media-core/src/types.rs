use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum EngineId {
    #[serde(rename = "yt-dlp")]
    YtDlp,
    #[serde(rename = "gallery-dl")]
    GalleryDl,
    #[serde(rename = "ffmpeg")]
    Ffmpeg,
    #[serde(rename = "ffprobe")]
    Ffprobe,
    #[serde(rename = "node")]
    Node,
}

impl EngineId {
    pub fn as_str(&self) -> &'static str {
        match self {
            EngineId::YtDlp => "yt-dlp",
            EngineId::GalleryDl => "gallery-dl",
            EngineId::Ffmpeg => "ffmpeg",
            EngineId::Ffprobe => "ffprobe",
            EngineId::Node => "node",
        }
    }

    pub fn executable_name(&self) -> &'static str {
        #[cfg(windows)]
        {
            match self {
                EngineId::YtDlp => "yt-dlp.exe",
                EngineId::GalleryDl => "gallery-dl.exe",
                EngineId::Ffmpeg => "ffmpeg.exe",
                EngineId::Ffprobe => "ffprobe.exe",
                EngineId::Node => "node.exe",
            }
        }
        #[cfg(not(windows))]
        {
            self.as_str()
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum EngineOwnership {
    Managed,
    External,
    Missing,
    Incompatible,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MediaKind {
    Video,
    Audio,
    Image,
    Gallery,
    Playlist,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobStage {
    Queued,
    Inspecting,
    Downloading,
    PostProcessing,
    Verifying,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCategory {
    InvalidUrl,
    UnsupportedUrl,
    NotFound,
    AuthRequired,
    DrmProtected,
    NetworkError,
    MissingDependency,
    VerificationFailed,
    Cancelled,
    ProcessFailed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub engine_id: EngineId,
    pub ownership: EngineOwnership,
    pub ready: bool,
    pub version: Option<String>,
    pub executable_path: Option<String>,
    pub binary_size_bytes: Option<u64>,
    pub supports_video: bool,
    pub supports_audio_extraction: bool,
    pub supports_playlists: bool,
    pub supports_galleries: bool,
    pub supports_subtitles: bool,
    pub supports_thumbnails: bool,
    pub supports_progress_percentage: bool,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineDiscoveryReport {
    pub engines: Vec<EngineStatus>,
    pub js_runtime_available: bool,
    pub js_runtime_name: Option<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum FormatKind {
    #[serde(rename = "video+audio")]
    VideoAudio,
    #[serde(rename = "video_only")]
    VideoOnly,
    #[serde(rename = "audio_only")]
    AudioOnly,
    #[serde(rename = "image")]
    Image,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormatOption {
    pub format_id: String,
    pub label: String,
    pub ext: String,
    pub kind: FormatKind,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<f64>,
    pub vcodec: Option<String>,
    pub acodec: Option<String>,
    pub filesize_bytes: Option<u64>,
    pub is_estimated_size: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaItemSummary {
    pub id: String,
    pub title: String,
    pub url: String,
    pub duration_seconds: Option<f64>,
    pub thumbnail_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    pub engine_id: EngineId,
    pub platform: String,
    pub extractor_key: Option<String>,
    pub source_url: String,
    pub kind: MediaKind,
    pub id: String,
    pub title: String,
    pub uploader: Option<String>,
    pub duration_seconds: Option<f64>,
    pub thumbnail_url: Option<String>,
    pub formats: Vec<FormatOption>,
    pub items: Vec<MediaItemSummary>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRequest {
    pub job_id: String,
    pub engine_id: EngineId,
    pub source_url: String,
    pub output_dir: String,
    pub format_id: Option<String>,
    pub extract_audio_only: bool,
    pub audio_format: Option<String>,
    pub include_thumbnail: bool,
    pub include_subtitles: bool,
    pub playlist_items: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub job_id: String,
    pub engine_id: EngineId,
    pub stage: JobStage,
    pub stream_label: Option<String>,
    pub downloaded_bytes: Option<u64>,
    pub total_bytes: Option<u64>,
    pub percent: Option<f64>,
    pub speed_bytes_per_sec: Option<f64>,
    pub eta_seconds: Option<u64>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineError {
    pub category: ErrorCategory,
    pub engine_id: Option<EngineId>,
    pub exit_code: Option<i32>,
    pub summary: String,
    pub raw_detail: String,
    pub recoverable: bool,
}

impl EngineError {
    pub fn new(
        category: ErrorCategory,
        engine_id: Option<EngineId>,
        exit_code: Option<i32>,
        summary: impl Into<String>,
        raw_detail: impl Into<String>,
        recoverable: bool,
    ) -> Self {
        Self {
            category,
            engine_id,
            exit_code,
            summary: summary.into(),
            raw_detail: raw_detail.into(),
            recoverable,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifiedStreamInfo {
    pub codec_type: String,
    pub codec_name: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub sample_rate: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifiedMediaReport {
    pub format_name: String,
    pub duration_seconds: Option<f64>,
    pub bit_rate: Option<u64>,
    pub streams: Vec<VerifiedStreamInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompletedFile {
    pub job_id: String,
    pub engine_id: EngineId,
    pub file_path: String,
    pub file_name: String,
    pub extension: String,
    pub size_bytes: u64,
    pub media_kind: MediaKind,
    pub thumbnail_path: Option<String>,
    pub verified: Option<VerifiedMediaReport>,
    pub warnings: Vec<String>,
    pub completed_at_iso: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStoragePaths {
    pub app_data_root: String,
    pub engines_dir: String,
    pub manifests_dir: String,
    pub licenses_dir: String,
    pub temp_dir: String,
    pub cache_dir: String,
    pub thumbnails_dir: String,
    pub logs_dir: String,
    pub data_dir: String,
    pub default_downloads_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStorageEntry {
    pub engine_id: EngineId,
    pub ownership: EngineOwnership,
    pub path: Option<String>,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageReport {
    pub paths: AppStoragePaths,
    pub app_executable_bytes: u64,
    pub managed_engines_bytes: u64,
    pub runtime_dependencies_bytes: u64,
    pub total_engine_storage_bytes: u64,
    pub cache_bytes: u64,
    pub temp_bytes: u64,
    pub database_bytes: u64,
    pub logs_bytes: u64,
    pub total_app_owned_bytes: u64,
    pub external_engines: Vec<EngineStorageEntry>,
    pub available_disk_bytes: Option<u64>,
    pub total_disk_bytes: Option<u64>,
}
