use std::path::Path;

use serde::Deserialize;

use crate::process::run_command_captured;
use crate::types::{EngineError, EngineId, ErrorCategory, VerifiedMediaReport, VerifiedStreamInfo};

#[derive(Debug, Deserialize)]
struct FfprobeOutput {
    format: Option<FfprobeFormat>,
    #[serde(default)]
    streams: Vec<FfprobeStream>,
}

#[derive(Debug, Deserialize)]
struct FfprobeFormat {
    format_name: Option<String>,
    duration: Option<String>,
    bit_rate: Option<String>,
}

#[derive(Debug, Deserialize)]
struct FfprobeStream {
    codec_type: Option<String>,
    codec_name: Option<String>,
    width: Option<u32>,
    height: Option<u32>,
    sample_rate: Option<String>,
}

pub async fn verify_media_with_ffprobe(
    ffprobe_exe: &Path,
    media_file: &Path,
) -> Result<VerifiedMediaReport, EngineError> {
    if !media_file.is_file() {
        return Err(EngineError::new(
            ErrorCategory::VerificationFailed,
            Some(EngineId::Ffprobe),
            None,
            "Downloaded media file was not found on disk for verification.",
            format!("Missing file: {}", media_file.display()),
            true,
        ));
    }

    let args = vec![
        "-v".to_string(),
        "quiet".to_string(),
        "-print_format".to_string(),
        "json".to_string(),
        "-show_format".to_string(),
        "-show_streams".to_string(),
        media_file.to_string_lossy().into_owned(),
    ];

    let out = run_command_captured(ffprobe_exe, &args, EngineId::Ffprobe).await?;
    if out.exit_code != Some(0) {
        return Err(EngineError::new(
            ErrorCategory::VerificationFailed,
            Some(EngineId::Ffprobe),
            out.exit_code,
            "FFprobe failed to inspect the downloaded media file.",
            out.stderr,
            true,
        ));
    }

    let parsed: FfprobeOutput = serde_json::from_str(&out.stdout).map_err(|e| {
        EngineError::new(
            ErrorCategory::VerificationFailed,
            Some(EngineId::Ffprobe),
            out.exit_code,
            "FFprobe returned unreadable metadata.",
            format!("JSON error: {e}"),
            true,
        )
    })?;

    if parsed.streams.is_empty() {
        return Err(EngineError::new(
            ErrorCategory::VerificationFailed,
            Some(EngineId::Ffprobe),
            out.exit_code,
            "FFprobe found no valid audio or video streams in the file.",
            out.stdout,
            true,
        ));
    }

    let format_name = parsed
        .format
        .as_ref()
        .and_then(|f| f.format_name.clone())
        .unwrap_or_else(|| "unknown".to_string());
    let duration_seconds = parsed
        .format
        .as_ref()
        .and_then(|f| f.duration.as_deref())
        .and_then(|d| d.parse::<f64>().ok());
    let bit_rate = parsed
        .format
        .as_ref()
        .and_then(|f| f.bit_rate.as_deref())
        .and_then(|b| b.parse::<u64>().ok());

    let streams = parsed
        .streams
        .into_iter()
        .map(|s| VerifiedStreamInfo {
            codec_type: s.codec_type.unwrap_or_else(|| "unknown".into()),
            codec_name: s.codec_name.unwrap_or_else(|| "unknown".into()),
            width: s.width,
            height: s.height,
            sample_rate: s.sample_rate,
        })
        .collect();

    Ok(VerifiedMediaReport {
        format_name,
        duration_seconds,
        bit_rate,
        streams,
    })
}
