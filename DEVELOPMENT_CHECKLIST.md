# Cosmic Downloader — Development Checklist (`DEVELOPMENT_CHECKLIST.md`)

## Phase 0: Research and Technical Foundation
- [x] Inspect Cosmic Cutz design system (`COSMIC CUTZ` tokens, layout, components, `cosmic-cutz-design-product-guide.md`)
- [x] Evaluate proposed stack (React, TypeScript, Vite, Tauri, Rust, SQLite) and identify local build prerequisites
- [x] Shallow-clone and inspect licenses of all 6 reference repositories outside app source
- [x] Live-test `yt-dlp` (metadata, formats, playlist, progress, thumbnail, error handling)
- [x] Live-test `gallery-dl` (extractors, JSON metadata, image download, error handling)
- [x] Live-test `ffmpeg` and `ffprobe` (inspection, muxing, audio extraction)
- [x] Design Cosmic Media Core data contracts and safe process execution rules
- [x] Initialize project skeleton, Git repository, and Phase 0 documentation (`d3474e1`)

## Phase 1A: Technical Foundation & Engine Integration
- [x] Verify environment and install minimal Rust (`1.100.1`), MSVC Build Tools (`17.14.46`), and Windows SDK (`10.0.26100.0`) with user approval
- [x] Preserve all 9 UI design references in `design-references/`
- [x] Initialize React, TypeScript, Vite, and Tauri v2 desktop project
- [x] Implement `crates/cosmic-media-core` (engine discovery, ownership model, storage layout, URL validation, safe command spawning, `yt-dlp` / `gallery-dl` / `ffprobe` adapters)
- [x] Build minimal Phase 1A technical verification UI (`src/App.tsx`)
- [x] Verify `cargo test` (`5/5` passed), `npm run build`, live `phase1a_verify` smoke run, and live Tauri app end-to-end download + FFprobe verification
- [x] Capture screenshots of running technical prototype and document `STORAGE_ARCHITECTURE.md`
- [ ] **Gate:** User review and approval before starting Phase 1B

## Phase 1B: Design System & Application Shell
- [x] Review all 9 design references and define Cosmic Blue + neutral light/dark/system tokens (`src/styles/tokens.css`, `DESIGN_SYSTEM.md`)
- [x] Use Windows system typography (`Segoe UI Variable` / `Segoe UI` + `Cascadia Mono` / `Consolas`)
- [x] Implement application shell (`TopBar`, `Sidebar` with Home/Explore/Downloads/Gallery, top-right `Settings` gear, native Windows window controls)
- [x] Implement persistent `Light` / `Dark` / `Follow System` theme switching (`src/lib/theme.ts` + `index.html`)
- [x] Preserve Phase 1A technical verification harness via `#diagnostics` / `Ctrl+Shift+D` / dev button
- [x] Record unresolved `yt-dlp-ejs` `node` warning in `ENGINE_CAPABILITIES.md`
- [x] Capture & inspect live app screenshots in Full-size Light, Full-size Dark, `920×620` Light, and `920×620` Dark
- [ ] **Gate:** User review and approval before starting Phase 2 (Homepage)

## Phase 2: Functional Homepage
- [x] Implement universal URL input with automatic platform detection, clipboard paste, and clear action
- [x] Implement compact astronaut hero banner with real engine readiness indicators
- [x] Connect capability-driven mode/quality/format controls, folder browser (`rfd`), download progress, cancellation, FFprobe verification, and Explorer `Open Folder`
- [x] Persist real session recent downloads and provide `START_DEV.bat`, `PREVIEW_UI.bat`, and Desktop shortcut
- [ ] **Gate:** User feedback on live Phase 2 homepage before Phase 3 (Download Management)

## Phase 3: Download Management
- [ ] Implement active/queued/completed/failed tabs, concurrency queue, pause/resume/cancel/retry, and SQLite persistence

## Phase 4: Explore
- [ ] Implement channel/playlist/profile browsing with filtering and multi-select batch enqueueing

## Phase 5: Multi-Platform Integration
- [ ] Expand `gallery-dl` download pipeline and platform-specific warning/auth handling

## Phase 6: Local Gallery
- [ ] Implement local media library view (videos, images, audio, search, reveal in Explorer)

## Phase 7: Settings, Engine Manager & Personalization
- [ ] Implement Engine Manager (managed install, update, repair, remove, checksum & license tracking, storage breakdown, cache limits)

## Phase 8: Packaging, Security, Licensing & Public Release
- [ ] Build and verify Lite NSIS installer (`5–15 MB` target) and safe uninstaller
- [ ] Complete exact binary license review before any Full Installer distribution
