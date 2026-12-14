use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;

use cosmic_media_core::types::{
    CompletedFile, DownloadRequest, DownloadsScanResult, EngineDiscoveryReport, EngineError,
    ErrorCategory, ExploreRequest, ExploreSourceResult, MediaInfo, StorageReport,
    VerifiedMediaReport,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::watch;

struct ActiveDownloads {
    cancel_senders: Mutex<HashMap<String, watch::Sender<bool>>>,
}

#[tauri::command]
async fn discover_engines() -> Result<EngineDiscoveryReport, EngineError> {
    Ok(cosmic_media_core::discover_engines().await)
}

#[tauri::command]
async fn get_storage_report() -> Result<StorageReport, EngineError> {
    Ok(cosmic_media_core::get_storage_report().await)
}

#[tauri::command]
async fn inspect_url(url: String) -> Result<MediaInfo, EngineError> {
    cosmic_media_core::inspect_url(&url).await
}

#[tauri::command]
async fn start_download(
    app: AppHandle,
    state: State<'_, ActiveDownloads>,
    request: DownloadRequest,
) -> Result<CompletedFile, EngineError> {
    let job_id = request.job_id.clone();
    let (tx, rx) = watch::channel(false);

    {
        let mut map = state.cancel_senders.lock().unwrap();
        map.insert(job_id.clone(), tx);
    }

    if !request.output_dir.trim().is_empty() {
        let out_path = PathBuf::from(request.output_dir.trim());
        let _ = app.asset_protocol_scope().allow_directory(&out_path, true);
    }

    let result = cosmic_media_core::start_download(request, rx, |progress| {
        let _ = app.emit("cosmic://download-progress", progress);
    })
    .await;

    {
        let mut map = state.cancel_senders.lock().unwrap();
        map.remove(&job_id);
    }

    result
}

#[tauri::command]
async fn cancel_download(
    state: State<'_, ActiveDownloads>,
    job_id: String,
) -> Result<(), EngineError> {
    let map = state.cancel_senders.lock().unwrap();
    if let Some(sender) = map.get(&job_id) {
        let _ = sender.send(true);
    }
    Ok(())
}

#[tauri::command]
async fn open_in_explorer(path: String) -> Result<(), EngineError> {
    let target = PathBuf::from(path.trim());
    if !target.exists() {
        return Err(EngineError::new(
            ErrorCategory::NotFound,
            None,
            None,
            "The requested file or folder does not exist on disk.",
            format!("Missing path: {}", target.display()),
            true,
        ));
    }

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cmd = Command::new("explorer.exe");
        cmd.creation_flags(0x08000000);
        if target.is_file() {
            cmd.arg("/select,").arg(&target);
        } else {
            cmd.arg(&target);
        }
        cmd.spawn().map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                None,
                None,
                "Unable to open Windows Explorer.",
                format!("Explorer spawn error: {e}"),
                true,
            )
        })?;
    }

    Ok(())
}

#[tauri::command]
async fn pick_download_folder(
    app: AppHandle,
    default_dir: Option<String>,
) -> Result<Option<String>, EngineError> {
    let initial = default_dir
        .map(PathBuf::from)
        .filter(|p| p.is_dir());

    let picked = tokio::task::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new().set_title("Choose Download Folder");
        if let Some(dir) = initial {
            dialog = dialog.set_directory(dir);
        }
        dialog.pick_folder()
    })
    .await
    .map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            None,
            None,
            "Folder picker dialog failed.",
            format!("Join error: {e}"),
            true,
        )
    })?;

    if let Some(ref dir) = picked {
        let _ = app.asset_protocol_scope().allow_directory(dir, true);
    }

    Ok(picked.map(|p| p.to_string_lossy().into_owned()))
}

#[tauri::command]
async fn explore_source(request: ExploreRequest) -> Result<ExploreSourceResult, EngineError> {
    cosmic_media_core::explore_source(request).await
}

#[tauri::command]
async fn scan_downloads_folder(
    app: AppHandle,
    folder_path: String,
) -> Result<DownloadsScanResult, EngineError> {
    let result = cosmic_media_core::scan_downloads_folder(folder_path).await?;
    let dir = PathBuf::from(&result.folder_path);
    let _ = app.asset_protocol_scope().allow_directory(&dir, true);
    Ok(result)
}

#[tauri::command]
async fn probe_media_details(file_path: String) -> Result<VerifiedMediaReport, EngineError> {
    cosmic_media_core::probe_media_details(file_path).await
}

#[tauri::command]
async fn show_in_folder(path: String) -> Result<(), EngineError> {
    open_in_explorer(path).await
}

#[tauri::command]
async fn open_with_default_app(path: String) -> Result<(), EngineError> {
    cosmic_media_core::open_with_default_app(path).await
}

#[tauri::command]
async fn move_to_recycle_bin(path: String) -> Result<(), EngineError> {
    cosmic_media_core::move_to_recycle_bin(path).await
}

#[tauri::command]
async fn filter_existing_files(paths: Vec<String>) -> Vec<String> {
    cosmic_media_core::filter_existing_files(paths)
}

#[tauri::command]
async fn get_available_disk_bytes(path: Option<String>) -> Result<u64, EngineError> {
    cosmic_media_core::get_available_disk_bytes(path)
}

#[tauri::command]
async fn read_clipboard_text() -> Result<String, EngineError> {
    #[cfg(windows)]
    {
        use std::ffi::c_void;
        const CF_UNICODETEXT: u32 = 13;

        #[link(name = "user32")]
        extern "system" {
            fn OpenClipboard(hWndNewOwner: *mut c_void) -> i32;
            fn CloseClipboard() -> i32;
            fn GetClipboardData(uFormat: u32) -> *mut c_void;
        }

        #[link(name = "kernel32")]
        extern "system" {
            fn GlobalLock(hMem: *mut c_void) -> *mut u16;
            fn GlobalUnlock(hMem: *mut c_void) -> i32;
        }

        let text = tokio::task::spawn_blocking(|| unsafe {
            if OpenClipboard(std::ptr::null_mut()) == 0 {
                return String::new();
            }
            let mut result = String::new();
            let handle = GetClipboardData(CF_UNICODETEXT);
            if !handle.is_null() {
                let ptr = GlobalLock(handle);
                if !ptr.is_null() {
                    let mut len = 0usize;
                    while *ptr.add(len) != 0 {
                        len += 1;
                    }
                    let slice = std::slice::from_raw_parts(ptr, len);
                    result = String::from_utf16_lossy(slice);
                    let _ = GlobalUnlock(handle);
                }
            }
            let _ = CloseClipboard();
            result
        })
        .await
        .unwrap_or_default();

        return Ok(text);
    }

    #[cfg(not(windows))]
    {
        Ok(String::new())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let default_dir = cosmic_media_core::storage::resolve_default_downloads_dir();
            let _ = std::fs::create_dir_all(&default_dir);
            let _ = app.asset_protocol_scope().allow_directory(&default_dir, true);
            Ok(())
        })
        .manage(ActiveDownloads {
            cancel_senders: Mutex::new(HashMap::new()),
        })
        .invoke_handler(tauri::generate_handler![
            discover_engines,
            get_storage_report,
            inspect_url,
            start_download,
            cancel_download,
            open_in_explorer,
            show_in_folder,
            pick_download_folder,
            read_clipboard_text,
            explore_source,
            scan_downloads_folder,
            probe_media_details,
            open_with_default_app,
            move_to_recycle_bin,
            filter_existing_files,
            get_available_disk_bytes
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
