# Cosmic Downloader

A free, open-source, local-first Windows desktop media downloader built with **Tauri v2**, **Rust** (`cosmic-media-core`), **React**, and **TypeScript**. Designed as a clean sister application in the **Cosmic Cutz** ecosystem with full Light and Dark themes.

## Key Features Implemented
- **Universal URL Intake & Batch Queue (Home):** Automatic platform detection, Win32 native clipboard Paste, stacked `Analyze` & `Add to Batch` actions, single-item inspection with dynamically linked custom `<ThemedSelect>` (`MP4` / `WebM` / `Audio Only` / `Original` + live capabilities-filtered quality options), bounded-scroll multi-item batch queue (start/pause/cancel/retry/remove), and `Move to Explore` handoff for channels/playlists/boards.
- **Explore Multi-Source Browsing:** Extracts channels, playlists, creator profiles, Pinterest boards, and Wikimedia/gallery collections via `yt-dlp` and `gallery-dl`, with platform sections (YouTube, Instagram, X, Pinterest, TikTok, Reddit, Vimeo, SoundCloud), grid/list views, item selection, and direct batch queueing.
- **Downloads Folder Manager:** Scans the configured Downloads folder with category filters (`All`, `Videos`, `Images`, `Audio`, `Archives`), search, sorting, grid/list views, inline video/audio/image preview + FFprobe technical details, in-app viewer modal (`Open`), Windows Explorer reveal (`Show in Folder`), and Windows Recycle Bin deletion (`Delete`).

## Project Structure

```text
cosmic-downloader/
├── crates/
│   └── cosmic-media-core/   # Reusable Rust engine core (discovery, storage, yt-dlp, gallery-dl, ffmpeg/ffprobe, explore, downloads_fs)
├── src-tauri/               # Tauri v2 desktop host & IPC commands
├── src/
│   ├── assets/              # Hero artwork & 3D platform PNG assets
│   ├── components/          # Shared shell (TopBar, Sidebar, AppIcons, PlatformCards, ThemedSelect, MediaViewerModal)
│   ├── features/            # HomePage, ExplorePage, DownloadsPage, DiagnosticsPage
│   ├── lib/                 # Pure helpers (theme, urlUtils, formatOptions) & Node unit tests
│   ├── state/               # DownloadQueueProvider (batch orchestration & Explore handoffs)
│   ├── styles/              # Design tokens (Light/Dark), shell, hero, controls, explore, downloads CSS
│   └── types/               # TypeScript <-> Rust serde contracts
├── docs/                    # Architecture, design system, checklists, storage plan & handoff summary
├── design-references/       # Saved UI design references & style assets
├── AGENTS.md                # Workspace engineering guardrails
├── THIRD_PARTY_NOTICES.md   # Upstream engine & runtime attribution notices
├── START_DEV.bat            # Launch full Tauri desktop dev environment
└── PREVIEW_UI.bat           # Launch browser UI-only preview
```

## Development Prerequisites & Commands
- **Prerequisites (Windows):** Node.js v24+, npm, Rust/Cargo (MSVC toolchain), MSVC Build Tools + Windows SDK, Microsoft Edge WebView2, plus external engines on `PATH` / local tools (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`, `node`).
- **Frontend UI Preview (no Rust engines):** `PREVIEW_UI.bat` or `npm run dev`
- **Full Desktop Dev Mode:** `START_DEV.bat` or `npm run tauri dev`
- **Build & Checks:**
  - `cargo test --manifest-path crates/cosmic-media-core/Cargo.toml`
  - `node --test src/lib/__tests__/*.test.ts`
  - `npx tsc --noEmit && npm run build`
  - `npm run tauri build -- --no-bundle`
