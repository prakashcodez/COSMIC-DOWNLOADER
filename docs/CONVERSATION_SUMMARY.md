# Cosmic Downloader — Conversation & Engineering Handoff Summary

Use this document as a complete, accurate engineering reference for continuing **Cosmic Downloader** (for example when handing off context to another assistant or collaborator). Every fact below matches actual repository state and verified outputs.

---

## 1. Product Vision & Identity
- **Application Name:** Cosmic Downloader (`com.cosmic.downloader.app`)
- **Ecosystem Relationship:** Sister Windows desktop application to **Cosmic Cutz** (`prakashcodez/COSMIC-CUTZ`), kept visually aligned (neutral light/dark surfaces, rounded tactile hierarchy, Cosmic Blue primary accent, astronaut identity) while remaining strictly isolated from the Cosmic Cutz codebase.
- **Distribution & Execution Model:** Local-first, account-free, open-source Windows desktop app built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **Vite 8**, distributed via GitHub Releases (no cloud server/scraper backend).
- **Storage & Engine Isolation Rules:**
  - External engines (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, `node` on system `PATH` / `WinGet` / `Python312`) are detected read-only and never modified/deleted.
  - Application-owned directories (managed engines, manifests, licenses, temp, cache, thumbnails, logs, settings/SQLite) stay cleanly isolated in Windows AppData per `docs/STORAGE_ARCHITECTURE.md`, separate from user downloaded media.
  - No global installs, no telemetry, no DRM/private-content bypasses.

---

## 2. Chronological Engineering Progress (Phases 0 → Current)

### Phase 0 — Research & Architecture (`d3474e1`)
- Analyzed Cosmic Cutz UI language (`docs/cosmic-cutz-design-product-guide.md`) and documented tokens/layout (`docs/DESIGN_SYSTEM.md`).
- Audited reference repos (`yt-dlp`, `gallery-dl`, `FFmpeg-Builds`, `yt-dlp/ejs`, `media-downloader`, `youtube-dl-gui`) and license obligations (`THIRD_PARTY_NOTICES.md`).
- Live-tested `yt-dlp` (format JSON, `mhtml`/`storyboard` filtering, `--js-runtimes node` requirement, separate `stderr` vs `stdout`), `gallery-dl`, `ffmpeg`, and `ffprobe` (`docs/ENGINE_CAPABILITIES.md`).
- Defined the standardized **`Cosmic Media Core`** architecture and TypeScript/Rust data contracts (`docs/ARCHITECTURE.md`).

### Phase 1A — Tauri v2 & Rust Core Foundation (`d1291b5`)
- Installed minimal Rust (`1.100.1` MSVC stable), MSVC Build Tools (`17.14.46`), and Windows SDK (`10.0.26100.0`).
- Implemented `crates/cosmic-media-core` with safe explicit argument-array process execution (`CREATE_NO_WINDOW`), separated `stdout`/`stderr`, engine ownership model (Managed vs External vs Missing), storage report, URL validation, `inspect_url`, `start_download`, `cancel_download`, and `ffprobe` verification.
- Built diagnostic verification UI (`#diagnostics` / `Ctrl+Shift+D`) and verified end-to-end real download + FFprobe inspection.

### Phase 1B — Application Shell & Design System
- Implemented Light & Dark themes (`src/styles/tokens.css`, `src/lib/theme.ts`), smooth animated Light/Dark pill toggle (`src/components/layout/TopBar.tsx`), and single-level navigation (`Home`, `Explore`, `Downloads`, `Gallery`, plus bottom-left `Settings` in `src/components/layout/Sidebar.tsx`).
- Saved original 9 UI design concept boards inside `design-references/`.

### Phase 2 + Multi-Screen Feature Implementation (Home Batch, Explore, Downloads, Visual Polish)
- **Brand & Icons:** Added `lucide-react` (`^1.91.0`), theme-adaptive **Cosmic Comet SVG logo** (`CosmicCometLogo` in `src/components/icons/AppIcons.tsx`) with crisp darker tight shadow, and 5 optimized `256×256` RGBA 3D platform PNGs (`src/assets/platforms/{youtube,instagram,x,pinterest,tiktok}-3d.png`).
- **Home (`src/features/home/HomePage.tsx`, `src/components/PlatformCards.tsx`):**
  - Seamless lossless astronaut hero scenes (`hero-astronaut-light.png` / `hero-astronaut-dark.png`) with clean bright Light Mode sky scrim (no milky haze over artwork) and dark starry Dark Mode.
  - Universal URL bar with Win32 native clipboard Paste (`read_clipboard_text`), stacked `Add to Batch` + `Analyze` buttons directly below the URL input (never overlapping artwork), automatic platform/collection detection, single-item inspection with linked custom `<ThemedSelect>` menus (`MP4` / `WebM` / `Audio Only` / `Original` + capability-driven quality options), `Move to Explore` button for channels/playlists/boards, bounded-scroll Batch Queue (`src/state/downloadQueue.tsx`) supporting 10–20+ URLs cleanly, and `Recently Downloaded` synced list.
  - 5 SVG Folder-Tab Platform Cards with 3D transparent PNGs; clicking a card routes directly to the corresponding section in Explore.
- **Explore (`src/features/explore/ExplorePage.tsx`, `crates/cosmic-media-core/src/explore.rs`):**
  - Clean heading (`Explore Channels, Playlists & Galleries`) with no redundant eyebrow or example pills.
  - 8 interactive Platform cards (`YouTube`, `Instagram`, `X (Twitter)`, `Pinterest`, `TikTok`, `Reddit`, `Vimeo`, `SoundCloud`) with section switching (`ExplorePlatformId`), backed by real Rust pagination (`explore_source`) via `yt-dlp` and `gallery-dl`, multi-select item checkboxes, grid/list view toggle, linked format/quality `<ThemedSelect>`, and queueing directly to Downloads.
- **Downloads (`src/features/downloads/DownloadsPage.tsx`, `crates/cosmic-media-core/src/downloads_fs.rs`):**
  - Clean header (`Downloads`, summary count/size badge, `Refresh`) with top folder picker removed (reserved for Settings).
  - Live Downloads folder scan (`scan_downloads_folder`), search, sort `<ThemedSelect>`, Grid/List toggle, category tabs (`All`, `Videos`, `Images`, `Audio`, `Archives`), inline preview & FFprobe inspection panel, in-app viewer modal (`Open` -> `MediaViewerModal` for supported video/audio/image, falling back to OS default app via `open_with_default_app`), Explorer reveal (`Show in Folder`), and Win32 Recycle Bin deletion (`move_to_recycle_bin`) with zero three-dots menus.
- **Theme Contrast Fix:** Upgraded dark-mode secondary (`#cbd5e1`) and muted (`#a1b0c4`) text tokens and light-mode crisp gray/slate tokens (`#334155` / `#475569`) in `src/styles/tokens.css`.

---

## 3. Repository Structure (Clean & Organized)
- Root config & launchers: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `README.md`, `AGENTS.md`, `THIRD_PARTY_NOTICES.md`, `START_DEV.bat`, `PREVIEW_UI.bat`
- Rust engine core: `crates/cosmic-media-core/`
- Tauri v2 desktop host: `src-tauri/`
- Frontend app & assets: `src/` (`assets/platforms/`, `components/ui/`, `features/{home,explore,downloads,diagnostics}/`, `state/`, `styles/`, `lib/__tests__/`)
- Documentation: `docs/`
- Reference assets: `design-references/` (plus `design-references/style-assets/`)

---

## 4. Technical Guardrails & Known Constraints (`AGENTS.md`)
1. **Never merge `stderr` into `stdout`** when calling `yt-dlp` or `gallery-dl` JSON commands (`WARNING:` notices break JSON parsing).
2. **`yt-dlp` JS runtime:** `--js-runtimes node` unlocks high-resolution formats (`2160p`–`360p`), though `yt-dlp-ejs 0.8.0` emits a non-fatal warning on stderr; global engines must remain untouched.
3. **Always use explicit argument arrays + `CREATE_NO_WINDOW`** in Rust; never shell-interpolate user input.
4. **Windows DPI scaling & CSS:** Never set hard CSS `min-width` on `html`/`body`/`#root`; hero text column stays bounded (`max-width: min(580px, 56%)`).
5. **Windows release rebuilds:** Terminate running `cosmic-downloader.exe` before `npm run tauri build -- --no-bundle` (`os error 5`).

---

## 5. Pending Next Steps for Future Sessions
1. **Settings Page (Phase 7):** Destination folder picker (moved out of Downloads header), concurrent download cap, Engine Manager UI (managed install/update/verify/remove, disk breakdown, cache controls).
2. **Gallery Page (Phase 6):** Dedicated curated media gallery experience.
3. **Packaging & Licensing Audit (Phase 8):** SQLite persistent queue/history, Lite NSIS installer (`5–15 MB`), and full third-party corresponding-source review before any bundled Full Installer.
