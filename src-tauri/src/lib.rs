use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;

use cosmic_media_core::types::{
    CompletedFile, DownloadRequest, EngineDiscoveryReport, EngineError, ErrorCategory, MediaInfo,
    StorageReport,
};
use tauri::{AppHandle, Emitter, State};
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
        let mut cmd = Command::new("explorer.exe");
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
async fn pick_download_folder(default_dir: Option<String>) -> Result<Option<String>, EngineError> {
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

    Ok(picked.map(|p| p.to_string_lossy().into_owned()))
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
            pick_download_folder,
            read_clipboard_text
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
