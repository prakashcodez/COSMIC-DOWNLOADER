use std::path::Path;

use serde::Deserialize;
use url::Url;

use crate::discovery::{discover_all_engines, require_ready_engine_path};
use crate::engines::gallery_dl::{looks_like_gallery_url, parse_gallery_dl_json};
use crate::process::{classify_stderr_error, run_command_captured, validate_http_url};
use crate::types::{
    EngineError, EngineId, ErrorCategory, ExploreItem, ExploreRequest, ExploreSourceKind,
    ExploreSourceResult, MediaKind,
};

#[derive(Debug, Deserialize)]
pub(crate) struct YtDlpThumbnail {
    url: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(crate) struct YtDlpExploreEntry {
    #[serde(rename = "_type")]
    entry_type: Option<String>,
    id: Option<String>,
    title: Option<String>,
    url: Option<String>,
    webpage_url: Option<String>,
    ie_key: Option<String>,
    extractor_key: Option<String>,
    duration: Option<f64>,
    thumbnail: Option<String>,
    #[serde(default)]
    thumbnails: Vec<YtDlpThumbnail>,
    uploader: Option<String>,
    channel: Option<String>,
    upload_date: Option<String>,
    view_count: Option<u64>,
    ext: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(crate) struct YtDlpExploreJson {
    #[serde(rename = "_type")]
    media_type: Option<String>,
    id: Option<String>,
    url: Option<String>,
    webpage_url: Option<String>,
    title: Option<String>,
    uploader: Option<String>,
    channel: Option<String>,
    description: Option<String>,
    thumbnail: Option<String>,
    #[serde(default)]
    thumbnails: Vec<YtDlpThumbnail>,
    duration: Option<f64>,
    upload_date: Option<String>,
    view_count: Option<u64>,
    ext: Option<String>,
    extractor_key: Option<String>,
    extractor: Option<String>,
    playlist_count: Option<u32>,
    #[serde(default)]
    entries: Vec<YtDlpExploreEntry>,
}

pub trait ExploreExtractor {
    fn adapter_name(&self) -> &'static str;
}

pub struct YtDlpExploreAdapter;

impl ExploreExtractor for YtDlpExploreAdapter {
    fn adapter_name(&self) -> &'static str {
        "yt-dlp"
    }
}

pub struct GalleryDlExploreAdapter;

impl ExploreExtractor for GalleryDlExploreAdapter {
    fn adapter_name(&self) -> &'static str {
        "gallery-dl"
    }
}

pub enum ExploreAdapter {
    YtDlp(YtDlpExploreAdapter),
    GalleryDl(GalleryDlExploreAdapter),
}

impl ExploreAdapter {
    pub fn name(&self) -> &'static str {
        match self {
            ExploreAdapter::YtDlp(a) => a.adapter_name(),
            ExploreAdapter::GalleryDl(a) => a.adapter_name(),
        }
    }
}

pub fn classify_source_kind(url: &Url, extractor_key: Option<&str>) -> ExploreSourceKind {
    let path = url.path().to_lowercase();
    let query = url.query().unwrap_or("").to_lowercase();
    let host = url.host_str().unwrap_or("").to_lowercase();
    let ext_lower = extractor_key.unwrap_or("").to_lowercase();

    if host.contains("pinterest.") {
        let segments: Vec<&str> = path.split('/').filter(|s| !s.is_empty()).collect();
        if segments.len() >= 2 && segments[0] != "pin" {
            return ExploreSourceKind::Board;
        }
        if segments.len() == 1 && segments[0] != "pin" {
            return ExploreSourceKind::Profile;
        }
    }

    if path.contains("/board") || ext_lower.contains("board") {
        return ExploreSourceKind::Board;
    }

    if query.contains("list=") || path.contains("/playlist") || ext_lower.contains("playlist") {
        return ExploreSourceKind::Playlist;
    }

    if path.starts_with("/@")
        || path.contains("/channel/")
        || path.contains("/c/")
        || path.contains("/user/")
        || ext_lower.contains("channel")
        || ext_lower.contains("youtubetab")
    {
        return ExploreSourceKind::Channel;
    }

    if ext_lower.contains("profile") || ext_lower.contains("user") {
        return ExploreSourceKind::Profile;
    }

    if ext_lower.contains("gallery")
        || ext_lower.contains("wikimedia")
        || ext_lower.contains("deviantart")
        || ext_lower.contains("pixiv")
        || ext_lower.contains("danbooru")
        || path.contains("/gallery/")
    {
        return ExploreSourceKind::Gallery;
    }

    ExploreSourceKind::Collection
}

pub(crate) fn is_potential_youtube_channel_root(url: &Url) -> bool {
    let host = url.host_str().unwrap_or("").to_lowercase();
    if !host.contains("youtube.com") {
        return false;
    }
    let path = url.path().trim_end_matches('/').to_lowercase();
    if path.is_empty() || path == "/" {
        return false;
    }
    let tab_suffixes = [
        "/videos",
        "/shorts",
        "/streams",
        "/playlists",
        "/posts",
        "/live",
        "/releases",
        "/podcasts",
        "/featured",
        "/community",
        "/about",
    ];
    if tab_suffixes.iter().any(|s| path.ends_with(s)) {
        return false;
    }
    if url.query().unwrap_or("").to_lowercase().contains("list=") {
        return false;
    }
    path.starts_with("/@")
        || path.starts_with("/channel/")
        || path.starts_with("/c/")
        || path.starts_with("/user/")
}

pub(crate) fn resolve_youtube_channel_tab_url(url: &Url, channel_tab: Option<&str>) -> Option<String> {
    let tab = channel_tab?.trim().to_lowercase();
    if !matches!(tab.as_str(), "videos" | "shorts" | "streams" | "playlists" | "posts") {
        return None;
    }
    let host = url.host_str().unwrap_or("").to_lowercase();
    if !host.contains("youtube.com") {
        return None;
    }
    if url.query().unwrap_or("").to_lowercase().contains("list=") {
        return None;
    }
    let raw_path = url.path().trim_end_matches('/');
    let lower_path = raw_path.to_lowercase();
    let is_channel_path = lower_path.starts_with("/@")
        || lower_path.starts_with("/channel/")
        || lower_path.starts_with("/c/")
        || lower_path.starts_with("/user/");
    if !is_channel_path {
        return None;
    }

    let tab_suffixes = [
        "/videos",
        "/shorts",
        "/streams",
        "/playlists",
        "/posts",
        "/live",
        "/releases",
        "/podcasts",
        "/featured",
        "/community",
        "/about",
    ];

    let mut base_path = raw_path.to_string();
    for suffix in tab_suffixes {
        if base_path.to_lowercase().ends_with(suffix) {
            let cut_len = base_path.len().saturating_sub(suffix.len());
            base_path.truncate(cut_len);
            break;
        }
    }
    if base_path.is_empty() || base_path == "/" {
        return None;
    }

    let mut next_url = url.clone();
    next_url.set_path(&format!("{base_path}/{tab}"));
    next_url.set_query(None);
    Some(next_url.into())
}

pub(crate) fn select_channel_videos_tab_url(parsed: &YtDlpExploreJson) -> Option<String> {
    if parsed.entries.is_empty() {
        return None;
    }
    let all_nested_playlists = parsed
        .entries
        .iter()
        .all(|e| e.entry_type.as_deref() == Some("playlist"));
    if !all_nested_playlists {
        return None;
    }

    let pick_url = |e: &YtDlpExploreEntry| -> Option<String> {
        e.webpage_url
            .as_deref()
            .or(e.url.as_deref())
            .map(str::trim)
            .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
            .map(ToString::to_string)
    };

    if let Some(videos_tab) = parsed.entries.iter().find(|e| {
        let title_match = e
            .title
            .as_deref()
            .map(|t| t.to_lowercase().contains("videos"))
            .unwrap_or(false);
        let url_match = pick_url(e)
            .map(|u| u.to_lowercase().ends_with("/videos"))
            .unwrap_or(false);
        title_match || url_match
    }) {
        if let Some(u) = pick_url(videos_tab) {
            return Some(u);
        }
    }

    parsed.entries.iter().find_map(pick_url)
}

fn is_youtube_extractor(extractor_key: Option<&str>) -> bool {
    extractor_key
        .map(|k| k.to_lowercase().contains("youtube"))
        .unwrap_or(false)
}

fn format_upload_date(raw: Option<String>) -> Option<String> {
    let s = raw?.trim().to_string();
    if s.len() == 8 && s.bytes().all(|b| b.is_ascii_digit()) {
        Some(format!("{}-{}-{}", &s[0..4], &s[4..6], &s[6..8]))
    } else if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

pub(crate) fn resolve_yt_dlp_entry_url(
    entry: &YtDlpExploreEntry,
    top_extractor_key: Option<&str>,
) -> Option<String> {
    if let Some(wp) = entry
        .webpage_url
        .as_deref()
        .map(str::trim)
        .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
    {
        return Some(wp.to_string());
    }

    if let Some(u) = entry
        .url
        .as_deref()
        .map(str::trim)
        .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
    {
        return Some(u.to_string());
    }

    let extractor = entry
        .ie_key
        .as_deref()
        .or(entry.extractor_key.as_deref())
        .or(top_extractor_key);

    if is_youtube_extractor(extractor) {
        let bare = entry
            .url
            .as_deref()
            .or(entry.id.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.contains("://") && !s.contains('/'));
        if let Some(id) = bare {
            return Some(format!("https://www.youtube.com/watch?v={id}"));
        }
    }

    None
}

pub(crate) fn map_yt_dlp_explore_json(
    parsed: YtDlpExploreJson,
    source_url: &str,
    resolved_source_url: &str,
    parsed_resolved_url: &Url,
    page_start: u32,
    page_size: u32,
    warnings: Vec<String>,
) -> ExploreSourceResult {
    let extractor_key = parsed.extractor_key.or(parsed.extractor);
    let platform = extractor_key
        .as_deref()
        .unwrap_or("generic")
        .to_string();
    let top_uploader = parsed.uploader.or(parsed.channel);
    let top_thumb = parsed
        .thumbnail
        .or_else(|| parsed.thumbnails.into_iter().rev().find_map(|t| t.url));
    let total_count = parsed.playlist_count;

    let mut items = Vec::new();
    for (idx, entry) in parsed.entries.into_iter().enumerate() {
        let Some(item_url) = resolve_yt_dlp_entry_url(&entry, extractor_key.as_deref()) else {
            continue;
        };
        let id = entry
            .id
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| format!("item-{}", page_start + idx as u32));
        let thumb = entry
            .thumbnail
            .or_else(|| entry.thumbnails.into_iter().rev().find_map(|t| t.url));
        let media_kind = if entry.entry_type.as_deref() == Some("playlist") {
            MediaKind::Playlist
        } else {
            MediaKind::Video
        };

        items.push(ExploreItem {
            id,
            index: page_start + idx as u32,
            title: entry
                .title
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "Untitled item".into()),
            url: item_url,
            post_url: None,
            media_kind,
            engine_id: EngineId::YtDlp,
            duration_seconds: entry.duration,
            thumbnail_url: thumb,
            uploader: entry
                .uploader
                .or(entry.channel)
                .or_else(|| top_uploader.clone()),
            published_at: format_upload_date(entry.upload_date),
            view_count: entry.view_count,
            ext: entry.ext,
        });
    }

    // Fallback when user pastes a single video / Reel directly in Explore (yt-dlp returns _type: "video", entries: [])
    if items.is_empty() && page_start == 1 && parsed.media_type.as_deref() != Some("playlist") {
        let single_url = parsed
            .webpage_url
            .as_deref()
            .or(parsed.url.as_deref())
            .map(str::trim)
            .filter(|u| u.starts_with("http://") || u.starts_with("https://"))
            .unwrap_or(source_url);
        if parsed.id.is_some() || parsed.title.is_some() || parsed.duration.is_some() {
            items.push(ExploreItem {
                id: parsed
                    .id
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "single-item".into()),
                index: 1,
                title: parsed
                    .title
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "Single Media Item".into()),
                url: single_url.to_string(),
                post_url: None,
                media_kind: MediaKind::Video,
                engine_id: EngineId::YtDlp,
                duration_seconds: parsed.duration,
                thumbnail_url: top_thumb.clone(),
                uploader: top_uploader.clone(),
                published_at: format_upload_date(parsed.upload_date.clone()),
                view_count: parsed.view_count,
                ext: parsed.ext.clone(),
            });
        }
    }

    let page_end = page_start.saturating_add(page_size).saturating_sub(1);
    let has_more = total_count
        .map(|total| total > page_end)
        .unwrap_or_else(|| items.len() >= page_size as usize);

    let source_kind = classify_source_kind(parsed_resolved_url, extractor_key.as_deref());

    ExploreSourceResult {
        source_url: source_url.to_string(),
        resolved_source_url: resolved_source_url.to_string(),
        source_kind,
        platform,
        extractor_key,
        engine_id: EngineId::YtDlp,
        title: parsed
            .title
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "Untitled Collection".into()),
        uploader: top_uploader,
        description: parsed.description,
        thumbnail_url: top_thumb,
        total_count,
        page_start,
        page_size,
        has_more,
        items,
        warnings,
    }
}

async fn run_yt_dlp_flat_playlist(
    yt_dlp_exe: &Path,
    node_exe: Option<&Path>,
    url: &str,
    start: u32,
    end: u32,
) -> Result<(YtDlpExploreJson, Vec<String>), EngineError> {
    let mut args = vec![
        "--dump-single-json".to_string(),
        "--flat-playlist".to_string(),
        "--playlist-items".to_string(),
        format!("{start}:{end}"),
    ];
    if let Some(rt) = node_exe.map(|p| format!("node:{}", p.to_string_lossy())) {
        args.push("--js-runtimes".to_string());
        args.push(rt);
    }
    args.push(url.to_string());

    let out = run_command_captured(yt_dlp_exe, &args, EngineId::YtDlp).await?;
    if out.exit_code != Some(0) {
        return Err(classify_stderr_error(
            EngineId::YtDlp,
            out.exit_code,
            &out.stderr,
        ));
    }

    let parsed: YtDlpExploreJson = serde_json::from_str(&out.stdout).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            out.exit_code,
            "Failed to parse yt-dlp collection JSON.",
            format!("JSON error: {e}"),
            true,
        )
    })?;

    let warnings: Vec<String> = out
        .stderr
        .lines()
        .map(str::trim)
        .filter(|l| l.starts_with("WARNING:"))
        .map(ToString::to_string)
        .collect();

    Ok((parsed, warnings))
}

impl YtDlpExploreAdapter {
    pub async fn extract(
        yt_dlp_exe: &Path,
        node_exe: Option<&Path>,
        parsed_url: &Url,
        page_start: u32,
        page_size: u32,
        channel_tab: Option<&str>,
    ) -> Result<ExploreSourceResult, EngineError> {
        let source_url = parsed_url.as_str();
        let page_end = page_start.saturating_add(page_size).saturating_sub(1);

        let mut resolved_source_url = resolve_youtube_channel_tab_url(parsed_url, channel_tab)
            .unwrap_or_else(|| source_url.to_string());
        let using_explicit_tab = resolved_source_url != source_url;

        let (parsed_json, warnings) = if using_explicit_tab {
            run_yt_dlp_flat_playlist(
                yt_dlp_exe,
                node_exe,
                &resolved_source_url,
                page_start,
                page_end,
            )
            .await?
        } else if page_start == 1 && is_potential_youtube_channel_root(parsed_url) {
            let (probe_json, probe_warnings) =
                run_yt_dlp_flat_playlist(yt_dlp_exe, node_exe, source_url, 1, 5).await?;
            if let Some(tab_url) = select_channel_videos_tab_url(&probe_json) {
                resolved_source_url = tab_url;
                run_yt_dlp_flat_playlist(
                    yt_dlp_exe,
                    node_exe,
                    &resolved_source_url,
                    page_start,
                    page_end,
                )
                .await?
            } else if page_end <= 5 {
                (probe_json, probe_warnings)
            } else {
                run_yt_dlp_flat_playlist(
                    yt_dlp_exe,
                    node_exe,
                    source_url,
                    page_start,
                    page_end,
                )
                .await?
            }
        } else {
            run_yt_dlp_flat_playlist(yt_dlp_exe, node_exe, source_url, page_start, page_end)
                .await?
        };

        let resolved_url_parsed =
            Url::parse(&resolved_source_url).unwrap_or_else(|_| parsed_url.clone());

        Ok(map_yt_dlp_explore_json(
            parsed_json,
            source_url,
            &resolved_source_url,
            &resolved_url_parsed,
            page_start,
            page_size,
            warnings,
        ))
    }
}

impl GalleryDlExploreAdapter {
    pub async fn extract(
        gallery_dl_exe: &Path,
        parsed_url: &Url,
        page_start: u32,
        page_size: u32,
    ) -> Result<ExploreSourceResult, EngineError> {
        let mut current_url_str = parsed_url.as_str().to_string();
        let mut current_parsed_url = parsed_url.clone();
        let page_end = page_start.saturating_add(page_size).saturating_sub(1);
        let range_arg = format!("{page_start}-{page_end}");

        let mut dump_opt = None;
        let mut warnings: Vec<String> = Vec::new();

        for _hop in 0..3 {
            let args = vec![
                "-j".to_string(),
                "--range".to_string(),
                range_arg.clone(),
                current_url_str.clone(),
            ];

            let out = run_command_captured(gallery_dl_exe, &args, EngineId::GalleryDl).await?;
            if out.exit_code != Some(0) {
                return Err(classify_stderr_error(
                    EngineId::GalleryDl,
                    out.exit_code,
                    &out.stderr,
                ));
            }

            let dump = parse_gallery_dl_json(&out.stdout, page_start).map_err(|mut err| {
                err.exit_code = out.exit_code;
                err
            })?;

            warnings = out
                .stderr
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .map(ToString::to_string)
                .collect();

            if dump.items.is_empty()
                && !dump.redirect_urls.is_empty()
                && dump.redirect_urls[0] != current_url_str
            {
                let next_str = dump.redirect_urls[0].clone();
                if let Ok(next_parsed) = Url::parse(&next_str) {
                    current_parsed_url = next_parsed;
                }
                current_url_str = next_str;
                continue;
            }
            dump_opt = Some(dump);
            break;
        }

        let dump = dump_opt.ok_or_else(|| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                Some(EngineId::GalleryDl),
                None,
                "Unable to resolve gallery redirect URL.",
                format!("Exceeded redirect hops from {}", parsed_url.as_str()),
                true,
            )
        })?;

        let source_kind = if dump.subcategory.as_deref() == Some("board") {
            ExploreSourceKind::Board
        } else {
            classify_source_kind(&current_parsed_url, Some(&dump.category))
        };

        let items: Vec<ExploreItem> = dump
            .items
            .into_iter()
            .map(|entry| ExploreItem {
                id: entry.id,
                index: entry.index,
                title: entry.title,
                url: entry.file_url,
                post_url: entry.post_url,
                media_kind: entry.media_kind,
                engine_id: EngineId::GalleryDl,
                duration_seconds: None,
                thumbnail_url: entry.thumbnail_url,
                uploader: entry.uploader,
                published_at: entry.published_at,
                view_count: None,
                ext: entry.ext,
            })
            .collect();

        let total_count = dump
            .total_count
            .filter(|&c| (c as usize) >= items.len());
        let has_more = total_count
            .map(|total| total > page_end)
            .unwrap_or_else(|| items.len() == page_size as usize);

        Ok(ExploreSourceResult {
            source_url: parsed_url.as_str().to_string(),
            resolved_source_url: current_url_str,
            source_kind,
            platform: dump.category.clone(),
            extractor_key: Some(dump.category),
            engine_id: EngineId::GalleryDl,
            title: dump.title,
            uploader: dump.uploader,
            description: dump.description,
            thumbnail_url: dump.thumbnail_url,
            total_count,
            page_start,
            page_size,
            has_more,
            items,
            warnings,
        })
    }
}

pub async fn explore_source(request: ExploreRequest) -> Result<ExploreSourceResult, EngineError> {
    let parsed_url = validate_http_url(&request.url)?;
    let page_start = request.page_start.unwrap_or(1).max(1);
    let page_size = request.page_size.unwrap_or(24).clamp(1, 60);
    let channel_tab = request.channel_tab.as_deref();

    let discovery = discover_all_engines().await;
    let node_exe = require_ready_engine_path(&discovery, EngineId::Node).ok();

    if looks_like_gallery_url(&parsed_url) {
        let adapter = ExploreAdapter::GalleryDl(GalleryDlExploreAdapter);
        let _ = adapter.name();
        let gallery_exe = require_ready_engine_path(&discovery, EngineId::GalleryDl)?;
        return GalleryDlExploreAdapter::extract(&gallery_exe, &parsed_url, page_start, page_size)
            .await;
    }

    if let Ok(yt_exe) = require_ready_engine_path(&discovery, EngineId::YtDlp) {
        let adapter = ExploreAdapter::YtDlp(YtDlpExploreAdapter);
        let _ = adapter.name();
        match YtDlpExploreAdapter::extract(
            &yt_exe,
            node_exe.as_deref(),
            &parsed_url,
            page_start,
            page_size,
            channel_tab,
        )
        .await
        {
            Ok(result) => return Ok(result),
            Err(yt_err) => {
                if let Ok(gallery_exe) = require_ready_engine_path(&discovery, EngineId::GalleryDl) {
                    if let Ok(gallery_res) = GalleryDlExploreAdapter::extract(
                        &gallery_exe,
                        &parsed_url,
                        page_start,
                        page_size,
                    )
                    .await
                    {
                        return Ok(gallery_res);
                    }
                }
                return Err(yt_err);
            }
        }
    }

    if let Ok(gallery_exe) = require_ready_engine_path(&discovery, EngineId::GalleryDl) {
        return GalleryDlExploreAdapter::extract(&gallery_exe, &parsed_url, page_start, page_size)
            .await;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_youtube_channel_tabs_and_guards_root_detection() {
        let root = Url::parse("https://www.youtube.com/@jawed").unwrap();
        assert!(is_potential_youtube_channel_root(&root));

        let videos_tab = Url::parse("https://www.youtube.com/@jawed/videos").unwrap();
        assert!(!is_potential_youtube_channel_root(&videos_tab));

        let playlist = Url::parse("https://www.youtube.com/playlist?list=PL123").unwrap();
        assert!(!is_potential_youtube_channel_root(&playlist));

        let probe_json = r#"{
            "_type": "playlist",
            "title": "jawed",
            "extractor_key": "YoutubeTab",
            "entries": [
                { "_type": "playlist", "id": "UC_videos", "title": "jawed - Videos", "url": "https://www.youtube.com/@jawed/videos" },
                { "_type": "playlist", "id": "UC_shorts", "title": "jawed - Shorts", "url": "https://www.youtube.com/@jawed/shorts" }
            ]
        }"#;
        let parsed: YtDlpExploreJson = serde_json::from_str(probe_json).unwrap();
        assert_eq!(
            select_channel_videos_tab_url(&parsed).as_deref(),
            Some("https://www.youtube.com/@jawed/videos")
        );
    }

    #[test]
    fn gates_bare_id_reconstruction_strictly_to_youtube() {
        let yt_entry = YtDlpExploreEntry {
            entry_type: Some("url".into()),
            id: Some("jNQXAC9IVRw".into()),
            title: Some("Me at the zoo".into()),
            url: Some("jNQXAC9IVRw".into()),
            webpage_url: None,
            ie_key: Some("Youtube".into()),
            extractor_key: None,
            duration: Some(19.0),
            thumbnail: None,
            thumbnails: vec![YtDlpThumbnail {
                url: Some("https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg".into()),
            }],
            uploader: Some("jawed".into()),
            channel: None,
            upload_date: Some("20050423".into()),
            view_count: Some(300_000_000),
            ext: Some("mp4".into()),
        };

        assert_eq!(
            resolve_yt_dlp_entry_url(&yt_entry, Some("YoutubeTab")).as_deref(),
            Some("https://www.youtube.com/watch?v=jNQXAC9IVRw")
        );

        let non_yt_entry = YtDlpExploreEntry {
            entry_type: Some("url".into()),
            id: Some("999111".into()),
            title: Some("Non-YT bare id".into()),
            url: Some("999111".into()),
            webpage_url: None,
            ie_key: Some("Vimeo".into()),
            extractor_key: None,
            duration: None,
            thumbnail: None,
            thumbnails: vec![],
            uploader: None,
            channel: None,
            upload_date: None,
            view_count: None,
            ext: None,
        };

        assert!(resolve_yt_dlp_entry_url(&non_yt_entry, Some("Vimeo")).is_none());
    }

    #[test]
    fn classifies_source_kinds_across_platforms() {
        assert_eq!(
            classify_source_kind(
                &Url::parse("https://www.youtube.com/@jawed/videos").unwrap(),
                Some("YoutubeTab")
            ),
            ExploreSourceKind::Channel
        );
        assert_eq!(
            classify_source_kind(
                &Url::parse("https://www.youtube.com/playlist?list=PLabc").unwrap(),
                Some("YoutubeTab")
            ),
            ExploreSourceKind::Playlist
        );
        assert_eq!(
            classify_source_kind(
                &Url::parse("https://www.pinterest.com/user/3d-icons/").unwrap(),
                Some("pinterest")
            ),
            ExploreSourceKind::Board
        );
        assert_eq!(
            classify_source_kind(
                &Url::parse("https://commons.wikimedia.org/wiki/Category:Cats").unwrap(),
                Some("wikimedia")
            ),
            ExploreSourceKind::Gallery
        );
    }

    #[test]
    fn resolves_explicit_youtube_channel_tab_urls() {
        let root = Url::parse("https://www.youtube.com/@NASA").unwrap();
        assert_eq!(
            resolve_youtube_channel_tab_url(&root, Some("shorts")).as_deref(),
            Some("https://www.youtube.com/@NASA/shorts")
        );
        assert_eq!(
            resolve_youtube_channel_tab_url(&root, Some("posts")).as_deref(),
            Some("https://www.youtube.com/@NASA/posts")
        );

        let existing_tab = Url::parse("https://www.youtube.com/@NASA/videos").unwrap();
        assert_eq!(
            resolve_youtube_channel_tab_url(&existing_tab, Some("streams")).as_deref(),
            Some("https://www.youtube.com/@NASA/streams")
        );

        let playlist = Url::parse("https://www.youtube.com/playlist?list=PL123").unwrap();
        assert!(resolve_youtube_channel_tab_url(&playlist, Some("shorts")).is_none());
    }
}
