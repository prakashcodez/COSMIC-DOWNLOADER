use std::path::Path;

use serde_json::Value;

use crate::process::{classify_stderr_error, run_command_captured};
use crate::types::{
    EngineError, EngineId, ErrorCategory, FormatKind, FormatOption, MediaInfo, MediaItemSummary,
    MediaKind,
};

pub fn looks_like_gallery_url(url: &url::Url) -> bool {
    let host = url.host_str().unwrap_or("").to_lowercase();
    let path = url.path().to_lowercase();
    host.contains("commons.wikimedia.org")
        || host.contains("deviantart.com")
        || host.contains("pixiv.net")
        || host.contains("danbooru")
        || path.contains("/gallery/")
}

pub async fn inspect_url(gallery_dl_exe: &Path, url: &str) -> Result<MediaInfo, EngineError> {
    let args = vec![
        "-j".to_string(),
        "--range".to_string(),
        "1-10".to_string(),
        url.to_string(),
    ];

    let out = run_command_captured(gallery_dl_exe, &args, EngineId::GalleryDl).await?;
    if out.exit_code != Some(0) {
        return Err(classify_stderr_error(
            EngineId::GalleryDl,
            out.exit_code,
            &out.stderr,
        ));
    }

    let parsed: Value = serde_json::from_str(&out.stdout).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            out.exit_code,
            "Failed to parse gallery-dl metadata JSON.",
            format!("JSON error: {e}"),
            true,
        )
    })?;

    let entries = parsed.as_array().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::GalleryDl),
            out.exit_code,
            "Unexpected gallery-dl JSON structure.",
            out.stdout.clone(),
            true,
        )
    })?;

    let mut items = Vec::new();
    let mut category = "gallery".to_string();
    let mut title = "Gallery Media".to_string();
    let mut first_thumb: Option<String> = None;

    for entry in entries {
        let Some(arr) = entry.as_array() else {
            continue;
        };
        let tag = arr.first().and_then(|v| v.as_i64()).unwrap_or(0);
        if tag == 2 {
            if let Some(meta) = arr.get(1) {
                if let Some(c) = meta.get("category").and_then(|v| v.as_str()) {
                    category = c.to_string();
                }
                if let Some(t) = meta.get("title").or_else(|| meta.get("page")).and_then(|v| v.as_str()) {
                    title = t.to_string();
                }
            }
        } else if tag == 3 {
            let file_url = arr.get(1).and_then(|v| v.as_str()).unwrap_or("");
            let meta = arr.get(2);
            let item_title = meta
                .and_then(|m| m.get("canonicaltitle").or_else(|| m.get("filename")).and_then(|v| v.as_str()))
                .unwrap_or("Image")
                .to_string();
            if first_thumb.is_none() && !file_url.is_empty() {
                first_thumb = Some(file_url.to_string());
            }
            items.push(MediaItemSummary {
                id: format!("item-{}", items.len() + 1),
                title: item_title,
                url: file_url.to_string(),
                duration_seconds: None,
                thumbnail_url: if file_url.is_empty() {
                    None
                } else {
                    Some(file_url.to_string())
                },
            });
        }
    }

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
        platform: category.clone(),
        extractor_key: Some(category),
        source_url: url.to_string(),
        kind,
        id: "gallery".into(),
        title,
        uploader: None,
        duration_seconds: None,
        thumbnail_url: first_thumb,
        formats,
        items,
        warnings: out
            .stderr
            .lines()
            .filter(|l| !l.trim().is_empty())
            .map(|s| s.to_string())
            .collect(),
    })
}
