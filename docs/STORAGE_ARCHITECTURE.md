# Storage, Engine Ownership & Uninstallation Architecture (`STORAGE_ARCHITECTURE.md`)

> **Phase 1A Scope:** Directory layout, ownership model, and storage measurement are implemented in `crates/cosmic-media-core/src/storage.rs` and `discovery.rs`. Engine installation/update/removal UI and uninstaller automation are **planned** for Phases 7–8.

---

## 1. Application-Owned Directory Structure

All writable application-owned data lives under `%LOCALAPPDATA%\CosmicDownloader` (never inside `Program Files` and never mixed with user media):

```text
%LOCALAPPDATA%\CosmicDownloader\
├── engines\                 # Managed engine binaries (yt-dlp, gallery-dl, ffmpeg, ffprobe, node/deno)
│   ├── yt-dlp\
│   ├── gallery-dl\
│   ├── ffmpeg\
│   └── ...
├── manifests\               # Installed version, SHA-256 verification & source manifests (JSON)
├── licenses\                # Exact license & THIRD_PARTY_LICENSES files per managed binary
├── temp\                    # Active partial downloads & intermediate muxing files
├── cache\                   # Metadata/inspection cache (bounded by future cache limit)
├── thumbnails\              # Cached preview thumbnails
├── logs\                    # Diagnostic logs (sanitized, no tokens/cookies)
└── data\                    # Settings & SQLite download history DB (Phase 3+)
```

**User Media Separation:**
- Default download destination is `%USERPROFILE%\Downloads\CosmicDownloader` (or user-selected folder).
- User-downloaded videos, audio, and images are **never** stored inside `%LOCALAPPDATA%\CosmicDownloader`.

---

## 2. Engine Ownership Model

`crates/cosmic-media-core/src/discovery.rs` classifies every required binary into four states:

| Ownership State | Meaning | Modification / Removal Rule |
| :--- | :--- | :--- |
| **`managed`** | Located inside `%LOCALAPPDATA%\CosmicDownloader\engines\<id>\` | App-owned. Future Engine Manager may install, update, repair, or remove it. |
| **`external`** | Found on system `PATH` (e.g., Python `Scripts\`, WinGet `Gyan.FFmpeg`, `Program Files\nodejs`) | **Read-only.** Never modified, overwritten, or deleted by Cosmic Downloader or its uninstaller. Excluded from app-owned storage totals. |
| **`missing`** | Not found in managed storage or `PATH` | Reported accurately in `EngineDiscoveryReport`; dependent actions surface `missing_dependency`. |
| **`incompatible`** | Binary exists, but `--version` probe failed or returned unexpected error | Marked non-ready with diagnostic warning. |

---

## 3. Storage Measurement Model (`StorageReport`)

`build_storage_report()` measures actual bytes on disk (skipping symlinks/junctions) across:
- `appExecutableBytes`: Running Cosmic Downloader binary size.
- `managedEnginesBytes` & `runtimeDependenciesBytes` → `totalEngineStorageBytes`.
- `cacheBytes` (`cache/` + `thumbnails/`), `tempBytes`, `databaseBytes` (`data/`), `logsBytes`.
- `totalAppOwnedBytes`: Sum of all app-owned buckets above.
- `externalEngines`: Listed **separately** with individual path and byte size—**never** added to `totalAppOwnedBytes`.
- `availableDiskBytes` / `totalDiskBytes`: Queried via Windows `GetDiskFreeSpaceExW`.

---

## 4. Planned Engine Manager Lifecycle (Phase 7)

1. **Install / Update:** Fetch official release metadata from trusted upstream GitHub Releases (`yt-dlp/yt-dlp`, `mikf/gallery-dl`, `yt-dlp/FFmpeg-Builds`), download to `temp/`, verify SHA-256 checksums, extract binary to `engines/<id>/`, store exact license files in `licenses/<id>/`, and write `manifests/<id>.json`.
2. **Repair:** Re-verify checksum/version of managed binary; re-download if corrupted.
3. **Remove:** Delete only the specific `engines/<id>/` directory after `is_safe_app_owned_path` check; never touch `external` binaries.
4. **Cache Limits & Cleanup:** Clear `cache/`, `thumbnails/`, and stale `temp/` files when exceeding user-configured limits.

---

## 5. Planned Safe Windows Uninstallation (Phase 8 — NSIS)

When the NSIS uninstaller runs:
- **Always removes:** Application binaries (`%LOCALAPPDATA%\Programs\Cosmic Downloader`), `engines/`, `manifests/`, `licenses/`, `temp/`, `cache/`, `thumbnails/`, `logs/`.
- **Optional prompt:** User chooses whether to keep or delete `data/` (settings + SQLite history).
- **Always preserves:** User downloads folder, external `PATH` engines, Python/WinGet/Node installations, Windows WebView2, and **Cosmic Cutz** files.
- **Safety guard (`is_safe_app_owned_path`):** Canonicalizes target paths, rejects symlinks/junctions, and aborts deletion if a path resolves outside `%LOCALAPPDATA%\CosmicDownloader`.
