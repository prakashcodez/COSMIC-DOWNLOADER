# Third-Party Notices & License Evaluation (`THIRD_PARTY_NOTICES.md`)

Cosmic Downloader is a free, open-source, local-first Windows desktop application. All external reference repositories were inspected in a separate directory outside the application source tree. **No copyleft source code from reference repositories has been copied into Cosmic Downloader.**

---

## 1. Reference Repositories Evaluated (Phase 0)

| Repository | License | How Cosmic Downloader Uses / Learns From It |
| :--- | :--- | :--- |
| **[yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp)** | **Unlicense** (Public Domain; bundled PyInstaller binaries aggregate third-party licenses in `THIRD_PARTY_LICENSES.txt`) | **Runtime CLI engine.** Invoked as an external process (`yt-dlp.exe`) via `std::process::Command` with argument arrays. Not linked as a library. |
| **[yt-dlp/ejs](https://github.com/yt-dlp/ejs)** | **Unlicense** (Public Domain) | **JS challenge solver** used by `yt-dlp` (`yt-dlp-ejs`) alongside a local JS runtime (`node` or `deno`). |
| **[mikf/gallery-dl](https://github.com/mikf/gallery-dl)** | **GPL-2.0** (Copyleft) | **Runtime CLI engine.** Invoked strictly as an external process (`gallery-dl.exe`). Because it is GPL-2.0, its Python source code is **not** copied or imported into Cosmic Downloader. |
| **[yt-dlp/FFmpeg-Builds](https://github.com/yt-dlp/FFmpeg-Builds)** | **MIT** (build scripts); **GPL-3.0 / LGPL-3.0** (compiled FFmpeg binaries depending on variant) | **Runtime CLI engine.** Invoked as external `ffmpeg.exe` / `ffprobe.exe` processes. If Cosmic Downloader bundles FFmpeg binaries in future installers, the exact GPL/LGPL build license and source-offer obligations must be respected. |
| **[mhogomchungu/media-downloader](https://github.com/mhogomchungu/media-downloader)** | **GPL-2.0** (Copyleft) | **Architectural reference only** (multi-engine extension/plugin abstraction around `yt-dlp` and `gallery-dl`). **Zero source code copied.** |
| **[jely2002/youtube-dl-gui](https://github.com/jely2002/youtube-dl-gui)** | **AGPL-3.0** (Strong Copyleft) | **Architectural reference only** (Tauri + Rust backend managing `yt-dlp` child processes and progress events). **Zero source code copied.** |

---

## 2. Planned Application Dependencies

### Frontend (React + TypeScript + Vite)
- `react`, `react-dom` — **MIT**
- `typescript`, `vite`, `@vitejs/plugin-react` — **MIT**
- `@phosphor-icons/react` — **MIT**
- `@fontsource/inter`, `@fontsource/sora` — **SIL Open Font License 1.1**

### Desktop & Core (Tauri v2 + Rust)
- `tauri` — **MIT / Apache-2.0**
- `serde`, `serde_json`, `tokio` — **MIT / Apache-2.0**
- `rusqlite` / `tauri-plugin-sql` (SQLite, Phase 3+) — **MIT** (SQLite itself is Public Domain)

---

## 3. Distribution Guidelines
- Prefer **official upstream executables** for `yt-dlp`, `gallery-dl`, and `ffmpeg`/`ffprobe` (user-installed, managed in app data, or cleanly attributed if bundled).
- Retain original license files for all bundled fonts, npm packages, Rust crates, and external executables.
