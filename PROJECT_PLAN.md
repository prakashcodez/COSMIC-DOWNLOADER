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

## Phase 1: Tauri + React Shell & Cosmic Media Core Foundation
- **Prerequisites:** Install Rust (`rustup`), MSVC C++ Build Tools, and initialize `package.json` + `src-tauri/`.
- **Scope:**
  - Implement `crates/cosmic-media-core` with `EngineCapabilities`, binary discovery (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, JS runtime), and safe process execution.
  - Build the Cosmic Cutz-aligned desktop shell (`TitleBar`, `Sidebar`, dark/light theme toggle, real Engine Status indicator) with zero mock data.
- **Acceptance Criteria:**
  - `cargo test` passes for `cosmic-media-core` unit tests (argument building, error mapping, progress parsing).
  - App launches in Tauri (`920×620` min size), displays real detected engine versions/warnings in the UI, and switches dark/light themes cleanly.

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
