# Cosmic Downloader — Phased Project Plan (`PROJECT_PLAN.md`)

**Goal:** Build a reliable, free, open-source, local-first Windows desktop media downloader that shares Cosmic Cutz's visual identity and integrates cleanly with Cosmic Cutz via the reusable **Cosmic Media Core**.

---

## Phase 0: Research and Technical Foundation *(Current Phase)*
- **Scope:** Design system analysis, stack evaluation, reference repo & license review, live engine testing (`yt-dlp`, `gallery-dl`, `ffmpeg`), Cosmic Media Core architecture, Git & project initialization, and documentation.
- **Acceptance Criteria:**
  - `DESIGN_SYSTEM.md`, `ENGINE_CAPABILITIES.md`, `ARCHITECTURE.md`, `THIRD_PARTY_NOTICES.md`, `PROJECT_PLAN.md`, `DEVELOPMENT_CHECKLIST.md` created and grounded in verified evidence.
  - Git repository initialized with clean `.gitignore` and Phase 0 checkpoint.
  - No premature full-app implementation or unnecessary dependencies.

---

## Phase 1A: Technical Foundation & Engine Integration *(Completed)*
- **Scope:**
  - Installed minimal Rust (`1.100.1`), VS 2022 Build Tools (`17.14.46`), and Windows SDK (`10.0.26100.0`).
  - Initialized Vite + React + TypeScript + Tauri v2 desktop project and preserved 9 design reference images in `design-references/`.
  - Implemented `crates/cosmic-media-core` with `EngineOwnership` (`managed`, `external`, `missing`, `incompatible`), `%LOCALAPPDATA%\CosmicDownloader` storage reporting ([STORAGE_ARCHITECTURE.md](STORAGE_ARCHITECTURE.md)), URL inspection, download streaming, and `ffprobe` verification.
  - Built minimal Phase 1A technical verification harness (`src/App.tsx`).
- **Acceptance Criteria (Verified):**
  - `cargo test` passes (`5/5`), `npm run build` passes, `cosmic-downloader.exe` release binary builds (`8.97 MB`), live Tauri app detects all 5 external tools, inspects `jNQXAC9IVRw`, downloads + merges `.mp4` (`746,207` bytes) + `.webp` thumbnail, and verifies `h264` + `aac` streams via `ffprobe`.

## Phase 1B: Design System & Application Shell
- **Scope:**
  - Implement Cosmic Blue design tokens (`Light`, `Dark`, `Follow System`), Windows system typography, 4-tab sidebar (`Home`, `Explore`, `Downloads`, `Gallery`), title bar, and top-right Settings trigger.
- **Acceptance Criteria:**
  - App shell matches approved visual direction in both Light and Dark themes across `920×620` minimum and desktop sizes without clipping.

---

## Phase 2: URL Inspection & Single-Media Download (`yt-dlp` + `FFmpeg`)
- **Scope:**
  - Implement `YtDlpAdapter::inspect_url` (`--dump-single-json` with `stdout`/`stderr` separation and storyboard filtering).
  - Implement `YtDlpAdapter::download` with live `DownloadProgress` events, cancellation (`kill`), thumbnail saving, and `ffprobe` output verification.
  - Build capability-driven format/resolution/audio-extraction selector UI.
- **Acceptance Criteria:**
  - Inspecting a valid public video URL displays real title, thumbnail, duration, and dynamically populated format options.
  - Downloading produces a playable file verified on disk; progress updates in real time; cancelling cleans up or stops cleanly; invalid URLs show structured `EngineError`.

---

## Phase 3: Multi-Engine (`gallery-dl`), Queue & SQLite Persistence
- **Scope:**
  - Implement `GalleryDlAdapter` (`-j` metadata + gallery/image download).
  - Add download queue management (concurrent limit, pause/cancel/retry) and SQLite persistence (`rusqlite` / `tauri-plugin-sql`) for history and user settings (output folder, cookies/runtime preferences).
- **Acceptance Criteria:**
  - Image/gallery URLs route to `gallery-dl` and video URLs route to `yt-dlp` cleanly.
  - Download history and settings survive app restart; queue handles errors without crashing.

---

## Phase 4: Playlists, Batching, Polish & Cosmic Cutz Integration Prep
- **Scope:**
  - Playlist/gallery item selection (`--playlist-items`, `--range`), batch URL intake, accessibility & WCAG 2.2 AA contrast audit in both themes, and `cosmic-media-core` integration guide/API for **Cosmic Cutz**.
- **Acceptance Criteria:**
  - Partial playlist/gallery downloads work end-to-end.
  - Keyboard navigation, focus indicators, and light/dark contrast pass manual verification.
  - `cosmic-media-core` builds and tests independently for Cosmic Cutz reuse.
