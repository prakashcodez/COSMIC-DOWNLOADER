pub mod discovery;
pub mod downloads_fs;
pub mod engines;
pub mod explore;
pub mod process;
pub mod storage;
pub mod types;

use std::path::PathBuf;
use tokio::sync::watch;

use discovery::{discover_all_engines, require_ready_engine_path};
use engines::gallery_dl::{
    download as gallery_dl_download, inspect_url as inspect_gallery_url, looks_like_gallery_url,
};
use engines::yt_dlp::{download as yt_dlp_download, inspect_url as inspect_yt_dlp_url};
use process::{validate_http_url, validate_output_dir};
use storage::build_storage_report;
use types::{
    CompletedFile, DownloadProgress, DownloadRequest, DownloadsScanResult, EngineDiscoveryReport,
    EngineError, EngineId, ErrorCategory, ExploreRequest, ExploreSourceResult, MediaInfo,
    StorageReport, VerifiedMediaReport,
};

pub async fn discover_engines() -> EngineDiscoveryReport {
    discover_all_engines().await
}

pub async fn get_storage_report() -> StorageReport {
    let discovery = discover_all_engines().await;
    build_storage_report(&discovery)
}

pub async fn inspect_url(url_input: &str) -> Result<MediaInfo, EngineError> {
    let parsed_url = validate_http_url(url_input)?;
    let discovery = discover_all_engines().await;

    let node_exe = require_ready_engine_path(&discovery, EngineId::Node).ok();

    if looks_like_gallery_url(&parsed_url) {
        if let Ok(gallery_exe) = require_ready_engine_path(&discovery, EngineId::GalleryDl) {
            return inspect_gallery_url(&gallery_exe, parsed_url.as_str()).await;
        }
    }

    if let Ok(yt_exe) = require_ready_engine_path(&discovery, EngineId::YtDlp) {
        match inspect_yt_dlp_url(&yt_exe, node_exe.as_deref(), parsed_url.as_str()).await {
            Ok(info) => return Ok(info),
            Err(yt_err) => {
                if let Ok(gallery_exe) = require_ready_engine_path(&discovery, EngineId::GalleryDl) {
                    if let Ok(gallery_info) =
                        inspect_gallery_url(&gallery_exe, parsed_url.as_str()).await
                    {
                        return Ok(gallery_info);
                    }
                }
                return Err(yt_err);
            }
        }
    }

    if let Ok(gallery_exe) = require_ready_engine_path(&discovery, EngineId::GalleryDl) {
        return inspect_gallery_url(&gallery_exe, parsed_url.as_str()).await;
    }

    Err(EngineError::new(
        ErrorCategory::MissingDependency,
        Some(EngineId::YtDlp),
        None,
        "No ready media engine (yt-dlp or gallery-dl) was found.",
        "Both yt-dlp and gallery-dl are missing or not ready.",
        true,
    ))
}

pub async fn start_download<F>(
    request: DownloadRequest,
    cancel_rx: watch::Receiver<bool>,
    on_progress: F,
) -> Result<CompletedFile, EngineError>
where
    F: FnMut(DownloadProgress) + Send,
{
    let validated_url = validate_http_url(&request.source_url)?;
    let output_dir: PathBuf = validate_output_dir(&request.output_dir)?;
    let discovery = discover_all_engines().await;

    let mut clean_request = request;
    clean_request.source_url = validated_url.to_string();

    match clean_request.engine_id {
        EngineId::YtDlp => {
            let yt_exe = require_ready_engine_path(&discovery, EngineId::YtDlp)?;
            let ffmpeg_exe = require_ready_engine_path(&discovery, EngineId::Ffmpeg).ok();
            let ffprobe_exe = require_ready_engine_path(&discovery, EngineId::Ffprobe).ok();
            let node_exe = require_ready_engine_path(&discovery, EngineId::Node).ok();
            yt_dlp_download(
                &yt_exe,
                ffmpeg_exe.as_deref(),
                ffprobe_exe.as_deref(),
                node_exe.as_deref(),
                &clean_request,
                &output_dir,
                cancel_rx,
                on_progress,
            )
            .await
        }
        EngineId::GalleryDl => {
            let gallery_exe = require_ready_engine_path(&discovery, EngineId::GalleryDl)?;
            let ffprobe_exe = require_ready_engine_path(&discovery, EngineId::Ffprobe).ok();
            gallery_dl_download(
                &gallery_exe,
                ffprobe_exe.as_deref(),
                &clean_request,
                &output_dir,
                cancel_rx,
                on_progress,
            )
            .await
        }
        other => Err(EngineError::new(
            ErrorCategory::UnsupportedUrl,
            Some(other),
            None,
            format!("{} cannot be used directly as a primary download engine.", other.as_str()),
            "Invalid primary download engine",
            true,
        )),
    }
}

pub async fn explore_source(request: ExploreRequest) -> Result<ExploreSourceResult, EngineError> {
    explore::explore_source(request).await
}

pub async fn scan_downloads_folder(folder_path: String) -> Result<DownloadsScanResult, EngineError> {
    downloads_fs::scan_downloads_folder(folder_path).await
}

pub async fn probe_media_details(file_path: String) -> Result<VerifiedMediaReport, EngineError> {
    downloads_fs::probe_media_details(file_path).await
}

pub async fn open_with_default_app(path: String) -> Result<(), EngineError> {
    downloads_fs::open_with_default_app(path).await
}

pub async fn move_to_recycle_bin(path: String) -> Result<(), EngineError> {
    downloads_fs::move_to_recycle_bin(path).await
}

pub fn filter_existing_files(paths: Vec<String>) -> Vec<String> {
    downloads_fs::filter_existing_files(paths)
}

pub fn get_available_disk_bytes(path: Option<String>) -> Result<u64, EngineError> {
    let target = path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(storage::resolve_default_downloads_dir);

    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        #[link(name = "kernel32")]
        extern "system" {
            fn GetDiskFreeSpaceExW(
                lpDirectoryName: *const u16,
                lpFreeBytesAvailableToCaller: *mut u64,
                lpTotalNumberOfBytes: *mut u64,
                lpTotalNumberOfFreeBytes: *mut u64,
            ) -> i32;
        }
        let mut check_path = target.as_path();
        while !check_path.exists() {
            match check_path.parent() {
                Some(p) => check_path = p,
                None => break,
            }
        }
        let wide: Vec<u16> = check_path
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut free_to_caller: u64 = 0;
        let mut total_bytes: u64 = 0;
        let mut total_free: u64 = 0;
        let ok = unsafe {
            GetDiskFreeSpaceExW(
                wide.as_ptr(),
                &mut free_to_caller,
                &mut total_bytes,
                &mut total_free,
            )
        };
        if ok != 0 {
            return Ok(free_to_caller);
        }
    }

    Err(EngineError::new(
        ErrorCategory::ProcessFailed,
        None,
        None,
        "Unable to determine available disk space for the target folder.",
        format!("Disk space check failed for {}", target.display()),
        true,
    ))
}

#[cfg(test)]
mod tests {
    use super::process::{classify_stderr_error, validate_http_url};
    use super::storage::is_safe_app_owned_path;
    use super::types::{EngineId, ErrorCategory};

    #[test]
    fn rejects_unsafe_url_schemes() {
        assert!(validate_http_url("file:///C:/Windows/win.ini").is_err());
        assert!(validate_http_url("javascript:alert(1)").is_err());
        assert!(validate_http_url("https://www.youtube.com/watch?v=jNQXAC9IVRw").is_ok());
    }

    #[test]
    fn classifies_404_and_unsupported() {
        let e1 = classify_stderr_error(
            EngineId::YtDlp,
            Some(1),
            "ERROR: [generic] test: HTTP Error 404: Not Found",
        );
        assert_eq!(e1.category, ErrorCategory::NotFound);

        let e2 = classify_stderr_error(
            EngineId::GalleryDl,
            Some(64),
            "[gallery-dl][error] Unsupported URL 'https://example.com'",
        );
        assert_eq!(e2.category, ErrorCategory::UnsupportedUrl);
    }

    #[test]
    fn protects_outside_app_root_paths() {
        let root = std::env::temp_dir().join("cosmic_test_root");
        let child = root.join("cache");
        let _ = std::fs::create_dir_all(&child);
        assert!(is_safe_app_owned_path(&child, &root));
        assert!(!is_safe_app_owned_path(&root, &root));
        assert!(!is_safe_app_owned_path(&std::env::temp_dir(), &root));
        let _ = std::fs::remove_dir_all(&root);
    }
}
