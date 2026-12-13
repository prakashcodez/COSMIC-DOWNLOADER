use cosmic_media_core::types::{DownloadRequest, EngineId};
use tokio::sync::watch;

#[tokio::main(flavor = "current_thread")]
async fn main() {
    println!("=== 1. ENGINE DISCOVERY ===");
    let discovery = cosmic_media_core::discover_engines().await;
    for eng in &discovery.engines {
        println!(
            "{:?} | ownership={:?} | ready={} | version={:?} | size={:?} | path={:?}",
            eng.engine_id,
            eng.ownership,
            eng.ready,
            eng.version,
            eng.binary_size_bytes,
            eng.executable_path
        );
    }
    println!(
        "JS Runtime: available={} ({:?}) | warnings={:?}",
        discovery.js_runtime_available, discovery.js_runtime_name, discovery.warnings
    );

    println!("\n=== 2. STORAGE REPORT ===");
    let storage = cosmic_media_core::get_storage_report().await;
    println!("AppData Root: {}", storage.paths.app_data_root);
    println!("Default Downloads: {}", storage.paths.default_downloads_dir);
    println!(
        "AppOwnedBytes={} | ManagedEngines={} | ExternalEnginesCount={} | AvailableDiskBytes={:?}",
        storage.total_app_owned_bytes,
        storage.managed_engines_bytes,
        storage.external_engines.len(),
        storage.available_disk_bytes
    );

    println!("\n=== 3. INVALID URL & 404 ERROR HANDLING ===");
    let bad_url = cosmic_media_core::inspect_url("ftp://bad-scheme").await;
    println!("Bad scheme result: {:?}", bad_url.err());
    let not_found = cosmic_media_core::inspect_url("https://example.com/nonexistent-media-12345").await;
    println!("404 URL result: {:?}", not_found.err());

    println!("\n=== 4. INSPECT AUTHORIZED TEST VIDEO ===");
    let info = cosmic_media_core::inspect_url("https://www.youtube.com/watch?v=jNQXAC9IVRw")
        .await
        .expect("inspect_url should succeed");
    println!(
        "Platform={} | Title={} | Duration={:?} | Formats={} | Warnings={:?}",
        info.platform,
        info.title,
        info.duration_seconds,
        info.formats.len(),
        info.warnings
    );
    assert!(
        !info.formats.iter().any(|f| f.ext == "mhtml"),
        "Storyboards must be filtered out"
    );

    println!("\n=== 5. DOWNLOAD + FFPROBE VERIFICATION ===");
    let out_dir = std::env::temp_dir().join("cosmic_phase1a_smoke");
    let _ = std::fs::remove_dir_all(&out_dir);
    let (_tx, rx) = watch::channel(false);
    let lowest_video = info
        .formats
        .iter()
        .rev()
        .find(|f| f.height.is_some())
        .map(|f| f.format_id.clone());

    let req = DownloadRequest {
        job_id: "smoke-1".into(),
        engine_id: EngineId::YtDlp,
        source_url: info.source_url.clone(),
        output_dir: out_dir.to_string_lossy().into_owned(),
        format_id: lowest_video,
        extract_audio_only: false,
        audio_format: None,
        include_thumbnail: true,
        include_subtitles: false,
        playlist_items: None,
        ..Default::default()
    };

    let completed = cosmic_media_core::start_download(req, rx, |p| {
        if matches!(
            p.stage,
            cosmic_media_core::types::JobStage::PostProcessing
                | cosmic_media_core::types::JobStage::Verifying
                | cosmic_media_core::types::JobStage::Completed
        ) {
            println!("Progress: {:?} - {:?}", p.stage, p.message);
        }
    })
    .await
    .expect("download should succeed");

    println!(
        "Completed: {} ({} bytes) | Thumbnail={:?} | Verified={:?}",
        completed.file_path, completed.size_bytes, completed.thumbnail_path, completed.verified
    );
    let _ = std::fs::remove_dir_all(&out_dir);
}
