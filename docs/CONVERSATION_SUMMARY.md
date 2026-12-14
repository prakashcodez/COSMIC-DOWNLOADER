# Cosmic Downloader — Complete Engineering & Conversation Handoff

Use this document as a complete, factual reference for continuing **Cosmic Downloader** (for example when updating ChatGPT or onboarding a collaborator). All details below reflect the actual repository state, implemented modules, visual design decisions, and verified checks.

---

## 1. Product Vision & Identity
- **Application Name:** Cosmic Downloader (`com.cosmic.downloader`)
- **Ecosystem Relationship:** Standalone open-source Windows desktop companion to **Cosmic Cutz** (`prakashcodez/COSMIC-CUTZ`), kept visually aligned (Light/Dark neutral surfaces, rounded tactile hierarchy, Cosmic Blue `#2563EB` primary accent, astronaut-in-mountains visual identity) while remaining strictly isolated from Cosmic Cutz source files and directories.
- **Tech Stack:** Tauri v2, Rust (`crates/cosmic-media-core`), React 19, TypeScript, Vite 8, Lucide React (`lucide-react`), NSIS Windows target (planned/configured in `src-tauri/tauri.conf.json`).
- **Distribution & Isolation Policy:**
  - Local-first, account-free Windows desktop app distributed via GitHub Releases (`https://github.com/prakashcodez/COSMIC-DOWNLOADER`, branch `master`).
  - No public server or cloud scraper.
  - External engines (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, `node` on system `PATH` / `WinGet` / `Python312`) are detected read-only via `discover_engines` and are never modified or deleted.
  - Application-owned directories (managed engines, manifests, licenses, temp, cache, thumbnails, logs, SQLite/settings) are isolated from user media (`docs/STORAGE_ARCHITECTURE.md`).
  - No DRM circumvention or private-content bypasses.

---

## 2. Chronological Development Summary

### Phase 0 — Research & Technical Foundation (`d3474e1`)
- Audited Cosmic Cutz UI patterns (`docs/cosmic-cutz-design-product-guide.md`) and established Cosmic Downloader tokens (`docs/DESIGN_SYSTEM.md`).
- Evaluated `yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, `yt-dlp/ejs`, `media-downloader`, and `youtube-dl-gui`, recording verified capabilities (`docs/ENGINE_CAPABILITIES.md`) and binary license obligations (`THIRD_PARTY_NOTICES.md`).
- Designed **Cosmic Media Core** and TypeScript/Rust data contracts (`docs/ARCHITECTURE.md`).

### Phase 1A — Tauri v2 & Rust Core Foundation (`d1291b5`)
- Installed minimal Rust stable MSVC toolchain (`1.100.1`), MSVC Build Tools (`17.14.46`), and Windows SDK (`10.0.26100.0`).
- Built `crates/cosmic-media-core` with safe explicit argument-array execution (`CREATE_NO_WINDOW`), separated `stdout`/`stderr` handling (critical because `yt-dlp` emits non-fatal `WARNING:` notices like `yt-dlp-ejs` on `stderr`), `EngineOwnership` (`Managed` / `External` / `Missing`), storage path layout, URL scheme validation, `inspect_url`, `start_download`, `cancel_download`, and `ffprobe` verification.
- Built diagnostic verification UI (`#diagnostics` / `Ctrl+Shift+D`) and verified real video download + FFprobe verification.

### Phase 1B → Current UI & Full Workflow Evolution (`e2b8dae`, `4aaeee6`, `c932389`, `82ac31c`, `bd615e8`, and current changes)
- **App Shell & Navigation (`src/App.tsx`, `src/components/layout/TopBar.tsx`, `src/components/layout/Sidebar.tsx`, `src/styles/shell.css`, `src/styles/base.css`):**
  - Top bar features the larger `54px` theme-adaptive **Cosmic Comet Logo** (`CosmicCometLogo` in `src/components/icons/AppIcons.tsx`) and a Light/Dark switch pill (`theme-toggle-pill`).
  - **Embedded Windows App Icon (`src-tauri/icons/icon.png`, `icon.ico`):** Generated multi-resolution `.ico` (`16`–`256px`) and `512×512` `.png` from the Cosmic Comet SVG so Windows titlebar, taskbar, and `.exe` startup use the real Cosmic Downloader logo.
  - **Radial View-Transition Theme Toggle:** Switching Light ↔ Dark uses the View Transitions API (`document.startViewTransition` + `clipPath` circle reveal) spreading outward smoothly from the toggle switch coordinates `(x, y)`.
  - **Collapsible Sidebar → Floating Glassmorphism Icon Dock:** Clicking **Minimize** in the sidebar collapses the left rail for full-width browsing (persisted in `localStorage` under `cosmic_sidebar_collapsed`) and reveals a floating bottom-center frosted glassmorphism icon dock (`.floating-glass-dock`) with icon buttons (`Home`, `Explore`, `Downloads`, `Gallery`, `Settings`, `Expand`), tooltips, and active highlight.
  - Four primary routes (`Home`, `Explore`, `Downloads`, `Gallery`) plus bottom `Settings` (and dev/shortcut `Diagnostics`).

- **Home Workspace (`src/features/home/HomePage.tsx`, `src/styles/home.css`):**
  - **Astronaut Hero Banner:** Uses matched wide daytime (`src/assets/4a10f2c0-1d83-4457-a2e4-de8f366558b8.png`) and nighttime (`src/assets/0880bd3a-e6bb-41d6-a9df-63804cd6e280.png`) artwork with identical framing (`object-position: right 20%`, full astronaut helmet and Cosmic logo laptop visible) and seamless vertical `mask-image` + elliptical scrim fade into the page background.
  - **Centered Action Area:** Heading `"What do you want to download?"`, frosted translucent URL intake bar (`.url-input-shell`) with Win32 native clipboard Paste (`read_clipboard_text`) and clear button, and three aligned buttons: **Quick Download** (Cosmic Blue primary), **Add to Batch** (Indigo), and **Analyze** (Slate with Lucide `ScanSearch` icon, no green/star icon), plus live platform/codec/safety status pills.
  - **Explore Platforms Removed from Home:** Platform directory cards were moved exclusively to Explore; replaced on Home by a clean 3-card real-time **Statistics Strip** (`Saved Downloads`, `Total Saved Size`, `Batch Queue`) computed directly from app state (`recentDownloads`, `batchItems`, `batchStats`).
  - **Batch Queue & Recently Downloaded:** Shared `DownloadQueueProvider` (`src/state/downloadQueue.tsx`) supporting multi-URL paste (including 20+ URLs), custom `<ThemedSelect>` container/quality selectors, H.264/WebM FFmpeg fallback, parallel queue controls (`Start Selected`, `Start All`, `Pause All`, `Cancel Active`, `Clear Completed`), `Move to Explore` collection handoff, and auto-pruned `Recently Downloaded` (`filter_existing_files`).

- **Explore Workspace (`src/features/explore/ExplorePage.tsx`, `src/components/PlatformCards.tsx`, `src/styles/explore.css`, `src/styles/controls.css`):**
  - **Frosted Glassmorphism Folder Cards:** Replaced generated Nano Banana folder PNGs on platform cards with unified frosted glassmorphic `ResizeObserver` + SVG `clipPath` folders (`backdrop-filter: blur(22px) saturate(165%)`, subtle `1px` specular border, frost sheen, Light/Dark platform tints) and `3D` glossy popping icons (`youtube-3d.png`, `instagram-3d.png`, `x-3d.png`, `pinterest-3d.png`, `tiktok-3d.png`, and newly generated `reddit-3d.png`).
  - **Horizontally Squeezed Explore Folders:** Removed SoundCloud and Vimeo; Explore displays 6 active platforms (`YouTube`, `Instagram`, `X (Twitter)`, `Pinterest`, `TikTok`, `Reddit`) plus `More Coming Soon` (`Compass` icon), sized as compact portrait-proportioned folders (`150–166px` wide × `152px` tall) so the directory never wastes horizontal or vertical space.
  - **Clipboard & Collection Features:**
    - Uniform `<Clipboard size={14} />` Paste button using native Win32 `read_clipboard_text` (with browser fallback, auto-platform detection, and empty-clipboard status feedback).
    - **YouTube Channel Feed Tabs** (`Videos`, `Shorts`, `Streams`, `Playlists`, `Posts`) passed via `ExploreRequest.channelTab`.
    - **Persistent Recent Collections History** (`cosmic_explore_recent_v1` in `localStorage`) with 1-click Re-open, delete, and Clear History.
    - **Loaded Collection Controls:** Keyword search filter, media-type filter chips (`All`, `Videos`, `Images`, `Audio`), sort `<ThemedSelect>` (`Original Order`, `Title A–Z`, `Longest First`, `Shortest First`, `Most Viewed`), quick-selection helpers (`Select All/Filtered`, `First 10`, `Invert`, `Clear`), `Grid`/`List` view toggle, custom `<ThemedSelect>` format/quality controls, **Single-Click `+ Add to Queue`** per card, and `Load More` pagination.

- **Downloads Workspace (`src/features/downloads/DownloadsPage.tsx`, `crates/cosmic-media-core/src/downloads_fs.rs`):**
  - Live downloads directory scanning (`scan_downloads_folder`), search, sort `<ThemedSelect>`, `Grid`/`List` view, category tabs (`All`, `Videos`, `Images`, `Audio`, `Archives`), FFprobe metadata inspection (`probe_media_details`), in-app media preview modal (`Open` / `open_with_default_app`), Explorer reveal (`Show in Folder`), and Win32 Recycle Bin deletion (`move_to_recycle_bin`).

---

## 3. Repository Map
- **Root:** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `README.md`, `AGENTS.md`, `THIRD_PARTY_NOTICES.md`, `START_DEV.bat`, `PREVIEW_UI.bat`
- **Rust Core:** `crates/cosmic-media-core/` (`src/lib.rs`, `src/explore.rs`, `src/downloads_fs.rs`, `src/engines/{yt_dlp,gallery_dl,ffmpeg}.rs`, `tests/challenger_regressions.rs`)
- **Tauri Host:** `src-tauri/` (`src/lib.rs`, `tauri.conf.json`, `build.rs`, `icons/{icon.ico,icon.png}`)
- **Frontend (`src/`):**
  - `App.tsx`, `components/{PlatformCards.tsx,PlaceholderPage.tsx}`, `components/icons/AppIcons.tsx`, `components/layout/{TopBar,Sidebar}.tsx`, `components/ui/ThemedSelect.tsx`
  - `features/{home,explore,downloads,diagnostics}/`
  - `lib/{formatOptions,urlUtils,theme}.ts` + `lib/__tests__/*.test.ts`
  - `state/downloadQueue.tsx`, `types/mediaCore.ts`, `styles/{tokens,base,shell,controls,home,explore,downloads}.css`
- **Docs & References:** `docs/`, `design-references/`

---

## 4. Technical Guardrails (`AGENTS.md`)
1. **Separate `stderr` from `stdout`** on `yt-dlp`/`gallery-dl` JSON commands.
2. **Explicit argument arrays + `CREATE_NO_WINDOW`** for all external binary invocations.
3. **Filter `ext == "mhtml"` & `storyboard` formats** before UI presentation; never hardcode video resolutions.
4. **Windows DPI scaling:** Never apply hard CSS `min-width` on `html`/`body`/`#root`.
5. **Release builds:** Terminate running `cosmic-downloader.exe` before `npm run tauri build -- --no-bundle`.
6. **Visual verification:** Verify both Light and Dark themes via live Windows `PrintWindow` PNG captures.

---

## 5. Remaining Roadmap (Not Yet Implemented)
1. **Gallery Page (Phase 6):** Dedicated local media browsing, filters, and viewer experience (`Gallery` currently uses `PlaceholderPage`).
2. **Settings & Engine Manager Page (Phase 7):** Destination folder picker, default Quick Download quality/format preferences, Engine Manager UI (managed install/update/verify/remove, disk breakdown, cache/temp cleanup), and optional user-supplied textures/themes (`Settings` currently uses `PlaceholderPage`).
3. **Packaging, Persistence & Licensing Audit (Phase 8):** SQLite database persistence for download history/queue, Lite NSIS Windows installer (`~5–15 MB`), and complete third-party corresponding-source audit before any bundled Full Installer.
