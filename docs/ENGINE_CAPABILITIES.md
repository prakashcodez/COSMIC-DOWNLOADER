# Engine Capabilities & Verification Report (`ENGINE_CAPABILITIES.md`)

> **Test Environment (13 December 2026, Windows):**
> - `yt-dlp`: `2026.10.26` (`yt-dlp-ejs 0.8.0` installed)
> - `gallery-dl`: `1.32.22`
> - `ffmpeg` / `ffprobe`: `9.0.1-essentials_build-www.gyan.dev`
> - `node`: `v24.14.1` (used as JS runtime for `yt-dlp`)

---

## 1. Verified Capabilities (Live Tested)

### A. `yt-dlp` (`2026.10.26`)
| Capability | Test Method & Source | Verified Result |
| :--- | :--- | :--- |
| **Supported platforms** | `yt-dlp --list-extractors` | **1,755** extractors available. |
| **Media metadata (JSON)** | `--dump-single-json --js-runtimes node` on `youtube.com/watch?v=aqz-KE-bpKQ` (Blender Big Buck Bunny) | Exit `0`. Extracted `title`, `uploader`, `duration` (`635s`), `thumbnail` (`.webp`), and `53` format entries. |
| **Available resolutions & codecs** | Filtered `formats` from `aqz-KE-bpKQ` | Verified video heights (`2160, 1440, 1080, 720, 480, 360, 240, 180, 144`) + storyboard heights (`90, 45, 27` in `mhtml`—must be filtered out!). Extensions: `mp4, webm, m4a, mhtml`. Audio codecs: `mp4a.40.5, mp4a.40.2, opus`. |
| **Playlist metadata** | `--flat-playlist --dump-single-json --playlist-items 1:3` on Blender Open Movies playlist (`PL6B3937A5D230E335`) | Exit `0`. Returned `_type: "playlist"`, playlist `title`, and `entries` array with `id`, `title`, `duration`. |
| **Thumbnail extraction** | `--write-thumbnail` on `jNQXAC9IVRw` | Exit `0`. Saved `jNQXAC9IVRw.webp` alongside video. |
| **Download progress** | `--newline --progress-template "PROGRESS:%(progress.status)s|..."` on `jNQXAC9IVRw` | Emitted line-buffered `PROGRESS:downloading|...` and `PROGRESS:finished|...` per stream (video stream first, then audio stream, then `[Merger]` via FFmpeg). **Note:** `total_bytes` can be `NA` on fragmented streams. |
| **EJS / JS runtime behavior** | `--js-runtimes node` on `aqz-KE-bpKQ` | **Partial / Warning:** `yt-dlp-ejs 0.8.0` hit a `TypeError` in `node` on one `n` challenge (`Some formats may be missing` warning on `stderr`), yet still returned 53 formats. **Critical finding:** Never merge `stderr` into `stdout` when parsing `--dump-single-json`, because `yt-dlp` writes `WARNING:` lines to `stderr`. |
| **Error reporting** | `--dump-single-json` on `https://example.com/nonexistent-media-12345` | Exit `1`. Clear `ERROR: [generic] ... HTTP Error 404: Not Found` on `stderr`. |

### B. `gallery-dl` (`1.32.22`)
| Capability | Test Method & Source | Verified Result |
| :--- | :--- | :--- |
| **Supported platforms** | `gallery-dl --list-extractors` | **3,960** extractors available. |
| **Image & gallery metadata** | `gallery-dl -j --range 1-2` on Wikimedia Commons `Category:Apollo_11` | Exit `0`. Returned JSON array of `[tag, ...]` tuples: tag `2` = container/category metadata, tag `3` = direct image URL + rich metadata (`bitdepth`, `date`, `extension`, `extmetadata`). |
| **Single image download** | `gallery-dl --range 1 -d <out>` on Wikimedia Commons `File:Apollo_11_Lunar_Lander_-_5927_NASA.jpg` | Exit `0`. Downloaded `865,510` byte `.jpg` file into structured directory. |
| **Error reporting** | `gallery-dl -j` on `https://example.com/nonexistent-gallery-12345` | Exit `64`. Emitted `[gallery-dl][error] Unsupported URL ...` on `stderr`. |

### C. `ffmpeg` & `ffprobe` (`9.0.1-essentials_build`)
| Capability | Test Method & Source | Verified Result |
| :--- | :--- | :--- |
| **Media inspection** | `ffprobe -v quiet -print_format json -show_format -show_streams` on `jNQXAC9IVRw.mp4` | Exit `0`. Returned container format (`mov,mp4,m4a,3gp,3g2,mj2`), duration (`19.133243s`), bitrate (`133043`), and stream codecs (`h264 192x144`, `aac`). |
| **Video+Audio muxing** | Invoked automatically by `yt-dlp` `[Merger]` | Exit `0`. Produced valid `318,195` byte `.mp4`. |
| **Audio extraction** | `ffmpeg -y -i jNQXAC9IVRw.mp4 -vn -c:a libmp3lame -q:a 4 zoo_audio.mp3` | Exit `0`. Produced `143,922` byte `.mp3`. |

---

## 2. Untested Capabilities (To Be Verified in Later Phases)

The following capabilities are **documented** by upstream tools but were **not live-tested** in Phase 0:
- **Authentication / Cookies:** `--cookies-from-browser` (Chrome/Edge/Firefox DPAPI/app-bound encryption on Windows) and `--cookies <file>` for user-authorized private/member content.
- **Channel / User Profile pagination:** Full channel URLs on YouTube, Instagram, X/Twitter, Reddit, Pixiv, etc.
- **Carousel / Multi-image posts:** Instagram/Twitter/Reddit multi-image posts via `gallery-dl` (verified on Wikimedia Commons category, not yet on social platforms).
- **Live stream recording:** `yt-dlp --live-from-start` or HLS/DASH live streams.
- **Subtitle download & embedding:** `--write-subs`, `--write-auto-subs`, `--embed-subs`.
- **Rate-limiting / Retry / Proxy /aria2c external downloader** behavior under flaky networks.
- **DRM / Private-content rejection:** Cosmic Downloader will **not** bypass DRM or private-content restrictions; when an engine reports DRM or auth-required errors, Cosmic Media Core will surface a clear error state.

---

## 3. Known Technical Issues (Tracked)

1. **`yt-dlp-ejs 0.8.0` / `node v24.14.1` `n`-challenge `TypeError`:**
   - Observed during live inspection of `aqz-KE-bpKQ` and `jNQXAC9IVRw`: `yt-dlp` emits `WARNING: [youtube] [jsc] Error solving n challenge request using "node" provider: TypeError: a.addOnDisposeCallback is not a function` and `Some formats may be missing`.
   - **Impact:** Format lists may be incomplete on affected YouTube player scripts; do **not** claim all resolutions are guaranteed until verified per-source or resolved upstream (`yt-dlp` / `yt-dlp-ejs` update or `deno` runtime evaluation in a later phase).
   - **Current Handling:** Cosmic Media Core preserves `stdout` JSON separately from `stderr` warnings and surfaces extraction warnings directly in `MediaInfo.warnings`.

---

## 4. Required External Dependencies

1. **`yt-dlp` (official executable)** — Primary video/audio/playlist/subtitle engine.
2. **`yt-dlp-ejs` + JS Runtime (`node >= 22` or `deno >= 2.3`)** — Required by `yt-dlp` for YouTube signature/`n`-challenge solving.
3. **`gallery-dl` (official executable)** — Primary image/gallery/carousel engine.
4. **`ffmpeg` & `ffprobe` (official Windows builds)** — Required for stream muxing, format conversion, audio extraction, and post-download media verification.
