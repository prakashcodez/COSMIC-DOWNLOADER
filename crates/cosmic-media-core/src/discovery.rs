use std::path::{Path, PathBuf};

use crate::process::run_command_captured;
use crate::storage::resolve_storage_paths;
use crate::types::{EngineDiscoveryReport, EngineId, EngineOwnership, EngineStatus};

fn find_in_path(exe_name: &str) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        let candidate = dir.join(exe_name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

/// Resolves an engine binary: checks app-managed dir first, then external PATH.
pub fn resolve_engine_binary(engine_id: EngineId) -> (EngineOwnership, Option<PathBuf>) {
    let paths = resolve_storage_paths();
    let exe_name = engine_id.executable_name();

    let managed_candidate = PathBuf::from(&paths.engines_dir)
        .join(engine_id.as_str())
        .join(exe_name);
    if managed_candidate.is_file() {
        return (EngineOwnership::Managed, Some(managed_candidate));
    }

    if let Some(ext_path) = find_in_path(exe_name) {
        return (EngineOwnership::External, Some(ext_path));
    }

    (EngineOwnership::Missing, None)
}

fn parse_version_output(engine_id: EngineId, raw: &str) -> Option<String> {
    let first_line = raw.lines().find(|l| !l.trim().is_empty())?.trim();
    match engine_id {
        EngineId::Ffmpeg | EngineId::Ffprobe => {
            // Example: "ffmpeg version 9.0.1-essentials_build-www.gyan.dev Copyright ..."
            first_line
                .split_whitespace()
                .nth(2)
                .map(|s| s.to_string())
                .or_else(|| Some(first_line.to_string()))
        }
        EngineId::Node => Some(first_line.trim_start_matches('v').to_string()),
        _ => Some(first_line.to_string()),
    }
}

async fn probe_single_engine(engine_id: EngineId) -> EngineStatus {
    let (ownership, path_opt) = resolve_engine_binary(engine_id);
    let version_flag = match engine_id {
        EngineId::Ffmpeg | EngineId::Ffprobe => "-version",
        _ => "--version",
    };

    let (supports_video, supports_audio, supports_playlists, supports_galleries, supports_subtitles, supports_thumbnails, supports_progress) =
        match engine_id {
            EngineId::YtDlp => (true, true, true, false, true, true, true),
            EngineId::GalleryDl => (false, false, false, true, false, false, false),
            EngineId::Ffmpeg => (true, true, false, false, false, true, true),
            EngineId::Ffprobe => (true, true, false, false, false, false, false),
            EngineId::Node => (false, false, false, false, false, false, false),
        };

    let Some(path) = path_opt else {
        return EngineStatus {
            engine_id,
            ownership: EngineOwnership::Missing,
            ready: false,
            version: None,
            executable_path: None,
            binary_size_bytes: None,
            supports_video,
            supports_audio_extraction: supports_audio,
            supports_playlists,
            supports_galleries,
            supports_subtitles,
            supports_thumbnails,
            supports_progress_percentage: supports_progress,
            warnings: vec![format!("{} was not found in managed storage or PATH.", engine_id.as_str())],
        };
    };

    let binary_size_bytes = std::fs::metadata(&path).ok().map(|m| m.len());
    let mut warnings = Vec::new();
    let args = vec![version_flag.to_string()];

    match run_command_captured(&path, &args, engine_id).await {
        Ok(out) if out.exit_code == Some(0) => {
            let combined = if out.stdout.trim().is_empty() {
                &out.stderr
            } else {
                &out.stdout
            };
            let version = parse_version_output(engine_id, combined);
            EngineStatus {
                engine_id,
                ownership,
                ready: version.is_some(),
                version,
                executable_path: Some(path.to_string_lossy().into_owned()),
                binary_size_bytes,
                supports_video,
                supports_audio_extraction: supports_audio,
                supports_playlists,
                supports_galleries,
                supports_subtitles,
                supports_thumbnails,
                supports_progress_percentage: supports_progress,
                warnings,
            }
        }
        Ok(out) => {
            warnings.push(format!(
                "Version check failed (exit {:?}): {}",
                out.exit_code,
                out.stderr.trim()
            ));
            EngineStatus {
                engine_id,
                ownership: EngineOwnership::Incompatible,
                ready: false,
                version: None,
                executable_path: Some(path.to_string_lossy().into_owned()),
                binary_size_bytes,
                supports_video,
                supports_audio_extraction: supports_audio,
                supports_playlists,
                supports_galleries,
                supports_subtitles,
                supports_thumbnails,
                supports_progress_percentage: supports_progress,
                warnings,
            }
        }
        Err(e) => {
            warnings.push(e.summary);
            EngineStatus {
                engine_id,
                ownership: EngineOwnership::Incompatible,
                ready: false,
                version: None,
                executable_path: Some(path.to_string_lossy().into_owned()),
                binary_size_bytes,
                supports_video,
                supports_audio_extraction: supports_audio,
                supports_playlists,
                supports_galleries,
                supports_subtitles,
                supports_thumbnails,
                supports_progress_percentage: supports_progress,
                warnings,
            }
        }
    }
}

pub async fn discover_all_engines() -> EngineDiscoveryReport {
    let (yt_dlp, gallery_dl, ffmpeg, ffprobe, node) = tokio::join!(
        probe_single_engine(EngineId::YtDlp),
        probe_single_engine(EngineId::GalleryDl),
        probe_single_engine(EngineId::Ffmpeg),
        probe_single_engine(EngineId::Ffprobe),
        probe_single_engine(EngineId::Node),
    );

    let js_runtime_available = node.ready;
    let js_runtime_name = if node.ready {
        Some(format!("node {}", node.version.as_deref().unwrap_or("")).trim().to_string())
    } else {
        None
    };

    let mut warnings = Vec::new();
    if yt_dlp.ready && !ffmpeg.ready {
        warnings.push("FFmpeg is missing: separate video+audio streams cannot be merged.".into());
    }
    if yt_dlp.ready && !js_runtime_available {
        warnings.push("No JS runtime (Node/Deno) detected: some YouTube formats may be unavailable.".into());
    }

    EngineDiscoveryReport {
        engines: vec![yt_dlp, gallery_dl, ffmpeg, ffprobe, node],
        js_runtime_available,
        js_runtime_name,
        warnings,
    }
}

pub fn require_ready_engine_path(
    discovery: &EngineDiscoveryReport,
    engine_id: EngineId,
) -> Result<PathBuf, crate::types::EngineError> {
    let found = discovery
        .engines
        .iter()
        .find(|e| e.engine_id == engine_id);
    match found {
        Some(status) if status.ready => {
            if let Some(p) = &status.executable_path {
                return Ok(PathBuf::from(p));
            }
            Err(crate::types::EngineError::new(
                crate::types::ErrorCategory::MissingDependency,
                Some(engine_id),
                None,
                format!("{} path could not be resolved.", engine_id.as_str()),
                "Missing executable_path",
                true,
            ))
        }
        Some(status) => Err(crate::types::EngineError::new(
            crate::types::ErrorCategory::MissingDependency,
            Some(engine_id),
            None,
            format!("{} is not ready ({:?}).", engine_id.as_str(), status.ownership),
            status.warnings.join("; "),
            true,
        )),
        None => Err(crate::types::EngineError::new(
            crate::types::ErrorCategory::MissingDependency,
            Some(engine_id),
            None,
            format!("{} is missing.", engine_id.as_str()),
            "Engine not present in discovery report",
            true,
        )),
    }
}

pub fn executable_parent_dir(path: &Path) -> Option<String> {
    path.parent().map(|p| p.to_string_lossy().into_owned())
}
