use std::fs;

use cosmic_media_core::engines::yt_dlp::{
    build_download_format_args, filter_and_map_formats, YtDlpFormat,
};
use cosmic_media_core::explore::classify_source_kind;
use cosmic_media_core::types::{DownloadRequest, EngineId, ExploreRequest, ExploreSourceKind};
use url::Url;

#[tokio::test]
async fn scan_downloads_folder_and_move_to_recycle_bin_temp_probe() {
    let tmp_dir = std::env::temp_dir().join(format!(
        "cosmic_challenger_reg_{}",
        std::process::id()
    ));
    let _ = fs::remove_dir_all(&tmp_dir);
    fs::create_dir_all(&tmp_dir).unwrap();

    let mp4_path = tmp_dir.join("probe_clip.mp4");
    let webp_path = tmp_dir.join("probe_clip.webp");
    let zip_path = tmp_dir.join("probe_archive.zip");
    let part_path = tmp_dir.join("probe_incomplete.mp4.part");

    fs::write(&mp4_path, b"dummy-mp4").unwrap();
    fs::write(&webp_path, b"dummy-webp").unwrap();
    fs::write(&zip_path, b"dummy-zip").unwrap();
    fs::write(&part_path, b"dummy-part").unwrap();

    let scan = cosmic_media_core::scan_downloads_folder(tmp_dir.to_string_lossy().into_owned())
        .await
        .expect("scan_downloads_folder should succeed");

    assert_eq!(scan.total_count, 2);
    assert_eq!(scan.counts.all, 2);
    assert_eq!(scan.counts.video, 1);
    assert_eq!(scan.counts.image, 0);
    assert_eq!(scan.counts.audio, 0);
    assert_eq!(scan.counts.archive, 1);
    assert_eq!(scan.counts.other, 0);

    let mp4_item = scan
        .items
        .iter()
        .find(|i| i.file_name == "probe_clip.mp4")
        .expect("probe_clip.mp4 should be present");
    assert_eq!(
        mp4_item.thumbnail_path.as_deref(),
        Some(webp_path.to_string_lossy().as_ref())
    );
    assert!(!scan.items.iter().any(|i| i.file_name == "probe_clip.webp"));
    assert!(!scan.items.iter().any(|i| i.file_name.ends_with(".part")));

    let recycle_res =
        cosmic_media_core::move_to_recycle_bin(zip_path.to_string_lossy().into_owned()).await;
    assert!(recycle_res.is_ok(), "move_to_recycle_bin failed: {recycle_res:?}");
    assert!(!zip_path.exists(), "recycled file should no longer exist on disk");

    let _ = fs::remove_dir_all(&tmp_dir);
}

#[test]
fn filters_all_mhtml_storyboard_formats_and_maps_webm_recode_args() {
    let storyboard_only = vec![
        YtDlpFormat {
            format_id: Some("sb0".into()),
            ext: Some("mhtml".into()),
            format_note: Some("storyboard".into()),
            width: Some(160),
            height: Some(90),
            fps: None,
            vcodec: Some("images".into()),
            acodec: Some("none".into()),
            filesize: None,
            filesize_approx: None,
        },
        YtDlpFormat {
            format_id: Some("sb1".into()),
            ext: Some("mhtml".into()),
            format_note: Some("storyboard".into()),
            width: Some(320),
            height: Some(180),
            fps: None,
            vcodec: None,
            acodec: None,
            filesize: None,
            filesize_approx: None,
        },
    ];
    assert!(filter_and_map_formats(&storyboard_only).is_empty());

    let webm_recode_req = DownloadRequest {
        job_id: "reg-webm".into(),
        engine_id: EngineId::YtDlp,
        source_url: "https://example.com/v".into(),
        output_dir: "C:\\Downloads".into(),
        format_id: None,
        container: Some("webm".into()),
        max_height: Some(1080),
        ..Default::default()
    };
    let args = build_download_format_args(&webm_recode_req).unwrap();
    assert!(args.windows(2).any(|w| w == ["--recode-video", "webm"]));
    assert!(!args.windows(2).any(|w| w == ["--merge-output-format", "webm"]));
}

#[test]
fn classifies_pinterest_and_youtube_source_kinds_at_boundaries() {
    assert_eq!(
        classify_source_kind(
            &Url::parse("https://www.pinterest.com/nasa/").unwrap(),
            Some("pinterest")
        ),
        ExploreSourceKind::Profile
    );
    assert_eq!(
        classify_source_kind(
            &Url::parse("https://www.pinterest.com/nasa/earth/").unwrap(),
            Some("pinterest")
        ),
        ExploreSourceKind::Board
    );
    assert_eq!(
        classify_source_kind(
            &Url::parse("https://www.youtube.com/watch?v=abc&list=PL123").unwrap(),
            Some("YoutubeTab")
        ),
        ExploreSourceKind::Playlist
    );
}

/// Reproduces gallery-dl Wikimedia Commons `count: 1` pagination & title bug.
/// Run with: `cargo test --test challenger_regressions -- --ignored`
#[tokio::test]
#[ignore = "requires live network; reproduces Wikimedia gallery-dl count=1 pagination bug"]
async fn wikimedia_category_explore_preserves_pagination_and_category_title() {
    let res = cosmic_media_core::explore_source(ExploreRequest {
        url: "https://commons.wikimedia.org/wiki/Category:Cats".to_string(),
        page_start: Some(1),
        page_size: Some(3),
        channel_tab: None,
    })
    .await
    .expect("explore_source should succeed for Category:Cats");

    assert_eq!(res.items.len(), 3);
    assert!(
        res.has_more,
        "Category:Cats returned a full page of 3 items and must report has_more=true (got total_count={:?})",
        res.total_count
    );
    assert_ne!(
        res.total_count,
        Some(1),
        "Per-file count=1 from gallery-dl must not overwrite collection total_count"
    );
    assert!(
        res.title.contains("Cats"),
        "Collection title should reflect the category (got {:?})",
        res.title
    );
}
