use std::path::{Path, PathBuf};
use std::process::Stdio;
use tokio::process::Command;
use url::Url;

use crate::types::{EngineError, EngineId, ErrorCategory};

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Validates that user-supplied URLs use http or https and contain a valid host.
pub fn validate_http_url(raw: &str) -> Result<Url, EngineError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(EngineError::new(
            ErrorCategory::InvalidUrl,
            None,
            None,
            "URL cannot be empty.",
            "Empty URL input",
            true,
        ));
    }
    let parsed = Url::parse(trimmed).map_err(|e| {
        EngineError::new(
            ErrorCategory::InvalidUrl,
            None,
            None,
            "Please enter a valid http:// or https:// media URL.",
            format!("URL parse error: {e}"),
            true,
        )
    })?;

    match parsed.scheme() {
        "http" | "https" if parsed.has_host() => Ok(parsed),
        _ => Err(EngineError::new(
            ErrorCategory::InvalidUrl,
            None,
            None,
            "Only http:// and https:// URLs with a valid host are supported.",
            format!("Rejected URL scheme/host: {trimmed}"),
            true,
        )),
    }
}

/// Validates and normalizes an output directory path.
pub fn validate_output_dir(raw: &str) -> Result<PathBuf, EngineError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(EngineError::new(
            ErrorCategory::ProcessFailed,
            None,
            None,
            "Download destination folder cannot be empty.",
            "Empty output_dir",
            true,
        ));
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err(EngineError::new(
            ErrorCategory::ProcessFailed,
            None,
            None,
            "Download destination must be an absolute folder path.",
            format!("Relative path rejected: {trimmed}"),
            true,
        ));
    }
    std::fs::create_dir_all(&path).map_err(|e| {
        EngineError::new(
            ErrorCategory::ProcessFailed,
            None,
            None,
            "Unable to create or access the selected download folder.",
            format!("create_dir_all failed for {trimmed}: {e}"),
            true,
        )
    })?;
    Ok(path)
}

/// Constructs a safe child process command without invoking a shell.
pub fn build_safe_command(executable: &Path, args: &[String]) -> Command {
    let mut cmd = Command::new(executable);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

pub struct CommandOutput {
    pub exit_code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

/// Runs a binary safely with explicit arguments and separated stdout/stderr streams.
pub async fn run_command_captured(
    executable: &Path,
    args: &[String],
    engine_id: EngineId,
) -> Result<CommandOutput, EngineError> {
    let output = build_safe_command(executable, args)
        .output()
        .await
        .map_err(|e| {
            EngineError::new(
                ErrorCategory::ProcessFailed,
                Some(engine_id),
                None,
                format!("Failed to launch {}.", engine_id.as_str()),
                format!("Launch error for {}: {e}", executable.display()),
                true,
            )
        })?;

    Ok(CommandOutput {
        exit_code: output.status.code(),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    })
}

pub fn classify_stderr_error(
    engine_id: EngineId,
    exit_code: Option<i32>,
    stderr: &str,
) -> EngineError {
    let lower = stderr.to_lowercase();
    let (category, summary): (ErrorCategory, String) = if lower.contains("unsupported url") {
        (
            ErrorCategory::UnsupportedUrl,
            format!("{} does not support this URL.", engine_id.as_str()),
        )
    } else if lower.contains("http error 404") || lower.contains("video unavailable") {
        (
            ErrorCategory::NotFound,
            "The requested media could not be found or is unavailable.".into(),
        )
    } else if lower.contains("drm") || lower.contains("widevine") {
        (
            ErrorCategory::DrmProtected,
            "This media is DRM-protected. Cosmic Downloader does not bypass DRM.".into(),
        )
    } else if lower.contains("there is no video in this post") {
        (
            ErrorCategory::AuthRequired,
            "Instagram image/carousel posts and private accounts require authenticated session cookies (Instagram API returns 401 Unauthorized without login). Public Instagram Reels are supported without login.".into(),
        )
    } else if lower.contains("sign in")
        || lower.contains("cookies")
        || lower.contains("private")
        || lower.contains("403")
        || lower.contains("401")
    {
        (
            ErrorCategory::AuthRequired,
            "Authentication or login session is required to access this media.".into(),
        )
    } else if lower.contains("timed out")
        || lower.contains("getaddrinfo")
        || lower.contains("connection")
        || lower.contains("network")
    {
        (
            ErrorCategory::NetworkError,
            "A network error interrupted the media request.".into(),
        )
    } else {
        (
            ErrorCategory::ProcessFailed,
            format!("{} exited with an error.", engine_id.as_str()),
        )
    };

    let snippet: String = stderr.lines().rev().take(6).collect::<Vec<_>>().into_iter().rev().collect::<Vec<_>>().join("\n");

    EngineError::new(
        category,
        Some(engine_id),
        exit_code,
        summary,
        if snippet.is_empty() {
            stderr.to_string()
        } else {
            snippet
        },
        true,
    )
}
