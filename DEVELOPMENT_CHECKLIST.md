# Cosmic Downloader — Development Checklist (`DEVELOPMENT_CHECKLIST.md`)

## Phase 0: Research and Technical Foundation
- [x] Inspect Cosmic Cutz design system (`COSMIC CUTZ` tokens, layout, components, `cosmic-cutz-design-product-guide.md`)
- [x] Evaluate proposed stack (React, TypeScript, Vite, Tauri, Rust, SQLite) and identify local build prerequisites
- [x] Shallow-clone and inspect licenses of all 6 reference repositories outside app source
- [x] Live-test `yt-dlp` (metadata, formats, playlist, progress, thumbnail, error handling)
- [x] Live-test `gallery-dl` (extractors, JSON metadata, image download, error handling)
- [x] Live-test `ffmpeg` and `ffprobe` (inspection, muxing, audio extraction)
- [x] Design Cosmic Media Core data contracts and safe process execution rules
- [x] Initialize project skeleton, Git repository, and Phase 0 documentation
- [ ] **Gate:** User review and approval before starting Phase 1

## Phase 1: Tauri + React Shell & Cosmic Media Core Foundation
- [ ] Install Rust (`rustup`) and MSVC C++ Build Tools on Windows
- [ ] Initialize Vite + React + TypeScript frontend and Tauri v2 (`src-tauri/`)
- [ ] Implement `crates/cosmic-media-core` engine discovery & `EngineCapabilities`
- [ ] Implement Cosmic Cutz-matched `TitleBar`, `Sidebar`, and dark/light theme tokens
- [ ] Verify real engine status & versions in UI + passing `cargo test`

## Phase 2: URL Inspection & Single-Media Download
- [ ] Implement `YtDlpAdapter::inspect_url` (with `mhtml`/storyboard filtering)
- [ ] Implement `YtDlpAdapter::download` with streaming `DownloadProgress` and cancellation
- [ ] Verify downloaded media with `ffprobe` and surface `CompletedFile`
- [ ] Build dynamic format/resolution/audio UI from `MediaInfo` (zero hardcoded resolutions)

## Phase 3: Multi-Engine (`gallery-dl`), Queue & SQLite
- [ ] Implement `GalleryDlAdapter` for image and gallery downloads
- [ ] Add download queue with concurrency limit and retry/cancel
- [ ] Add SQLite persistence for history and settings

## Phase 4: Playlists, Polish & Cosmic Cutz Integration
- [ ] Add playlist/gallery range selection and batch URLs
- [ ] Run WCAG 2.2 AA contrast & keyboard navigation audit in both themes
- [ ] Verify `cosmic-media-core` standalone build for Cosmic Cutz integration
