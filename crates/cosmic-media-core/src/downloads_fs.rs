use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use crate::discovery::{discover_all_engines, require_ready_engine_path};
use crate::engines::ffmpeg::verify_media_with_ffprobe;
use crate::storage::resolve_default_downloads_dir;
use crate::types::{
    CategoryCounts, DownloadCategory, DownloadedMediaItem, DownloadsScanResult, EngineError,
    EngineId, ErrorCategory, VerifiedMediaReport,
};

const MAX_SCAN_DEPTH: usize = 2;

pub fn categorize_extension(ext: &str) -> DownloadCategory {
    match ext.trim().trim_start_matches('.').to_lowercase().as_str() {
        "mp4" | "webm" | "mkv" | "mov" | "m4v" | "avi" | "wmv" | "flv" | "ts" => {
            DownloadCategory::Video
        }
        "jpg" | "jpeg" | "png" | "webp" | "gif" | "bmp" | "avif" | "svg" | "tiff" | "ico" => {
            DownloadCategory::Image
        }
        "mp3" | "m4a" | "opus" | "ogg" | "wav" | "flac" | "aac" | "wma" | "alac" => {
            DownloadCategory::Audio
        }
        "zip" | "7z" | "rar" | "tar" | "gz" | "bz2" | "xz" | "zst" => DownloadCategory::Archive,
        _ => DownloadCategory::Other,
    }
}

pub fn is_preview_supported(ext: &str) -> bool {
    matches!(
        ext.trim().trim_start_matches('.').to_lowercase().as_str(),
        "mp4"
            | "webm"
            | "m4v"
            | "mov"
            | "mp3"
            | "m4a"
            | "opus"
            | "ogg"
            | "wav"
            | "flac"
            | "aac"
            | "jpg"
            | "jpeg"
            | "png"
            | "webp"
            | "gif"
            | "bmp"
            | "avif"
            | "svg"
    )
}

fn is_skipped_incomplete_or_system_file(file_name: &str, ext: &str) -> bool {
    let lower_name = file_name.to_lowercase();
    if matches!(
        lower_name.as_str(),
        "desktop.ini" | "thumbs.db" | ".ds_store"
    ) {
        return true;
    }
    let lower_ext = ext.to_lowercase();
    if matches!(
        lower_ext.as_str(),
        "part" | "ytdl" | "tmp" | "crdownload" | "partial"
    ) {
        return true;
    }
    lower_name.contains(".part-") || lower_name.ends_with(".part")
}

fn is_symlink_or_reparse_point(meta: &fs::Metadata) -> bool {
    if meta.file_type().is_symlink() {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
        if (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0 {
            return true;
        }
    }
    false
}

fn system_time_to_ms(res: std::io::Result<std::time::SystemTime>) -> u64 {
    res.ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Debug, Clone)]
struct RawScannedFile {
    path: PathBuf,
    parent: PathBuf,
    stem_lower: String,
    file_name: String,
    extension: String,
    category: DownloadCategory,
    size_bytes: u64,
    modified_at_ms: u64,
    created_at_ms: u64,
}

fn collect_files_bounded(dir: &Path, depth: usize, out: &mut Vec<RawScannedFile>) {
    if depth > MAX_SCAN_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if is_symlink_or_reparse_point(&meta) {
            continue;
        }
        if meta.is_dir() {
            if depth < MAX_SCAN_DEPTH {
                collect_files_bounded(&path, depth + 1, out);
            }
            continue;
        }
        if !meta.is_file() {
            continue;
        }

        let file_name = path
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        if file_name.is_empty() {
            continue;
        }
        let extension = path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();

        if is_skipped_incomplete_or_system_file(&file_name, &extension) {
            continue;
        }

        let stem_lower = path
            .file_stem()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let parent = path.parent().map(Path::to_path_buf).unwrap_or_default();
        let category = categorize_extension(&extension);

        out.push(RawScannedFile {
            path,
            parent,
            stem_lower,
            file_name,
            extension,
            category,
            size_bytes: meta.len(),
            modified_at_ms: system_time_to_ms(meta.modified()),
            created_at_ms: system_time_to_ms(meta.created()),
        });
    }
}

fn sidecar_priority(ext: &str) -> Option<u8> {
    match ext {
        "webp" => Some(0),
        "jpg" => Some(1),
        "jpeg" => Some(2),
        "png" => Some(3),
        "avif" => Some(4),
        _ => None,
    }
}

pub fn scan_downloads_dir_sync(folder_path: &str) -> Result<DownloadsScanResult, EngineError> {
    let target_dir = if folder_path.trim().is_empty() {
        resolve_default_downloads_dir()
    } else {
        let p = PathBuf::from(folder_path.trim());
        if !p.is_absolute() {
            return Err(EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Downloads folder path must be an absolute path.",
                format!("Relative path rejected: {folder_path}"),
                true,
            ));
        }
        p
    };

    fs::create_dir_all(&target_dir).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            None,
            None,
            "Unable to access or create the downloads folder.",
            format!("create_dir_all failed for {}: {e}", target_dir.display()),
            true,
        )
    })?;

    let mut raw_files = Vec::new();
    collect_files_bounded(&target_dir, 0, &mut raw_files);

    // Identify primary Video/Audio keys (parent_dir, stem_lower) for sidecar thumbnail pairing.
    let mut media_keys: HashSet<(PathBuf, String)> = HashSet::new();
    for f in &raw_files {
        if matches!(
            f.category,
            DownloadCategory::Video | DownloadCategory::Audio
        ) && !f.stem_lower.is_empty()
        {
            media_keys.insert((f.parent.clone(), f.stem_lower.clone()));
        }
    }

    // Choose best sidecar image per (parent_dir, stem_lower) and mark all matching sidecar images omitted.
    let mut best_sidecar: HashMap<(PathBuf, String), (u8, PathBuf)> = HashMap::new();
    let mut omitted_sidecar_paths: HashSet<PathBuf> = HashSet::new();

    for f in &raw_files {
        if f.category != DownloadCategory::Image {
            continue;
        }
        let Some(prio) = sidecar_priority(&f.extension) else {
            continue;
        };
        let key = (f.parent.clone(), f.stem_lower.clone());
        if !media_keys.contains(&key) {
            continue;
        }
        omitted_sidecar_paths.insert(f.path.clone());
        match best_sidecar.get(&key) {
            Some((existing_prio, _)) if *existing_prio <= prio => {}
            _ => {
                best_sidecar.insert(key, (prio, f.path.clone()));
            }
        }
    }

    let mut counts = CategoryCounts::default();
    let mut total_size_bytes: u64 = 0;
    let mut items = Vec::new();

    for f in raw_files {
        if omitted_sidecar_paths.contains(&f.path) {
            continue;
        }

        let thumbnail_path = if matches!(
            f.category,
            DownloadCategory::Video | DownloadCategory::Audio
        ) {
            best_sidecar
                .get(&(f.parent.clone(), f.stem_lower.clone()))
                .map(|(_, p)| p.to_string_lossy().into_owned())
        } else {
            None
        };

        counts.all += 1;
        match f.category {
            DownloadCategory::Video => counts.video += 1,
            DownloadCategory::Image => counts.image += 1,
            DownloadCategory::Audio => counts.audio += 1,
            DownloadCategory::Archive => counts.archive += 1,
            DownloadCategory::Other => counts.other += 1,
        }
        total_size_bytes = total_size_bytes.saturating_add(f.size_bytes);

        let file_path = f.path.to_string_lossy().into_owned();
        let preview_supported = is_preview_supported(&f.extension);

        items.push(DownloadedMediaItem {
            id: file_path.clone(),
            file_path,
            file_name: f.file_name,
            extension: f.extension,
            category: f.category,
            size_bytes: f.size_bytes,
            modified_at_ms: f.modified_at_ms,
            created_at_ms: f.created_at_ms,
            thumbnail_path,
            preview_supported,
        });
    }

    items.sort_by(|a, b| {
        b.modified_at_ms
            .cmp(&a.modified_at_ms)
            .then_with(|| a.file_name.to_lowercase().cmp(&b.file_name.to_lowercase()))
    });

    Ok(DownloadsScanResult {
        folder_path: target_dir.to_string_lossy().into_owned(),
        total_count: items.len(),
        total_size_bytes,
        counts,
        items,
    })
}

pub async fn scan_downloads_folder(folder_path: String) -> Result<DownloadsScanResult, EngineError> {
    tokio::task::spawn_blocking(move || scan_downloads_dir_sync(&folder_path))
        .await
        .map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Failed to scan downloads folder.",
                format!("Task join error: {e}"),
                true,
            )
        })?
}

pub async fn probe_media_details(file_path: String) -> Result<VerifiedMediaReport, EngineError> {
    let target = PathBuf::from(file_path.trim());
    if !target.is_file() {
        return Err(EngineError::new(
            ErrorCategory::NotFound,
            Some(EngineId::Ffprobe),
            None,
            "The selected media file could not be found on disk.",
            format!("Missing file: {}", target.display()),
            true,
        ));
    }

    let discovery = discover_all_engines().await;
    let ffprobe_exe = require_ready_engine_path(&discovery, EngineId::Ffprobe)?;
    verify_media_with_ffprobe(&ffprobe_exe, &target).await
}

/// Normalizes a filesystem path for Win32 `SHFileOperationW`:
/// strips `\\?\` extended-length prefixes, normalizes `/` to `\`, and appends double-null UTF-16 termination.
pub fn normalize_win32_recycle_path(path: &Path) -> Vec<u16> {
    let raw = path.to_string_lossy();
    let stripped = if let Some(unc_rest) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{unc_rest}")
    } else if let Some(rest) = raw.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        raw.into_owned()
    };

    let normalized = stripped.replace('/', r"\");
    let mut wide: Vec<u16> = normalized.encode_utf16().collect();
    wide.push(0);
    wide.push(0);
    wide
}

pub async fn open_with_default_app(path_str: String) -> Result<(), EngineError> {
    let target = PathBuf::from(path_str.trim());
    if !target.exists() {
        return Err(EngineError::new(
            ErrorCategory::NotFound,
            None,
            None,
            "The requested file does not exist on disk.",
            format!("Missing path: {}", target.display()),
            true,
        ));
    }

    #[cfg(windows)]
    {
        use std::ffi::c_void;
        use std::os::windows::ffi::OsStrExt;

        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: *mut c_void,
                lpOperation: *const u16,
                lpFile: *const u16,
                lpParameters: *const u16,
                lpDirectory: *const u16,
                nShowCmd: i32,
            ) -> *mut c_void;
        }

        const SW_SHOWNORMAL: i32 = 1;

        let res = tokio::task::spawn_blocking(move || {
            let op: Vec<u16> = "open\0".encode_utf16().collect();
            let file: Vec<u16> = target
                .as_os_str()
                .encode_wide()
                .chain(std::iter::once(0))
                .collect();
            let ret = unsafe {
                ShellExecuteW(
                    std::ptr::null_mut(),
                    op.as_ptr(),
                    file.as_ptr(),
                    std::ptr::null(),
                    std::ptr::null(),
                    SW_SHOWNORMAL,
                )
            };
            ret as isize
        })
        .await
        .map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Failed to launch default application.",
                format!("Task join error: {e}"),
                true,
            )
        })?;

        if res <= 32 {
            return Err(EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                Some(res as i32),
                "Windows could not open this file with a default application.",
                format!("ShellExecuteW returned {res}"),
                true,
            ));
        }
    }

    Ok(())
}

pub async fn move_to_recycle_bin(path_str: String) -> Result<(), EngineError> {
    let target = PathBuf::from(path_str.trim());
    if !target.exists() || !target.is_file() {
        return Err(EngineError::new(
            ErrorCategory::NotFound,
            None,
            None,
            "The file to delete does not exist on disk.",
            format!("Missing or non-file path: {}", target.display()),
            true,
        ));
    }

    #[cfg(windows)]
    {
        use std::ffi::c_void;

        #[repr(C)]
        struct SHFILEOPSTRUCTW {
            hwnd: *mut c_void,
            w_func: u32,
            p_from: *const u16,
            p_to: *const u16,
            f_flags: u16,
            f_any_operations_aborted: i32,
            h_name_mappings: *mut c_void,
            lpsz_progress_title: *const u16,
        }

        #[link(name = "shell32")]
        extern "system" {
            fn SHFileOperationW(lpFileOp: *mut SHFILEOPSTRUCTW) -> i32;
        }

        const FO_DELETE: u32 = 3;
        const FOF_SILENT: u16 = 0x0004;
        const FOF_NOCONFIRMATION: u16 = 0x0010;
        const FOF_ALLOWUNDO: u16 = 0x0040;
        const FOF_NOERRORUI: u16 = 0x0400;

        let (ret, aborted) = tokio::task::spawn_blocking(move || {
            let wide_from = normalize_win32_recycle_path(&target);
            let mut op = SHFILEOPSTRUCTW {
                hwnd: std::ptr::null_mut(),
                w_func: FO_DELETE,
                p_from: wide_from.as_ptr(),
                p_to: std::ptr::null(),
                f_flags: FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_SILENT,
                f_any_operations_aborted: 0,
                h_name_mappings: std::ptr::null_mut(),
                lpsz_progress_title: std::ptr::null(),
            };
            let ret = unsafe { SHFileOperationW(&mut op as *mut SHFILEOPSTRUCTW) };
            (ret, op.f_any_operations_aborted)
        })
        .await
        .map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Failed to move file to the Recycle Bin.",
                format!("Task join error: {e}"),
                true,
            )
        })?;

        if ret != 0 || aborted != 0 {
            return Err(EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                Some(ret),
                "Windows could not move the file to the Recycle Bin. It may still be open in another viewer.",
                format!("SHFileOperationW returned {ret}, aborted={aborted}"),
                true,
            ));
        }
    }

    #[cfg(not(windows))]
    {
        fs::remove_file(&target).map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Unable to remove file.",
                format!("remove_file failed: {e}"),
                true,
            )
        })?;
    }

    Ok(())
}

pub fn filter_existing_files(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| {
            let trimmed = p.trim();
            !trimmed.is_empty() && Path::new(trimmed).is_file()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn categorizes_extensions_and_preview_support() {
        assert_eq!(categorize_extension("mp4"), DownloadCategory::Video);
        assert_eq!(categorize_extension("WEBP"), DownloadCategory::Image);
        assert_eq!(categorize_extension("opus"), DownloadCategory::Audio);
        assert_eq!(categorize_extension("zip"), DownloadCategory::Archive);
        assert_eq!(categorize_extension("pdf"), DownloadCategory::Other);

        assert!(is_preview_supported("mp4"));
        assert!(is_preview_supported("webm"));
        assert!(is_preview_supported("mp3"));
        assert!(is_preview_supported("png"));
        assert!(!is_preview_supported("mkv"));
        assert!(!is_preview_supported("zip"));
    }

    #[test]
    fn scans_folder_pairs_sidecars_and_skips_incomplete_files() {
        let root = std::env::temp_dir().join(format!(
            "cosmic_downloads_fs_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join("sub")).unwrap();

        fs::write(root.join("clip.mp4"), b"video-bytes").unwrap();
        fs::write(root.join("clip.webp"), b"thumb-bytes").unwrap();
        fs::write(root.join("photo.png"), b"img-bytes").unwrap();
        fs::write(root.join("song.mp3"), b"audio-bytes").unwrap();
        fs::write(root.join("bundle.zip"), b"zip-bytes").unwrap();
        fs::write(root.join("notes.txt"), b"other-bytes").unwrap();
        fs::write(root.join("incomplete.mp4.part"), b"partial").unwrap();
        fs::write(root.join("pending.ytdl"), b"ytdl").unwrap();
        fs::write(root.join("sub").join("nested.webm"), b"nested").unwrap();

        let scan = scan_downloads_dir_sync(&root.to_string_lossy()).unwrap();

        // clip.webp should be paired onto clip.mp4 and omitted from standalone items; .part & .ytdl skipped
        assert_eq!(scan.total_count, 6);
        assert_eq!(scan.counts.all, 6);
        assert_eq!(scan.counts.video, 2);
        assert_eq!(scan.counts.image, 1);
        assert_eq!(scan.counts.audio, 1);
        assert_eq!(scan.counts.archive, 1);
        assert_eq!(scan.counts.other, 1);

        let clip = scan.items.iter().find(|i| i.file_name == "clip.mp4").unwrap();
        assert_eq!(
            clip.thumbnail_path.as_deref(),
            Some(root.join("clip.webp").to_string_lossy().as_ref())
        );
        assert!(clip.preview_supported);
        assert!(!scan.items.iter().any(|i| i.file_name == "clip.webp"));
        assert!(!scan.items.iter().any(|i| i.file_name.ends_with(".part")));
        assert!(!scan.items.iter().any(|i| i.file_name.ends_with(".ytdl")));

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn normalizes_win32_recycle_paths_with_double_null() {
        let extended = PathBuf::from(r"\\?\C:\Users\COSMIC\Downloads/clip.mp4");
        let wide = normalize_win32_recycle_path(&extended);
        assert!(wide.ends_with(&[0, 0]));
        let text = String::from_utf16_lossy(&wide[..wide.len() - 2]);
        assert_eq!(text, r"C:\Users\COSMIC\Downloads\clip.mp4");

        let unc = PathBuf::from(r"\\?\UNC\server\share\file.png");
        let wide_unc = normalize_win32_recycle_path(&unc);
        assert!(wide_unc.ends_with(&[0, 0]));
        let text_unc = String::from_utf16_lossy(&wide_unc[..wide_unc.len() - 2]);
        assert_eq!(text_unc, r"\\server\share\file.png");
    }
}
