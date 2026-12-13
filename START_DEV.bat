@echo off
setlocal
cd /d "%~dp0"
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
echo Starting Cosmic Downloader (Tauri Dev + Live Frontend HMR)...
echo Close this window or press Ctrl+C to stop the dev server.
echo.
call npm run tauri dev
if errorlevel 1 (
  echo.
  echo Tauri dev exited with an error. Press any key to close...
  pause >nul
)
