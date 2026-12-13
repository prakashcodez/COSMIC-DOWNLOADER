@echo off
setlocal
cd /d "%~dp0"
echo Starting Cosmic Downloader Browser UI Preview (http://127.0.0.1:1420)...
echo NOTE: Browser preview shows live React/CSS changes only.
echo Local Rust/yt-dlp/FFmpeg execution requires START_DEV.bat or Cosmic Downloader.exe.
echo.
start "" "http://127.0.0.1:1420"
call npm run dev
if errorlevel 1 (
  echo.
  echo Vite preview exited with an error. Press any key to close...
  pause >nul
)
