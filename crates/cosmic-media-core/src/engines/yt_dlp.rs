use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Deserialize;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::watch;

use crate::discovery::executable_parent_dir;
use crate::engines::ffmpeg::verify_media_with_ffprobe;
use crate::process::{build_safe_command, classify_stderr_error, run_command_captured};
use crate::types::{
    CompletedFile, DownloadProgress, DownloadRequest, EngineError, EngineId, ErrorCategory,
    FormatKind, FormatOption, JobStage, MediaInfo, MediaItemSummary, MediaKind,
};

#[derive(Debug, Deserialize)]
struct YtDlpJson {
    #[serde(rename = "_type")]
    media_type: Option<String>,
    id: Option<String>,
    title: Option<String>,
    uploader: Option<String>,
    channel: Option<String>,
    extractor_key: Option<String>,
    extractor: Option<String>,
    duration: Option<f64>,
    thumbnail: Option<String>,
    #[serde(default)]
    formats: Vec<YtDlpFormat>,
    #[serde(default)]
    entries: Vec<YtDlpEntry>,
}

#[derive(Debug, Deserialize)]
pub struct YtDlpFormat {
    pub format_id: Option<String>,
    pub ext: Option<String>,
    pub format_note: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<f64>,
    pub vcodec: Option<String>,
    pub acodec: Option<String>,
    pub filesize: Option<u64>,
    pub filesize_approx: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct YtDlpEntry {
    id: Option<String>,
    title: Option<String>,
    url: Option<String>,
    webpage_url: Option<String>,
    duration: Option<f64>,
}

fn is_valid_format(f: &YtDlpFormat) -> bool {
    let ext = f.ext.as_deref().unwrap_or("").to_lowercase();
    if ext == "mhtml" || ext.is_empty() {
        return false;
    }
    if let Some(note) = &f.format_note {
        if note.to_lowercase().contains("storyboard") {
            return false;
        }
    }
    let has_video = f
        .vcodec
        .as_deref()
        .map(|c| !c.is_empty() && c != "none")
        .unwrap_or(false);
    let has_audio = f
        .acodec
        .as_deref()
        .map(|c| !c.is_empty() && c != "none")
        .unwrap_or(false);
    has_video || has_audio
}

pub fn filter_and_map_formats(raw_formats: &[YtDlpFormat]) -> Vec<FormatOption> {
    let mut out = Vec::new();
    for f in raw_formats {
        if !is_valid_format(f) {
            continue;
        }
        let Some(format_id) = f.format_id.clone() else {
            continue;
        };
        let ext = f.ext.clone().unwrap_or_else(|| "mp4".into());
        let vcodec = f.vcodec.clone().filter(|c| c != "none");
        let acodec = f.acodec.clone().filter(|c| c != "none");

        let kind = match (vcodec.is_some(), acodec.is_some()) {
            (true, true) => FormatKind::VideoAudio,
            (true, false) => FormatKind::VideoOnly,
            (false, true) => FormatKind::AudioOnly,
            (false, false) => continue,
        };

        let label = match kind {
            FormatKind::VideoAudio => {
                let res = f
                    .height
                    .map(|h| format!("{h}p"))
                    .unwrap_or_else(|| "Video".into());
                format!("{res} · {} (video+audio)", ext.to_uppercase())
            }
            FormatKind::VideoOnly => {
                let res = f
                    .height
                    .map(|h| format!("{h}p"))
                    .unwrap_or_else(|| "Video".into());
                let fps_part = f
                    .fps
                    .filter(|fps| *fps > 30.0)
                    .map(|fps| format!(" {}fps", fps.round() as u32))
                    .unwrap_or_default();
                format!(
                    "{res}{fps_part} · {} (video, auto-merge audio)",
                    ext.to_uppercase()
                )
            }
            FormatKind::AudioOnly => {
                format!(
                    "Audio only · {} ({})",
                    ext.to_uppercase(),
                    acodec.as_deref().unwrap_or("audio")
                )
            }
            FormatKind::Image => "Image".into(),
        };

        let (filesize_bytes, is_estimated_size) = match (f.filesize, f.filesize_approx) {
            (Some(exact), _) => (Some(exact), false),
            (None, Some(approx)) => (Some(approx), true),
            (None, None) => (None, false),
        };

        out.push(FormatOption {
            format_id,
            label,
            ext,
            kind,
            width: f.width,
            height: f.height,
            fps: f.fps,
            vcodec,
            acodec,
            filesize_bytes,
            is_estimated_size,
        });
    }

    out.sort_by(|a, b| {
        let rank = |k: FormatKind| match k {
            FormatKind::VideoAudio => 0,
            FormatKind::VideoOnly => 1,
            FormatKind::AudioOnly => 2,
            FormatKind::Image => 3,
        };
        rank(a.kind)
            .cmp(&rank(b.kind))
            .then_with(|| b.height.unwrap_or(0).cmp(&a.height.unwrap_or(0)))
    });
    out
}

fn format_js_runtime_arg(node_exe: Option<&Path>) -> Option<String> {
    node_exe.map(|p| format!("node:{}", p.to_string_lossy()))
}

pub async fn inspect_url(
    yt_dlp_exe: &Path,
    node_exe: Option<&Path>,
    url: &str,
) -> Result<MediaInfo, EngineError> {
    let mut args = vec![
        "--dump-single-json".to_string(),
        "--flat-playlist".to_string(),
        "--playlist-items".to_string(),
        "1:25".to_string(),
    ];
    if let Some(rt) = format_js_runtime_arg(node_exe) {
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

    let parsed: YtDlpJson = serde_json::from_str(&out.stdout).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            out.exit_code,
            "Failed to parse yt-dlp metadata JSON.",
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

    let is_playlist = parsed.media_type.as_deref() == Some("playlist");
    let kind = if is_playlist {
        MediaKind::Playlist
    } else {
        MediaKind::Video
    };

    let extractor_key = parsed.extractor_key.or(parsed.extractor);
    let platform = extractor_key
        .as_deref()
        .unwrap_or("generic")
        .to_string();

    let formats = filter_and_map_formats(&parsed.formats);
    let items = parsed
        .entries
        .into_iter()
        .filter_map(|e| {
            let id = e.id?;
            let item_url = e.webpage_url.or(e.url).unwrap_or_default();
            Some(MediaItemSummary {
                id,
                title: e.title.unwrap_or_else(|| "Untitled item".into()),
                url: item_url,
                duration_seconds: e.duration,
                thumbnail_url: None,
            })
        })
        .collect();

    Ok(MediaInfo {
        engine_id: EngineId::YtDlp,
        platform,
        extractor_key,
        source_url: url.to_string(),
        kind,
        id: parsed.id.unwrap_or_else(|| "unknown".into()),
        title: parsed.title.unwrap_or_else(|| "Untitled Media".into()),
        uploader: parsed.uploader.or(parsed.channel),
        duration_seconds: parsed.duration,
        thumbnail_url: parsed.thumbnail,
        formats,
        items,
        warnings,
    })
}

pub fn parse_progress_line(
    line: &str,
    job_id: &str,
    stream_label: Option<String>,
) -> Option<DownloadProgress> {
    let rest = line.strip_prefix("COSMIC_PROG:")?;
    let parts: Vec<&str> = rest.split('|').collect();
    if parts.len() < 6 {
        return None;
    }

    let parse_opt_u64 = |s: &str| -> Option<u64> {
        let t = s.trim();
        if t.is_empty() || t == "NA" || t == "None" {
            None
        } else {
            t.parse::<f64>().ok().map(|v| v.max(0.0) as u64)
        }
    };
    let parse_opt_f64 = |s: &str| -> Option<f64> {
        let t = s.trim();
        if t.is_empty() || t == "NA" || t == "None" {
            None
        } else {
            t.parse::<f64>().ok()
        }
    };

    let status = parts[0].trim();
    let downloaded_bytes = parse_opt_u64(parts[1]);
    let total_exact = parse_opt_u64(parts[2]);
    let total_est = parse_opt_u64(parts[3]);
    let total_bytes = total_exact.or(total_est);
    let speed_bytes_per_sec = parse_opt_f64(parts[4]);
    let eta_seconds = parse_opt_u64(parts[5]);

    let percent = match (downloaded_bytes, total_bytes) {
        (Some(d), Some(t)) if t > 0 => Some(((d as f64 / t as f64) * 100.0).min(100.0)),
        _ if status == "finished" => Some(100.0),
        _ => None,
    };

    let stage = if status == "finished" {
        JobStage::PostProcessing
    } else {
        JobStage::Downloading
    };

    Some(DownloadProgress {
        job_id: job_id.to_string(),
        engine_id: EngineId::YtDlp,
        stage,
        stream_label,
        downloaded_bytes,
        total_bytes,
        percent,
        speed_bytes_per_sec,
        eta_seconds,
        message: if status == "finished" {
            Some("Stream downloaded; finalizing container...".into())
        } else {
            None
        },
    })
}

fn find_thumbnail_for_media(media_path: &Path) -> Option<String> {
    let parent = media_path.parent()?;
    let stem = media_path.file_stem()?.to_string_lossy();
    for ext in ["webp", "jpg", "jpeg", "png"] {
        let candidate = parent.join(format!("{stem}.{ext}"));
        if candidate.is_file() {
            return Some(candidate.to_string_lossy().into_owned());
        }
    }
    None
}

fn now_unix_iso_fallback() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Waits until `cancel_rx` receives `true`; if the sender is dropped, pends forever without spinning.
pub(crate) async fn wait_for_cancel(cancel_rx: &mut watch::Receiver<bool>) {
    loop {
        if *cancel_rx.borrow() {
            return;
        }
        match cancel_rx.changed().await {
            Ok(()) => {
                if *cancel_rx.borrow() {
                    return;
                }
            }
            Err(_) => {
                std::future::pending::<()>().await;
            }
        }
    }
}

/// Terminates a spawned engine process and all of its descendant workers (e.g. PyInstaller child & ffmpeg)
/// so file handles on `.part` / output files are released before returning from pause/cancel.
pub(crate) async fn kill_process_tree(child: &mut Child) {
    #[cfg(windows)]
    if let Some(pid) = child.id() {
        let mut tk = Command::new("taskkill.exe");
        tk.args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW);
        let _ = tk.status().await;
    }
    let _ = child.kill().await;
    let _ = child.wait().await;
}

pub fn build_download_format_args(request: &DownloadRequest) -> Result<Vec<String>, EngineError> {
    let mut args = Vec::new();

    if request.extract_audio_only {
        args.push("-x".to_string());
        if let Some(fmt) = request
            .audio_format
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            args.push("--audio-format".to_string());
            args.push(fmt.to_string());
        }
        if let Some(q) = request
            .audio_quality
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            args.push("--audio-quality".to_string());
            args.push(q.to_string());
        }
        return Ok(args);
    }

    let target_container = request
        .container
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("mp4");

    match target_container {
        "mp4" | "webm" | "mkv" => {}
        other => {
            return Err(EngineError::new(
                ErrorCategory::ProcessFailed,
                Some(EngineId::YtDlp),
                None,
                format!("Unsupported output container '{other}'."),
                "Container must be one of: mp4, webm, mkv",
                true,
            ));
        }
    }

    if let Some(fmt_id) = request
        .format_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.push("-f".to_string());
        let selector = match target_container {
            "mp4" => format!("{fmt_id}+bestaudio[ext=m4a]/{fmt_id}+bestaudio/{fmt_id}"),
            "webm" => format!(
                "{fmt_id}+bestaudio[acodec~='^(opus|vorbis)']/{fmt_id}+bestaudio[ext=webm]/{fmt_id}"
            ),
            "mkv" => format!("{fmt_id}+bestaudio/{fmt_id}"),
            _ => unreachable!(),
        };
        args.push(selector);
        args.push("--merge-output-format".to_string());
        args.push(target_container.to_string());
    } else if let Some(h) = request.max_height {
        args.push("-f".to_string());
        match target_container {
            "mp4" => {
                args.push(format!(
                    "bv*[height<={h}][vcodec^=avc1]+ba[ext=m4a]/bv*[height<={h}][ext=mp4]+ba[ext=m4a]/bv*[height<={h}]+ba/b[height<={h}]/bv*+ba/b"
                ));
                args.push("--merge-output-format".to_string());
                args.push("mp4".to_string());
            }
            "webm" => {
                args.push(format!(
                    "bv*[height<={h}][vcodec~='^(vp0?8|vp0?9|av01)']+ba[acodec~='^(opus|vorbis)']/bv*[height<={h}][ext=webm]+ba[ext=webm]/bv*[height<={h}]+ba/b[height<={h}]/bv*+ba/b"
                ));
                args.push("--recode-video".to_string());
                args.push("webm".to_string());
            }
            "mkv" => {
                args.push(format!("bv*[height<={h}]+ba/b[height<={h}]/bv*+ba/b"));
                args.push("--merge-output-format".to_string());
                args.push("mkv".to_string());
            }
            _ => unreachable!(),
        }
    } else {
        args.push("-f".to_string());
        match target_container {
            "mp4" => {
                args.push(
                    "bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b".to_string(),
                );
                args.push("--merge-output-format".to_string());
                args.push("mp4".to_string());
            }
            "webm" => {
                args.push(
                    "bv*[vcodec~='^(vp0?8|vp0?9|av01)']+ba[acodec~='^(opus|vorbis)']/bv*[ext=webm]+ba[ext=webm]/bv*+ba/b".to_string(),
                );
                args.push("--recode-video".to_string());
                args.push("webm".to_string());
            }
            "mkv" => {
                args.push("bv*+ba/b".to_string());
                args.push("--merge-output-format".to_string());
                args.push("mkv".to_string());
            }
            _ => unreachable!(),
        }
    }

    Ok(args)
}

pub async fn download<F>(
    yt_dlp_exe: &Path,
    ffmpeg_exe: Option<&Path>,
    ffprobe_exe: Option<&Path>,
    node_exe: Option<&Path>,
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
            Some(EngineId::YtDlp),
            None,
            "Download cancelled by user.",
            "Cancelled before launch",
            true,
        ));
    }

    let format_args = build_download_format_args(request)?;
    let output_template = output_dir.join("%(title).120B [%(id)s].%(ext)s");
    let mut args = vec![
        "--newline".to_string(),
        "--progress-template".to_string(),
        "COSMIC_PROG:%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s".to_string(),
        "--print".to_string(),
        "after_move:COSMIC_FILE:%(filepath)s".to_string(),
        "-o".to_string(),
        output_template.to_string_lossy().into_owned(),
    ];

    if let Some(items) = request
        .playlist_items
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        args.push("--playlist-items".to_string());
        args.push(items.to_string());
    } else {
        args.push("--no-playlist".to_string());
    }

    if let Some(rt) = format_js_runtime_arg(node_exe) {
        args.push("--js-runtimes".to_string());
        args.push(rt);
    }

    if let Some(ff) = ffmpeg_exe.and_then(|p| executable_parent_dir(p)) {
        args.push("--ffmpeg-location".to_string());
        args.push(ff);
    }

    if request.include_thumbnail {
        args.push("--write-thumbnail".to_string());
    }

    args.extend(format_args);
    args.push(request.source_url.clone());

    let mut child = build_safe_command(yt_dlp_exe, &args).spawn().map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            None,
            "Failed to launch yt-dlp for download.",
            format!("Spawn error: {e}"),
            true,
        )
    })?;

    let stdout = child.stdout.take().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            None,
            "Failed to capture yt-dlp stdout.",
            "Missing stdout pipe",
            true,
        )
    })?;
    let stderr = child.stderr.take().ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            None,
            "Failed to capture yt-dlp stderr.",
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
    let mut stream_index: usize = 0;

    loop {
        tokio::select! {
            _ = wait_for_cancel(&mut cancel_rx) => {
                kill_process_tree(&mut child).await;
                return Err(EngineError::new(
                    ErrorCategory::Cancelled,
                    Some(EngineId::YtDlp),
                    None,
                    "Download cancelled by user.",
                    "Cancelled via cancel_download",
                    true,
                ));
            }
            next = stdout_lines.next_line() => {
                match next {
                    Ok(Some(line)) => {
                        if let Some(path_str) = line.strip_prefix("COSMIC_FILE:") {
                            let p = PathBuf::from(path_str.trim());
                            if p.exists() {
                                final_file = Some(p);
                            }
                        } else if let Some(prog) = parse_progress_line(&line, &request.job_id, Some(format!("stream {}", stream_index + 1))) {
                            if prog.stage == JobStage::PostProcessing {
                                stream_index += 1;
                            }
                            on_progress(prog);
                        } else if line.contains("[Merger]")
                            || line.contains("[ExtractAudio]")
                            || line.contains("[VideoConvertor]")
                            || line.contains("[VideoRemuxer]")
                        {
                            on_progress(DownloadProgress {
                                job_id: request.job_id.clone(),
                                engine_id: EngineId::YtDlp,
                                stage: JobStage::PostProcessing,
                                stream_label: Some("FFmpeg mux".into()),
                                downloaded_bytes: None,
                                total_bytes: None,
                                percent: Some(100.0),
                                speed_bytes_per_sec: None,
                                eta_seconds: None,
                                message: Some(line.trim().to_string()),
                            });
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
            Some(EngineId::YtDlp),
            None,
            "Failed while waiting for yt-dlp to exit.",
            format!("Wait error: {e}"),
            true,
        )
    })?;

    let stderr_lines = stderr_task.await.unwrap_or_default();
    let warnings: Vec<String> = stderr_lines
        .iter()
        .filter(|l| l.trim_start().starts_with("WARNING:"))
        .cloned()
        .collect();

    if !status.success() {
        return Err(classify_stderr_error(
            EngineId::YtDlp,
            status.code(),
            &stderr_lines.join("\n"),
        ));
    }

    let file_path = final_file.ok_or_else(|| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            Some(EngineId::YtDlp),
            status.code(),
            "yt-dlp finished but the output file path could not be verified.",
            "COSMIC_FILE marker missing",
            true,
        )
    })?;

    let size_bytes = std::fs::metadata(&file_path)
        .map(|m| m.len())
        .unwrap_or(0);
    let file_name = file_path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "downloaded_media".into());
    let extension = file_path
        .extension()
        .map(|e| e.to_string_lossy().into_owned())
        .unwrap_or_default();
    let thumbnail_path = find_thumbnail_for_media(&file_path);

    let verified = if let Some(probe) = ffprobe_exe {
        on_progress(DownloadProgress {
            job_id: request.job_id.clone(),
            engine_id: EngineId::Ffprobe,
            stage: JobStage::Verifying,
            stream_label: Some("FFprobe".into()),
            downloaded_bytes: Some(size_bytes),
            total_bytes: Some(size_bytes),
            percent: Some(100.0),
            speed_bytes_per_sec: None,
            eta_seconds: None,
            message: Some("Verifying output container and streams with FFprobe...".into()),
        });
        Some(verify_media_with_ffprobe(probe, &file_path).await?)
    } else {
        None
    };

    on_progress(DownloadProgress {
        job_id: request.job_id.clone(),
        engine_id: EngineId::YtDlp,
        stage: JobStage::Completed,
        stream_label: None,
        downloaded_bytes: Some(size_bytes),
        total_bytes: Some(size_bytes),
        percent: Some(100.0),
        speed_bytes_per_sec: None,
        eta_seconds: Some(0),
        message: Some("Download and verification complete.".into()),
    });

    Ok(CompletedFile {
        job_id: request.job_id.clone(),
        engine_id: EngineId::YtDlp,
        file_path: file_path.to_string_lossy().into_owned(),
        file_name,
        extension,
        size_bytes,
        media_kind: if request.extract_audio_only {
            MediaKind::Audio
        } else {
            MediaKind::Video
        },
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
    fn filters_storyboards_and_mhtml() {
        let raw = vec![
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
                format_id: Some("18".into()),
                ext: Some("mp4".into()),
                format_note: Some("360p".into()),
                width: Some(640),
                height: Some(360),
                fps: Some(30.0),
                vcodec: Some("avc1".into()),
                acodec: Some("mp4a.40.2".into()),
                filesize: Some(1_000_000),
                filesize_approx: None,
            },
        ];

        let mapped = filter_and_map_formats(&raw);
        assert_eq!(mapped.len(), 1);
        assert_eq!(mapped[0].format_id, "18");
        assert_eq!(mapped[0].kind, FormatKind::VideoAudio);
    }

    #[test]
    fn parses_progress_with_na_totals() {
        let line = "COSMIC_PROG:downloading|64512|NA|129024|41269.5|2";
        let p = parse_progress_line(line, "job-1", Some("stream 1".into())).unwrap();
        assert_eq!(p.downloaded_bytes, Some(64512));
        assert_eq!(p.total_bytes, Some(129024));
        assert!((p.percent.unwrap() - 50.0).abs() < 0.1);
        assert_eq!(p.eta_seconds, Some(2));
    }

    #[test]
    fn builds_container_safe_format_args() {
        let base = DownloadRequest::default();

        // Default (mp4, Best)
        let args = build_download_format_args(&base).unwrap();
        assert_eq!(
            args,
            vec![
                "-f",
                "bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/bv*+ba/b",
                "--merge-output-format",
                "mp4",
            ]
        );

        // MP4 with max_height
        let mp4_1080 = DownloadRequest {
            container: Some("mp4".into()),
            max_height: Some(1080),
            ..Default::default()
        };
        let args = build_download_format_args(&mp4_1080).unwrap();
        assert_eq!(args[0], "-f");
        assert!(args[1].contains("height<=1080"));
        assert!(args[1].contains("vcodec^=avc1"));
        assert_eq!(args[2], "--merge-output-format");
        assert_eq!(args[3], "mp4");

        // WebM with max_height uses --recode-video webm fallback safety
        let webm_720 = DownloadRequest {
            container: Some("webm".into()),
            max_height: Some(720),
            ..Default::default()
        };
        let args = build_download_format_args(&webm_720).unwrap();
        assert_eq!(args[0], "-f");
        assert!(args[1].contains("height<=720"));
        assert!(args[1].contains("vp0?8|vp0?9|av01"));
        assert_eq!(args[2], "--recode-video");
        assert_eq!(args[3], "webm");

        // WebM with explicit native format_id uses --merge-output-format webm
        let webm_fmt = DownloadRequest {
            container: Some("webm".into()),
            format_id: Some("248".into()),
            ..Default::default()
        };
        let args = build_download_format_args(&webm_fmt).unwrap();
        assert_eq!(
            args[1],
            "248+bestaudio[acodec~='^(opus|vorbis)']/248+bestaudio[ext=webm]/248"
        );
        assert_eq!(args[2], "--merge-output-format");
        assert_eq!(args[3], "webm");

        // MKV best
        let mkv = DownloadRequest {
            container: Some("mkv".into()),
            ..Default::default()
        };
        let args = build_download_format_args(&mkv).unwrap();
        assert_eq!(args, vec!["-f", "bv*+ba/b", "--merge-output-format", "mkv"]);

        // Audio extraction with quality
        let audio = DownloadRequest {
            extract_audio_only: true,
            audio_format: Some("mp3".into()),
            audio_quality: Some("320K".into()),
            ..Default::default()
        };
        let args = build_download_format_args(&audio).unwrap();
        assert_eq!(
            args,
            vec!["-x", "--audio-format", "mp3", "--audio-quality", "320K"]
        );

        // Invalid container rejected
        let invalid = DownloadRequest {
            container: Some("avi".into()),
            ..Default::default()
        };
        assert!(build_download_format_args(&invalid).is_err());
    }
}
