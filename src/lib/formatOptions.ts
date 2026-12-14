/**
 * Linked Format/Container & Dynamic Quality Option Mapping
 * Pure TypeScript module (Node 24 `--test` compatible, explicit `.ts` imports).
 */

import type {
  DownloadRequest,
  FormatOption,
  MediaInfo,
} from "../types/mediaCore.ts";

export type FormatChoice = "mp4" | "webm" | "audio_only" | "original";

export interface FormatSelectOption {
  value: FormatChoice;
  label: string;
  description?: string;
}

export interface QualitySelectOption {
  key: string;
  label: string;
  description?: string;
  formatId: string | null;
  maxHeight: number | null;
  audioFormat: "mp3" | "m4a" | "opus" | "flac" | null;
  audioQuality: string | null;
  container: "mp4" | "webm" | "mkv" | null;
  sizeBytes: number | null;
}

const PRE_ANALYSIS_HEIGHTS = [2160, 1440, 1080, 720, 480, 360] as const;

function isFilteredJunkFormat(f: FormatOption): boolean {
  const ext = (f.ext || "").toLowerCase();
  const id = (f.formatId || "").toLowerCase();
  const label = (f.label || "").toLowerCase();
  return (
    ext === "mhtml" ||
    id.includes("storyboard") ||
    label.includes("storyboard")
  );
}

function isVideoFormat(f: FormatOption): boolean {
  return (
    !isFilteredJunkFormat(f) &&
    (f.kind === "video+audio" || f.kind === "video_only")
  );
}

function isMp4CompatibleVideo(f: FormatOption): boolean {
  const ext = (f.ext || "").toLowerCase();
  const vcodec = (f.vcodec || "").toLowerCase();
  return (
    ext === "mp4" ||
    vcodec.startsWith("avc1") ||
    vcodec.startsWith("h264")
  );
}

function isNativeWebmVideo(f: FormatOption): boolean {
  const ext = (f.ext || "").toLowerCase();
  const vcodec = (f.vcodec || "").toLowerCase();
  return ext === "webm" || /^(vp0?8|vp0?9|av01)/i.test(vcodec);
}

function formatResolutionTier(shortEdge: number): string {
  if (shortEdge >= 2160) return "4K";
  if (shortEdge >= 1440) return "QHD";
  if (shortEdge >= 1080) return "Full HD";
  if (shortEdge >= 720) return "HD";
  if (shortEdge >= 480) return "SD";
  return `${shortEdge}p`;
}

function formatHeightLabel(height: number, width?: number | null): string {
  if (width != null && width > 0 && width < height) {
    const tier = formatResolutionTier(width);
    return tier === `${width}p`
      ? `${width}p (Vertical)`
      : `${width}p (${tier} · Vertical)`;
  }
  if (height >= 2160) return `4K (${height}p)`;
  if (height >= 1440) return `${height}p (QHD)`;
  if (height >= 1080) return `${height}p (Full HD)`;
  if (height >= 720) return `${height}p (HD)`;
  if (height >= 480) return `${height}p (SD)`;
  return `${height}p`;
}

function pickBestRepresentative(
  candidates: FormatOption[],
  preferMp4: boolean
): FormatOption {
  return candidates.reduce((best, curr) => {
    const score = (f: FormatOption) => {
      let s = 0;
      if (preferMp4 && isMp4CompatibleVideo(f)) s += 100;
      if (!preferMp4 && isNativeWebmVideo(f)) s += 100;
      if (f.kind === "video+audio") s += 20;
      if ((f.fps ?? 0) >= 50) s += 5;
      if (f.filesizeBytes) s += 1;
      return s;
    };
    const currScore = score(curr);
    const bestScore = score(best);
    if (currScore !== bestScore) return currScore > bestScore ? curr : best;
    return (curr.filesizeBytes ?? 0) > (best.filesizeBytes ?? 0) ? curr : best;
  });
}

export function getDefaultFormatForMedia(
  mediaInfo?: MediaInfo | null
): FormatChoice {
  if (!mediaInfo) return "mp4";
  if (
    mediaInfo.engineId === "gallery-dl" ||
    mediaInfo.kind === "image" ||
    mediaInfo.kind === "gallery"
  ) {
    return "original";
  }
  if (mediaInfo.kind === "audio") {
    return "audio_only";
  }
  return "mp4";
}

export function getFormatOptions(
  mediaInfo?: MediaInfo | null
): FormatSelectOption[] {
  if (
    mediaInfo &&
    (mediaInfo.engineId === "gallery-dl" ||
      mediaInfo.kind === "image" ||
      mediaInfo.kind === "gallery")
  ) {
    return [
      {
        value: "original",
        label: "Original Image",
        description: "Full-resolution source image",
      },
    ];
  }

  if (mediaInfo && mediaInfo.kind === "audio") {
    const hasVideo = mediaInfo.formats.some(isVideoFormat);
    if (!hasVideo) {
      return [
        {
          value: "audio_only",
          label: "Audio Only",
          description: "MP3, M4A, Opus or FLAC",
        },
      ];
    }
  }

  return [
    {
      value: "mp4",
      label: "MP4",
      description: "H.264 / AAC universal video",
    },
    {
      value: "webm",
      label: "WebM",
      description: "VP9 / AV1 / Opus video",
    },
    {
      value: "audio_only",
      label: "Audio Only",
      description: "Extract MP3, M4A, Opus or FLAC",
    },
  ];
}

export function getQualityOptionsForFormat(
  format: FormatChoice,
  mediaInfo?: MediaInfo | null
): QualitySelectOption[] {
  if (format === "original") {
    const imgFmt = mediaInfo?.formats.find(
      (f) => !isFilteredJunkFormat(f) && f.kind === "image"
    );
    return [
      {
        key: "original",
        label: "Original Quality",
        description: imgFmt?.ext
          ? `Source ${imgFmt.ext.toUpperCase()}`
          : "Native resolution",
        formatId: null,
        maxHeight: null,
        audioFormat: null,
        audioQuality: null,
        container: null,
        sizeBytes: imgFmt?.filesizeBytes ?? null,
      },
    ];
  }

  if (format === "audio_only") {
    const audioStreams = (mediaInfo?.formats ?? []).filter(
      (f) => !isFilteredJunkFormat(f) && f.kind === "audio_only"
    );
    const bestAudio = audioStreams[0];
    const sourceHint = bestAudio
      ? `Source: ${(bestAudio.acodec || bestAudio.ext || "audio").toUpperCase()}`
      : undefined;

    return [
      {
        key: "mp3_320",
        label: "MP3 320 kbps",
        description: sourceHint ?? "High bitrate MP3",
        formatId: null,
        maxHeight: null,
        audioFormat: "mp3",
        audioQuality: "320K",
        container: null,
        sizeBytes: null,
      },
      {
        key: "mp3_192",
        label: "MP3 192 kbps",
        description: "Balanced MP3",
        formatId: null,
        maxHeight: null,
        audioFormat: "mp3",
        audioQuality: "192K",
        container: null,
        sizeBytes: null,
      },
      {
        key: "mp3_128",
        label: "MP3 128 kbps",
        description: "Compact MP3",
        formatId: null,
        maxHeight: null,
        audioFormat: "mp3",
        audioQuality: "128K",
        container: null,
        sizeBytes: null,
      },
      {
        key: "m4a_best",
        label: "M4A (AAC Best)",
        description: "Apple / Windows native AAC",
        formatId: null,
        maxHeight: null,
        audioFormat: "m4a",
        audioQuality: "0",
        container: null,
        sizeBytes: bestAudio?.ext === "m4a" ? bestAudio.filesizeBytes : null,
      },
      {
        key: "opus_best",
        label: "Opus (Best)",
        description: "Transparent modern audio",
        formatId: null,
        maxHeight: null,
        audioFormat: "opus",
        audioQuality: "0",
        container: null,
        sizeBytes: bestAudio?.ext === "webm" ? bestAudio.filesizeBytes : null,
      },
      {
        key: "flac_lossless",
        label: "FLAC (Lossless)",
        description: "Uncompressed archival audio",
        formatId: null,
        maxHeight: null,
        audioFormat: "flac",
        audioQuality: "0",
        container: null,
        sizeBytes: null,
      },
    ];
  }

  // Video container ("mp4" or "webm")
  const container: "mp4" | "webm" = format === "webm" ? "webm" : "mp4";
  const allVideo = (mediaInfo?.formats ?? []).filter(
    (f) => isVideoFormat(f) && typeof f.height === "number" && f.height > 0
  );

  if (!mediaInfo || allVideo.length === 0) {
    return [
      {
        key: "best",
        label: "Best Available",
        description: `Auto-select highest ${container.toUpperCase()} stream`,
        formatId: null,
        maxHeight: null,
        audioFormat: null,
        audioQuality: null,
        container,
        sizeBytes: null,
      },
      ...PRE_ANALYSIS_HEIGHTS.map((h) => ({
        key: String(h),
        label: formatHeightLabel(h),
        description: `Up to ${h}p ${container.toUpperCase()}`,
        formatId: null,
        maxHeight: h,
        audioFormat: null,
        audioQuality: null,
        container,
        sizeBytes: null,
      })),
    ];
  }

  if (container === "mp4") {
    const byHeight = new Map<number, FormatOption[]>();
    for (const fmt of allVideo) {
      const h = fmt.height!;
      const list = byHeight.get(h) ?? [];
      list.push(fmt);
      byHeight.set(h, list);
    }

    const heights = Array.from(byHeight.keys()).sort((a, b) => b - a);
    const options: QualitySelectOption[] = [
      {
        key: "best",
        label: "Best Available",
        description: "Highest compatible MP4 quality",
        formatId: null,
        maxHeight: null,
        audioFormat: null,
        audioQuality: null,
        container: "mp4",
        sizeBytes: null,
      },
    ];

    for (const h of heights) {
      const candidates = byHeight.get(h)!;
      const picked = pickBestRepresentative(candidates, true);
      const mp4Compatible = isMp4CompatibleVideo(picked);
      const fpsNote = picked.fps && picked.fps >= 50 ? ` ${Math.round(picked.fps)}fps` : "";
      options.push({
        key: String(h),
        label: `${formatHeightLabel(h, picked.width)}${fpsNote}`,
        description: mp4Compatible
          ? `${(picked.vcodec || "MP4").split(".")[0].toUpperCase()} native`
          : "FFmpeg MP4 mux",
        formatId: mp4Compatible ? picked.formatId : null,
        maxHeight: h,
        audioFormat: null,
        audioQuality: null,
        container: "mp4",
        sizeBytes: picked.filesizeBytes,
      });
    }

    return options;
  }

  // WebM: prioritize native WebM streams; fallback to (FFmpeg WebM) with formatId: null
  const nativeWebmFormats = allVideo.filter(isNativeWebmVideo);
  if (nativeWebmFormats.length > 0) {
    const byHeight = new Map<number, FormatOption[]>();
    for (const fmt of nativeWebmFormats) {
      const h = fmt.height!;
      const list = byHeight.get(h) ?? [];
      list.push(fmt);
      byHeight.set(h, list);
    }

    const heights = Array.from(byHeight.keys()).sort((a, b) => b - a);
    const options: QualitySelectOption[] = [
      {
        key: "best",
        label: "Best Available",
        description: "Native WebM (VP9 / AV1 + Opus)",
        formatId: null,
        maxHeight: null,
        audioFormat: null,
        audioQuality: null,
        container: "webm",
        sizeBytes: null,
      },
    ];

    for (const h of heights) {
      const picked = pickBestRepresentative(byHeight.get(h)!, false);
      const fpsNote = picked.fps && picked.fps >= 50 ? ` ${Math.round(picked.fps)}fps` : "";
      options.push({
        key: String(h),
        label: `${formatHeightLabel(h, picked.width)}${fpsNote}`,
        description: `${(picked.vcodec || "WebM").split(".")[0].toUpperCase()} native`,
        formatId: picked.formatId,
        maxHeight: h,
        audioFormat: null,
        audioQuality: null,
        container: "webm",
        sizeBytes: picked.filesizeBytes,
      });
    }

    return options;
  }

  // No native WebM streams exist -> annotate (FFmpeg WebM) and set formatId: null
  const fallbackByHeight = new Map<number, FormatOption[]>();
  for (const fmt of allVideo) {
    const h = fmt.height!;
    const list = fallbackByHeight.get(h) ?? [];
    list.push(fmt);
    fallbackByHeight.set(h, list);
  }
  const fallbackHeights = Array.from(fallbackByHeight.keys()).sort(
    (a, b) => b - a
  );

  return [
    {
      key: "best",
      label: "Best Available (FFmpeg WebM)",
      description: "Transcodes to WebM via FFmpeg",
      formatId: null,
      maxHeight: null,
      audioFormat: null,
      audioQuality: null,
      container: "webm",
      sizeBytes: null,
    },
    ...fallbackHeights.map((h) => {
      const picked = pickBestRepresentative(fallbackByHeight.get(h)!, true);
      return {
        key: String(h),
        label: `${formatHeightLabel(h, picked.width)} (FFmpeg WebM)`,
        description: "FFmpeg WebM transcode",
        formatId: null,
        maxHeight: h,
        audioFormat: null,
        audioQuality: null,
        container: "webm" as const,
        sizeBytes: picked.filesizeBytes,
      };
    }),
  ];
}

export function coerceFormatForMedia(
  format: FormatChoice,
  mediaInfo?: MediaInfo | null
): FormatChoice {
  const allowed = getFormatOptions(mediaInfo);
  if (allowed.some((opt) => opt.value === format)) {
    return format;
  }
  return getDefaultFormatForMedia(mediaInfo);
}

export function coerceQualityKeyForFormat(
  format: FormatChoice,
  currentQualityKey: string,
  mediaInfo?: MediaInfo | null
): string {
  const options = getQualityOptionsForFormat(format, mediaInfo);
  if (options.some((opt) => opt.key === currentQualityKey)) {
    return currentQualityKey;
  }
  if (format === "audio_only") {
    return options.find((o) => o.key === "mp3_320")?.key ?? options[0]?.key ?? "mp3_320";
  }
  if (format === "original") {
    return "original";
  }
  return options.find((o) => o.key === "best")?.key ?? options[0]?.key ?? "best";
}

export function buildDownloadRequestFields(
  format: FormatChoice,
  qualityKey: string,
  mediaInfo?: MediaInfo | null
): Pick<
  DownloadRequest,
  | "formatId"
  | "extractAudioOnly"
  | "audioFormat"
  | "container"
  | "maxHeight"
  | "audioQuality"
> {
  const effectiveFormat = coerceFormatForMedia(format, mediaInfo);
  const options = getQualityOptionsForFormat(effectiveFormat, mediaInfo);
  const selected =
    options.find((o) => o.key === qualityKey) ??
    options.find((o) => o.key === coerceQualityKeyForFormat(effectiveFormat, qualityKey, mediaInfo)) ??
    options[0];

  if (effectiveFormat === "original") {
    return {
      formatId: null,
      extractAudioOnly: false,
      audioFormat: null,
      container: null,
      maxHeight: null,
      audioQuality: null,
    };
  }

  if (effectiveFormat === "audio_only") {
    return {
      formatId: null,
      extractAudioOnly: true,
      audioFormat: selected?.audioFormat ?? "mp3",
      container: null,
      maxHeight: null,
      audioQuality: selected?.audioQuality ?? "320K",
    };
  }

  return {
    formatId: selected?.formatId ?? null,
    extractAudioOnly: false,
    audioFormat: null,
    container: selected?.container ?? (effectiveFormat === "webm" ? "webm" : "mp4"),
    maxHeight: selected?.maxHeight ?? null,
    audioQuality: null,
  };
}
