use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::Value;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::watch;

use crate::engines::ffmpeg::verify_media_with_ffprobe;
use crate::engines::yt_dlp::{kill_process_tree, wait_for_cancel};
use crate::process::{build_safe_command, classify_stderr_error, run_command_captured};
use crate::types::{
    CompletedFile, DownloadProgress, DownloadRequest, EngineError, EngineId, ErrorCategory,
    FormatKind, FormatOption, JobStage, MediaInfo, MediaItemSummary, MediaKind,
};

pub fn looks_like_gallery_url(url: &url::Url) -> bool {
    let host = url.host_str().unwrap_or("").to_lowercase();
    let path = url.path().to_lowercase();
    host.contains("commons.wikimedia.org")
        || host.contains("deviantart.com")
        || host.contains("pixiv.net")
        || host.contains("danbooru")
        || host.contains("pinterest.")
        || host == "pin.it"
        || host.ends_with(".pin.it")
        || path.contains("/gallery/")
}

pub(crate) fn gallery_media_kind_for_ext(ext: &str) -> MediaKind {
    match ext.trim().trim_start_matches('.').to_lowercase().as_str() {
        "mp4" | "webm" | "mov" | "gif" | "m4v" | "mkv" => MediaKind::Video,
        "mp3" | "m4a" | "opus" | "ogg" | "wav" | "flac" | "aac" => MediaKind::Audio,
        _ => MediaKind::Image,
    }
}

fn extract_str_or_nested_name(val: Option<&Value>) -> Option<String> {
    let v = val?;
    if let Some(s) = v.as_str() {
        let t = s.trim();
        if !t.is_empty() {
            return Some(t.to_string());
        }
    } else if let Some(obj) = v.as_object() {
        for key in ["name", "username", "full_name", "display_name", "nick"] {
            if let Some(s) = obj.get(key).and_then(|x| x.as_str()) {
                let t = s.trim();
                if !t.is_empty() {
                    return Some(t.to_string());
                }
            }
        }
    }
    None
}

#[derive(Debug, Clone)]
pub(crate) struct ParsedGalleryEntry {
    pub id: String,
    pub index: u32,
    pub title: String,
    pub file_url: String,
    pub post_url: Option<String>,
    pub thumbnail_url: Option<String>,
    pub uploader: Option<String>,
    pub published_at: Option<String>,
    pub ext: Option<String>,
    pub media_kind: MediaKind,
}

#[derive(Debug, Clone)]
pub(crate) struct ParsedGalleryDump {
    pub category: String,
    pub subcategory: Option<String>,
    pub title: String,
    pub uploader: Option<String>,
    pub description: Option<String>,
    pub thumbnail_url: Option<String>,
    pub total_count: Option<u32>,
    pub items: Vec<ParsedGalleryEntry>,
    pub redirect_urls: Vec<String>,
}

pub(crate) fn parse_gallery_dl_json(
    raw_json: &str,
    page_start: u32,
) -> Result<ParsedGalleryDump, EngineError> {
    let parsed: Value = serde_json::from_str(raw_json).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Failed to parse gallery-dl metadata JSON.",
            format!("JSON error: {e}"),
            true,
        )
    })?;

    let entries = parsed.as_array().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Unexpected gallery-dl JSON structure.",
            "Expected top-level JSON array",
            true,
        )
    })?;

    let mut category = "gallery".to_string();
    let mut subcategory: Option<String> = None;
    let mut collection_title: Option<String> = None;
    let mut fallback_title: Option<String> = None;
    let mut uploader: Option<String> = None;
    let mut description: Option<String> = None;
    let mut thumbnail_url: Option<String> = None;
    let mut explicit_total_count: Option<u32> = None;
    let mut generic_count: Option<u32> = None;
    let mut error_messages: Vec<String> = Vec::new();
    let mut items = Vec::new();
    let mut redirect_urls = Vec::new();

    for entry in entries {
        let Some(arr) = entry.as_array() else {
            continue;
        };
        let tag = arr.first().and_then(|v| v.as_i64()).unwrap_or(0);
        if tag == 6 {
            if let Some(target_url) = arr
                .get(1)
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| s.starts_with("http://") || s.starts_with("https://"))
            {
                redirect_urls.push(target_url.to_string());
            }
        } else if tag == -1 {
            if let Some(err_val) = arr.get(1) {
                let msg = err_val
                    .get("message")
                    .and_then(|v| v.as_str())
                    .or_else(|| err_val.get("error").and_then(|v| v.as_str()))
                    .or_else(|| err_val.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .unwrap_or_else(|| err_val.to_string());
                error_messages.push(msg);
            }
        } else if tag == 2 {
            if let Some(meta) = arr.get(1) {
                if let Some(c) = meta.get("category").and_then(|v| v.as_str()) {
                    if !c.trim().is_empty() {
                        category = c.trim().to_string();
                    }
                }
                if subcategory.is_none() {
                    subcategory = meta
                        .get("subcategory")
                        .and_then(|v| v.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                }
                if collection_title.is_none() {
                    collection_title = ["board_name", "gallery_title", "page"]
                        .iter()
                        .find_map(|key| meta.get(*key).and_then(|v| v.as_str()))
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                        .or_else(|| {
                            extract_str_or_nested_name(
                                meta.get("board").or_else(|| meta.get("album")),
                            )
                        });
                }
                if fallback_title.is_none() {
                    fallback_title = meta
                        .get("title")
                        .and_then(|v| v.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                }
                if uploader.is_none() {
                    uploader = [
                        "uploader",
                        "author",
                        "user",
                        "pinner",
                        "username",
                    ]
                    .iter()
                    .find_map(|key| extract_str_or_nested_name(meta.get(*key)));
                }
                if description.is_none() {
                    description = meta
                        .get("description")
                        .and_then(|v| v.as_str())
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                }
                if explicit_total_count.is_none() {
                    explicit_total_count = ["pin_count", "total", "num_files", "media_count"]
                        .iter()
                        .find_map(|key| meta.get(*key).and_then(|v| v.as_u64()))
                        .and_then(|n| u32::try_from(n).ok());
                }
                if let Some(c) = meta
                    .get("count")
                    .and_then(|v| v.as_u64())
                    .and_then(|n| u32::try_from(n).ok())
                {
                    generic_count = Some(generic_count.map_or(c, |prev| prev.max(c)));
                }
            }
        } else if tag == 3 {
            let file_url = arr
                .get(1)
                .and_then(|v| v.as_str())
                .map(str::trim)
                .unwrap_or("")
                .to_string();
            let meta = arr.get(2);

            if category == "gallery" {
                if let Some(c) = meta.and_then(|m| m.get("category")).and_then(|v| v.as_str()) {
                    if !c.trim().is_empty() {
                        category = c.trim().to_string();
                    }
                }
            }
            if subcategory.is_none() {
                subcategory = meta
                    .and_then(|m| m.get("subcategory"))
                    .and_then(|v| v.as_str())
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
            }

            let ext = meta
                .and_then(|m| m.get("extension"))
                .and_then(|v| v.as_str())
                .map(|s| s.trim().trim_start_matches('.').to_lowercase())
                .filter(|s| !s.is_empty())
                .or_else(|| {
                    url::Url::parse(&file_url).ok().and_then(|u| {
                        Path::new(u.path())
                            .extension()
                            .map(|e| e.to_string_lossy().to_lowercase())
                    })
                });

            let item_title = meta
                .and_then(|m| {
                    ["canonicaltitle", "title", "description", "filename"]
                        .iter()
                        .find_map(|key| m.get(*key).and_then(|v| v.as_str()))
                })
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or("Gallery Item")
                .to_string();

            let item_uploader = meta
                .and_then(|m| {
                    ["author", "user", "pinner", "username", "uploader"]
                        .iter()
                        .find_map(|key| extract_str_or_nested_name(m.get(*key)))
                })
                .or_else(|| uploader.clone());

            let published_at = meta
                .and_then(|m| {
                    ["date", "created_at"]
                        .iter()
                        .find_map(|key| m.get(*key).and_then(|v| v.as_str()))
                })
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string);

            let raw_post_url = meta
                .and_then(|m| {
                    ["post_url", "webpage_url", "descriptionurl", "url"]
                        .iter()
                        .find_map(|key| m.get(*key).and_then(|v| v.as_str()))
                })
                .map(str::trim)
                .filter(|s| {
                    !s.is_empty()
                        && *s != file_url
                        && (s.starts_with("http://") || s.starts_with("https://"))
                })
                .map(ToString::to_string);

            let item_id = meta
                .and_then(|m| {
                    m.get("id").and_then(|v| {
                        v.as_str()
                            .map(ToString::to_string)
                            .or_else(|| v.as_u64().map(|n| n.to_string()))
                            .or_else(|| v.as_i64().map(|n| n.to_string()))
                    })
                })
                .unwrap_or_else(|| format!("item-{}", page_start + items.len() as u32));

            let thumb = if file_url.is_empty() {
                None
            } else {
                Some(file_url.clone())
            };
            if thumbnail_url.is_none() {
                thumbnail_url = thumb.clone();
            }

            let media_kind = ext
                .as_deref()
                .map(gallery_media_kind_for_ext)
                .unwrap_or(MediaKind::Image);

            let index = page_start + items.len() as u32;
            items.push(ParsedGalleryEntry {
                id: item_id,
                index,
                title: item_title,
                file_url,
                post_url: raw_post_url,
                thumbnail_url: thumb,
                uploader: item_uploader,
                published_at,
                ext,
                media_kind,
            });
        }
    }

    if items.is_empty() && !error_messages.is_empty() {
        let joined = error_messages.join("; ");
        let mut err = classify_stderr_error(EngineId::GalleryDl, None, &joined);
        if err.category == ErrorCategory::ProcessFailed {
            err.summary = joined.clone();
        }
        err.raw_detail = joined;
        return Err(err);
    }

    let total_count = explicit_total_count.or_else(|| {
        generic_count.filter(|&c| c > 1 && (c as usize) >= items.len())
    });

    let resolved_title = collection_title.or(fallback_title).unwrap_or_else(|| {
        if let Some(u) = &uploader {
            format!("{category} · {u}")
        } else {
            "Gallery Media".to_string()
        }
    });

    Ok(ParsedGalleryDump {
        category,
        subcategory,
        title: resolved_title,
        uploader,
        description,
        thumbnail_url,
        total_count,
        items,
        redirect_urls,
    })
}

pub fn parse_gallery_dl_output_line(line: &str) -> Option<PathBuf> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(rest) = trimmed.strip_prefix("COSMIC_FILE:") {
        let p = PathBuf::from(rest.trim());
        if !rest.trim().is_empty() {
            return Some(p);
        }
        return None;
    }
    None
}

pub fn parse_gallery_dl_fallback_line(line: &str) -> Option<PathBuf> {
    let trimmed = line.trim();
    if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with("COSMIC_FILE:") {
        return None;
    }
    let p = PathBuf::from(trimmed);
    if p.is_file() {
        Some(p)
    } else {
        None
    }
}

fn now_unix_iso_fallback() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}

pub async fn inspect_url(gallery_dl_exe: &Path, url: &str) -> Result<MediaInfo, EngineError> {
    let mut current_url = url.to_string();
    let mut dump_opt: Option<ParsedGalleryDump> = None;
    let mut stderr_lines: Vec<String> = Vec::new();

    for _hop in 0..3 {
        let args = vec![
            "-j".to_string(),
            "--range".to_string(),
            "1-10".to_string(),
            current_url.clone(),
        ];

        let out = run_command_captured(gallery_dl_exe, &args, EngineId::GalleryDl).await?;
        if out.exit_code != Some(0) {
            return Err(classify_stderr_error(
                EngineId::GalleryDl,
                out.exit_code,
                &out.stderr,
            ));
        }

        let dump = parse_gallery_dl_json(&out.stdout, 1).map_err(|mut err| {
            err.exit_code = out.exit_code;
            err
        })?;
        stderr_lines = out
            .stderr
            .lines()
            .filter(|l| !l.trim().is_empty())
            .map(|s| s.to_string())
            .collect();

        if dump.items.is_empty() && !dump.redirect_urls.is_empty() && dump.redirect_urls[0] != current_url {
            current_url = dump.redirect_urls[0].clone();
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
            format!("Exceeded redirect hops from {url}"),
            true,
        )
    })?;

    let items: Vec<MediaItemSummary> = dump
        .items
        .into_iter()
        .map(|entry| MediaItemSummary {
            id: entry.id,
            title: entry.title,
            url: entry.file_url,
            duration_seconds: None,
            thumbnail_url: entry.thumbnail_url,
        })
        .collect();

    let kind = if items.len() <= 1 {
        MediaKind::Image
    } else {
        MediaKind::Gallery
    };

    let formats = vec![FormatOption {
        format_id: "original".into(),
        label: "Original Image Quality".into(),
        ext: "original".into(),
        kind: FormatKind::Image,
        width: None,
        height: None,
        fps: None,
        vcodec: None,
        acodec: None,
        filesize_bytes: None,
        is_estimated_size: false,
    }];

    Ok(MediaInfo {
        engine_id: EngineId::GalleryDl,
        platform: dump.category.clone(),
        extractor_key: Some(dump.category),
        source_url: current_url,
        kind,
        id: "gallery".into(),
        title: dump.title,
        uploader: dump.uploader,
        duration_seconds: None,
        thumbnail_url: dump.thumbnail_url,
        formats,
        items,
        warnings: stderr_lines,
    })
}

pub async fn download<F>(
    gallery_dl_exe: &Path,
    ffprobe_exe: Option<&Path>,
    request: &DownloadRequest,
    output_dir: &Path,
    mut cancel_rx: watch::Receiver<bool>,
    mut on_progress: F,
) -> Result<CompletedFile, EngineError>
where
    F: FnMut(DownloadProgress) + Send,
{
    if *cancel_rx.borrow() {
        return Err(EngineError::new(
            ErrorCategory::Cancelled,
            Some(EngineId::GalleryDl),
            None,
            "Download cancelled by user.",
            "Cancelled before launch",
            true,
        ));
    }

    let mut args = vec![
        "-D".to_string(),
        output_dir.to_string_lossy().into_owned(),
        "--windows-filenames".to_string(),
        "--no-colors".to_string(),
        "--Print".to_string(),
        "after:COSMIC_FILE:{_path}".to_string(),
    ];

    if let Some(range) = request
        .playlist_items
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.push("--range".to_string());
        args.push(range.to_string());
    }

    args.push(request.source_url.clone());

    on_progress(DownloadProgress {
        job_id: request.job_id.clone(),
        engine_id: EngineId::GalleryDl,
        stage: JobStage::Downloading,
        stream_label: Some("gallery-dl".into()),
        downloaded_bytes: None,
        total_bytes: None,
        percent: Some(0.0),
        speed_bytes_per_sec: None,
        eta_seconds: None,
        message: Some("Fetching gallery media...".into()),
    });

    let mut child = build_safe_command(gallery_dl_exe, &args).spawn().map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Failed to launch gallery-dl for download.",
            format!("Spawn error: {e}"),
            true,
        )
    })?;

    let stdout = child.stdout.take().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Failed to capture gallery-dl stdout.",
            "Missing stdout pipe",
            true,
        )
    })?;
    let stderr = child.stderr.take().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Failed to capture gallery-dl stderr.",
            "Missing stderr pipe",
            true,
        )
    })?;

    let stderr_task = tokio::spawn(async move {
        let mut lines = BufReader::new(stderr).lines();
        let mut buf = Vec::new();
        while let Ok(Some(line)) = lines.next_line().await {
            buf.push(line);
        }
        buf
    });

    let mut stdout_lines = BufReader::new(stdout).lines();
    let mut final_file: Option<PathBuf> = None;
    let mut fallback_file: Option<PathBuf> = None;
    let mut skipped_existing_file: Option<PathBuf> = None;
    let mut item_count: usize = 0;

    loop {
        tokio::select! {
            _ = wait_for_cancel(&mut cancel_rx) => {
                kill_process_tree(&mut child).await;
                return Err(EngineError::new(
                    ErrorCategory::Cancelled,
                    Some(EngineId::GalleryDl),
                    None,
                    "Download cancelled by user.",
                    "Cancelled via cancel_download",
                    true,
                ));
            }
            next = stdout_lines.next_line() => {
                match next {
                    Ok(Some(line)) => {
                        if let Some(p) = parse_gallery_dl_output_line(&line) {
                            if p.is_file() {
                                item_count += 1;
                                let fname = p
                                    .file_name()
                                    .map(|n| n.to_string_lossy().into_owned())
                                    .unwrap_or_else(|| "file".into());
                                on_progress(DownloadProgress {
                                    job_id: request.job_id.clone(),
                                    engine_id: EngineId::GalleryDl,
                                    stage: JobStage::Downloading,
                                    stream_label: Some(format!("item {item_count}")),
                                    downloaded_bytes: None,
                                    total_bytes: None,
                                    percent: None,
                                    speed_bytes_per_sec: None,
                                    eta_seconds: None,
                                    message: Some(format!("Saved {fname}")),
                                });
                                final_file = Some(p);
                            }
                        } else if let Some(p) = parse_gallery_dl_fallback_line(&line) {
                            fallback_file = Some(p);
                        } else if let Some(stripped) = line.trim().strip_prefix("# ") {
                            let p = PathBuf::from(stripped.trim());
                            if p.is_file() {
                                skipped_existing_file = Some(p);
                            }
                        }
                    }
                    Ok(None) => break,
                    Err(_) => break,
                }
            }
        }
    }

    let status = child.wait().await.map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            None,
            "Failed while waiting for gallery-dl to exit.",
            format!("Wait error: {e}"),
            true,
        )
    })?;

    let stderr_lines = stderr_task.await.unwrap_or_default();
    let warnings: Vec<String> = stderr_lines
        .iter()
        .filter(|l| !l.trim().is_empty())
        .cloned()
        .collect();

    if !status.success() {
        return Err(classify_stderr_error(
            EngineId::GalleryDl,
            status.code(),
            &stderr_lines.join("\n"),
        ));
    }

    let file_path = final_file
        .or(fallback_file)
        .or(skipped_existing_file)
        .ok_or_else(|| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                Some(EngineId::GalleryDl),
                status.code(),
                "gallery-dl finished but the output file path could not be verified.",
                "COSMIC_FILE marker missing and no regular file path found on stdout",
                true,
            )
        })?;

    let size_bytes = std::fs::metadata(&file_path)
        .map(|m| m.len())
        .unwrap_or(0);
    let file_name = file_path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "gallery_media".into());
    let extension = file_path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let media_kind = gallery_media_kind_for_ext(&extension);

    on_progress(DownloadProgress {
        job_id: request.job_id.clone(),
        engine_id: EngineId::GalleryDl,
        stage: JobStage::Verifying,
        stream_label: Some("Verifying".into()),
        downloaded_bytes: Some(size_bytes),
        total_bytes: Some(size_bytes),
        percent: Some(100.0),
        speed_bytes_per_sec: None,
        eta_seconds: None,
        message: Some("Verifying saved gallery media...".into()),
    });

    let verified = if media_kind == MediaKind::Video && extension != "gif" {
        if let Some(probe) = ffprobe_exe {
            verify_media_with_ffprobe(probe, &file_path).await.ok()
        } else {
            None
        }
    } else {
        None
    };

    let file_path_str = file_path.to_string_lossy().into_owned();
    let thumbnail_path = if media_kind == MediaKind::Image {
        Some(file_path_str.clone())
    } else {
        None
    };

    on_progress(DownloadProgress {
        job_id: request.job_id.clone(),
        engine_id: EngineId::GalleryDl,
        stage: JobStage::Completed,
        stream_label: None,
        downloaded_bytes: Some(size_bytes),
        total_bytes: Some(size_bytes),
        percent: Some(100.0),
        speed_bytes_per_sec: None,
        eta_seconds: Some(0),
        message: Some("Gallery download complete.".into()),
    });

    Ok(CompletedFile {
        job_id: request.job_id.clone(),
        engine_id: EngineId::GalleryDl,
        file_path: file_path_str,
        file_name,
        extension,
        size_bytes,
        media_kind,
        thumbnail_path,
        verified,
        warnings,
        completed_at_iso: now_unix_iso_fallback(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_gallery_urls_including_pinterest() {
        let urls = [
            ("https://commons.wikimedia.org/wiki/Category:Cats", true),
            ("https://www.deviantart.com/artist/gallery", true),
            ("https://www.pinterest.com/user/board-name/", true),
            ("https://in.pinterest.com/pin/123456/", true),
            ("https://www.youtube.com/watch?v=jNQXAC9IVRw", false),
        ];
        for (raw, expected) in urls {
            let parsed = url::Url::parse(raw).unwrap();
            assert_eq!(looks_like_gallery_url(&parsed), expected, "url={raw}");
        }
    }

    #[test]
    fn parses_gallery_dl_json_with_metadata_and_post_url() {
        let json = r#"[
            [2, {
                "category": "pinterest",
                "subcategory": "board",
                "board_name": "3D Icons",
                "pinner": {"username": "cosmic_artist"},
                "description": "Curated 3D icon references",
                "count": 42
            }],
            [3, "https://i.pinimg.com/originals/aa/bb/cc.png", {
                "id": "998877",
                "filename": "pin_icon",
                "extension": "png",
                "title": "Blue 3D Card",
                "post_url": "https://www.pinterest.com/pin/998877/",
                "date": "2026-01-15"
            }],
            [3, "https://v1.pinimg.com/videos/mc/720p/11/22.mp4", {
                "id": 112233,
                "filename": "anim_pin",
                "extension": "mp4",
                "webpage_url": "https://www.pinterest.com/pin/112233/"
            }]
        ]"#;

        let dump = parse_gallery_dl_json(json, 1).unwrap();
        assert_eq!(dump.category, "pinterest");
        assert_eq!(dump.subcategory.as_deref(), Some("board"));
        assert_eq!(dump.title, "3D Icons");
        assert_eq!(dump.uploader.as_deref(), Some("cosmic_artist"));
        assert_eq!(dump.total_count, Some(42));
        assert_eq!(dump.items.len(), 2);

        assert_eq!(dump.items[0].index, 1);
        assert_eq!(dump.items[0].id, "998877");
        assert_eq!(dump.items[0].media_kind, MediaKind::Image);
        assert_eq!(
            dump.items[0].post_url.as_deref(),
            Some("https://www.pinterest.com/pin/998877/")
        );

        assert_eq!(dump.items[1].index, 2);
        assert_eq!(dump.items[1].id, "112233");
        assert_eq!(dump.items[1].media_kind, MediaKind::Video);
        assert_eq!(
            dump.items[1].post_url.as_deref(),
            Some("https://www.pinterest.com/pin/112233/")
        );
    }

    #[test]
    fn parses_cosmic_file_marker() {
        let p = parse_gallery_dl_output_line("COSMIC_FILE:C:\\Downloads\\Example.png").unwrap();
        assert_eq!(p, PathBuf::from("C:\\Downloads\\Example.png"));
        assert!(parse_gallery_dl_output_line("# C:\\Downloads\\Example.png").is_none());
        assert!(parse_gallery_dl_output_line("").is_none());
    }

    #[test]
    fn preserves_wikimedia_category_title_and_ignores_per_file_count_one() {
        let json = r#"[
            [2, {
                "category": "wikimediacommons",
                "subcategory": "category",
                "count": 1,
                "page": "Category:Cats",
                "title": "File:Cat_1.jpg"
            }],
            [3, "https://upload.wikimedia.org/a.jpg", {
                "id": 1,
                "filename": "Cat_1",
                "extension": "jpg",
                "post_url": null,
                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Cat_1.jpg"
            }],
            [2, {
                "category": "wikimediacommons",
                "subcategory": "category",
                "count": 1,
                "page": "Category:Cats",
                "title": "File:Cat_2.jpg"
            }],
            [3, "https://upload.wikimedia.org/b.jpg", {
                "id": 2,
                "filename": "Cat_2",
                "extension": "jpg"
            }]
        ]"#;

        let dump = parse_gallery_dl_json(json, 1).unwrap();
        assert_eq!(dump.title, "Category:Cats");
        assert_eq!(dump.total_count, None);
        assert_eq!(dump.items.len(), 2);
        assert_eq!(
            dump.items[0].post_url.as_deref(),
            Some("https://commons.wikimedia.org/wiki/File:Cat_1.jpg")
        );
    }

    #[test]
    fn surfaces_tag_minus_one_error_when_items_empty() {
        let json = r#"[
            [-1, {"error": "NotFoundError", "message": "HTTP Error 404: Not Found"}]
        ]"#;
        let err = parse_gallery_dl_json(json, 1).unwrap_err();
        assert_eq!(err.category, ErrorCategory::NotFound);
    }

    #[test]
    fn captures_tag_6_redirect_url_for_pin_it() {
        let json = r#"[
            [6, "https://www.pinterest.com/pin/1010073022696980147/", {"category": "pinterest", "subcategory": "pinit"}]
        ]"#;
        let dump = parse_gallery_dl_json(json, 1).unwrap();
        assert!(dump.items.is_empty());
        assert_eq!(
            dump.redirect_urls,
            vec!["https://www.pinterest.com/pin/1010073022696980147/"]
        );
    }
}
