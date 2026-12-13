use std::fs;
use std::path::{Path, PathBuf};

use crate::types::{
    AppStoragePaths, EngineDiscoveryReport, EngineId, EngineOwnership, EngineStorageEntry,
    StorageReport,
};

pub fn resolve_app_data_root() -> PathBuf {
    #[cfg(windows)]
    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        if !local_app_data.trim().is_empty() {
            return PathBuf::from(local_app_data).join("CosmicDownloader");
        }
    }
    std::env::temp_dir().join("CosmicDownloader")
}

pub fn resolve_default_downloads_dir() -> PathBuf {
    #[cfg(windows)]
    if let Ok(profile) = std::env::var("USERPROFILE") {
        if !profile.trim().is_empty() {
            return PathBuf::from(profile).join("Downloads").join("CosmicDownloader");
        }
    }
    std::env::temp_dir().join("CosmicDownloaderDownloads")
}

pub fn resolve_storage_paths() -> AppStoragePaths {
    let root = resolve_app_data_root();
    AppStoragePaths {
        app_data_root: root.to_string_lossy().into_owned(),
        engines_dir: root.join("engines").to_string_lossy().into_owned(),
        manifests_dir: root.join("manifests").to_string_lossy().into_owned(),
        licenses_dir: root.join("licenses").to_string_lossy().into_owned(),
        temp_dir: root.join("temp").to_string_lossy().into_owned(),
        cache_dir: root.join("cache").to_string_lossy().into_owned(),
        thumbnails_dir: root.join("thumbnails").to_string_lossy().into_owned(),
        logs_dir: root.join("logs").to_string_lossy().into_owned(),
        data_dir: root.join("data").to_string_lossy().into_owned(),
        default_downloads_dir: resolve_default_downloads_dir()
            .to_string_lossy()
            .into_owned(),
    }
}

/// Ensures application-owned directories exist without touching user media or external engines.
pub fn ensure_storage_layout(paths: &AppStoragePaths) -> std::io::Result<()> {
    for dir in [
        &paths.app_data_root,
        &paths.engines_dir,
        &paths.manifests_dir,
        &paths.licenses_dir,
        &paths.temp_dir,
        &paths.cache_dir,
        &paths.thumbnails_dir,
        &paths.logs_dir,
        &paths.data_dir,
    ] {
        fs::create_dir_all(dir)?;
    }
    Ok(())
}

/// Verifies a target path is strictly inside the application-owned root and not a symlink/junction.
pub fn is_safe_app_owned_path(target: &Path, app_root: &Path) -> bool {
    let Ok(canon_root) = fs::canonicalize(app_root) else {
        return false;
    };
    let Ok(meta) = fs::symlink_metadata(target) else {
        return false;
    };
    if meta.file_type().is_symlink() {
        return false;
    }
    let Ok(canon_target) = fs::canonicalize(target) else {
        return false;
    };
    canon_target.starts_with(&canon_root) && canon_target != canon_root
}

/// Computes total file size inside a directory without following symlinks or junctions.
pub fn dir_size_bytes(path: &Path) -> u64 {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return 0;
    };
    if meta.file_type().is_symlink() {
        return 0;
    }
    if meta.is_file() {
        return meta.len();
    }
    let Ok(entries) = fs::read_dir(path) else {
        return 0;
    };
    let mut total: u64 = 0;
    for entry in entries.flatten() {
        total = total.saturating_add(dir_size_bytes(&entry.path()));
    }
    total
}

#[cfg(windows)]
pub fn query_disk_space(path: &Path) -> (Option<u64>, Option<u64>) {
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

    let check_path = if path.exists() {
        path.to_path_buf()
    } else {
        PathBuf::from("C:\\")
    };
    let wide: Vec<u16> = check_path
        .as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let mut avail: u64 = 0;
    let mut total: u64 = 0;
    let mut free: u64 = 0;
    let ok = unsafe {
        GetDiskFreeSpaceExW(wide.as_ptr(), &mut avail, &mut total, &mut free)
    };
    if ok != 0 {
        (Some(avail), Some(total))
    } else {
        (None, None)
    }
}

#[cfg(not(windows))]
pub fn query_disk_space(_path: &Path) -> (Option<u64>, Option<u64>) {
    (None, None)
}

pub fn build_storage_report(discovery: &EngineDiscoveryReport) -> StorageReport {
    let paths = resolve_storage_paths();
    let _ = ensure_storage_layout(&paths);

    let app_executable_bytes = std::env::current_exe()
        .ok()
        .and_then(|p| fs::metadata(p).ok())
        .map(|m| m.len())
        .unwrap_or(0);

    let managed_engines_bytes = dir_size_bytes(Path::new(&paths.engines_dir));
    let runtime_dependencies_bytes = 0;
    let total_engine_storage_bytes = managed_engines_bytes + runtime_dependencies_bytes;
    let cache_bytes =
        dir_size_bytes(Path::new(&paths.cache_dir)) + dir_size_bytes(Path::new(&paths.thumbnails_dir));
    let temp_bytes = dir_size_bytes(Path::new(&paths.temp_dir));
    let database_bytes = dir_size_bytes(Path::new(&paths.data_dir));
    let logs_bytes = dir_size_bytes(Path::new(&paths.logs_dir));

    let total_app_owned_bytes = app_executable_bytes
        + total_engine_storage_bytes
        + cache_bytes
        + temp_bytes
        + database_bytes
        + logs_bytes;

    let external_engines = discovery
        .engines
        .iter()
        .filter(|e| e.ownership == EngineOwnership::External)
        .map(|e| EngineStorageEntry {
            engine_id: e.engine_id,
            ownership: e.ownership,
            path: e.executable_path.clone(),
            size_bytes: e.binary_size_bytes.unwrap_or(0),
        })
        .collect();

    let (available_disk_bytes, total_disk_bytes) =
        query_disk_space(Path::new(&paths.app_data_root));

    let _ = EngineId::YtDlp;

    StorageReport {
        paths,
        app_executable_bytes,
        managed_engines_bytes,
        runtime_dependencies_bytes,
        total_engine_storage_bytes,
        cache_bytes,
        temp_bytes,
        database_bytes,
        logs_bytes,
        total_app_owned_bytes,
        external_engines,
        available_disk_bytes,
        total_disk_bytes,
    }
}
