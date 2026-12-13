# Cosmic Downloader — Workspace Rules

## 1. Engine & Process Execution (Rust / Cosmic Media Core)
- Never merge `stderr` into `stdout` when running `yt-dlp` or `gallery-dl` with `--dump-single-json` / `-j`; `yt-dlp` emits `WARNING:` lines (such as `yt-dlp-ejs` notices) on `stderr` that break JSON parsing if combined.
- Always invoke external binaries (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`) with explicit argument arrays and `CREATE_NO_WINDOW`, never shell string interpolation.
- Filter out `ext == "mhtml"` and `storyboard` entries before presenting video formats; never hardcode resolutions.
- Never modify, overwrite, or delete externally detected system engines (`Python312`, `WinGet`, `nodejs`).

## 2. Tauri v2 & Windows WebView2 UI
- Do not set a hard `min-width` (e.g. `920px`) on `html`, `body`, or `#root` in CSS; at 125%+ Windows DPI scaling, `tauri.conf.json`'s logical `minWidth` maps to narrower CSS viewports and hard CSS min-widths cause horizontal clipping.
- Use native Rust/Win32 clipboard IPC (`read_clipboard_text`) rather than relying solely on WebView2 `navigator.clipboard.readText()`, which can fail silently without browser clipboard permissions.
- Keep hero text/input columns bounded (e.g. `max-width: min(600px, 56%)`) or stack action buttons cleanly so primary controls never overlap right-aligned hero artwork.
- On release rebuilds (`npm run tauri build -- --no-bundle`), stop any running `cosmic-downloader.exe` first so Windows does not fail with `Access is denied (os error 5)`.

## 3. Visual Verification
- Verify UI changes with real Tauri `PrintWindow` screenshots in both Light and Dark themes after CSS transitions settle, and inspect the actual PNGs before claiming completion.
