// @ts-expect-error Node 24 built-in test runner (no @types/node needed)
import { describe, it } from "node:test";
// @ts-expect-error Node 24 built-in assert module (no @types/node needed)
import assert from "node:assert/strict";
import type { MediaInfo } from "../../types/mediaCore.ts";
import {
  buildDownloadRequestFields,
  coerceQualityKeyForFormat,
  getDefaultFormatForMedia,
  getFormatOptions,
  getQualityOptionsForFormat,
} from "../formatOptions.ts";

const ytMediaWithWebm: MediaInfo = {
  engineId: "yt-dlp",
  platform: "YouTube",
  extractorKey: "Youtube",
  sourceUrl: "https://www.youtube.com/watch?v=test",
  kind: "video",
  id: "test",
  title: "Sample Video",
  uploader: "Creator",
  durationSeconds: 120,
  thumbnailUrl: null,
  formats: [
    {
      formatId: "sb0",
      label: "storyboard",
      ext: "mhtml",
      kind: "image",
      width: 160,
      height: 90,
      fps: null,
      vcodec: null,
      acodec: null,
      filesizeBytes: null,
      isEstimatedSize: false,
    },
    {
      formatId: "137",
      label: "1080p avc1",
      ext: "mp4",
      kind: "video_only",
      width: 1920,
      height: 1080,
      fps: 30,
      vcodec: "avc1.640028",
      acodec: "none",
      filesizeBytes: 25_000_000,
      isEstimatedSize: false,
    },
    {
      formatId: "248",
      label: "1080p vp9",
      ext: "webm",
      kind: "video_only",
      width: 1920,
      height: 1080,
      fps: 30,
      vcodec: "vp09.00.40.08",
      acodec: "none",
      filesizeBytes: 18_000_000,
      isEstimatedSize: false,
    },
    {
      formatId: "136",
      label: "720p avc1",
      ext: "mp4",
      kind: "video_only",
      width: 1280,
      height: 720,
      fps: 30,
      vcodec: "avc1.4d401f",
      acodec: "none",
      filesizeBytes: 12_000_000,
      isEstimatedSize: false,
    },
    {
      formatId: "251",
      label: "opus audio",
      ext: "webm",
      kind: "audio_only",
      width: null,
      height: null,
      fps: null,
      vcodec: "none",
      acodec: "opus",
      filesizeBytes: 2_000_000,
      isEstimatedSize: false,
    },
  ],
  items: [],
  warnings: [],
};

const mp4OnlyMedia: MediaInfo = {
  ...ytMediaWithWebm,
  platform: "Instagram",
  extractorKey: "Instagram",
  formats: [
    {
      formatId: "dash-v-1080",
      label: "1080p h264",
      ext: "mp4",
      kind: "video_only",
      width: 1080,
      height: 1920,
      fps: 30,
      vcodec: "avc1.64002a",
      acodec: "none",
      filesizeBytes: 14_000_000,
      isEstimatedSize: false,
    },
    {
      formatId: "dash-v-720",
      label: "720p h264",
      ext: "mp4",
      kind: "video+audio",
      width: 720,
      height: 1280,
      fps: 30,
      vcodec: "avc1.4d401f",
      acodec: "mp4a.40.2",
      filesizeBytes: 8_000_000,
      isEstimatedSize: false,
    },
  ],
};

const galleryMedia: MediaInfo = {
  engineId: "gallery-dl",
  platform: "Pinterest",
  extractorKey: "pinterest",
  sourceUrl: "https://www.pinterest.com/pin/123/",
  kind: "image",
  id: "123",
  title: "Pin",
  uploader: "User",
  durationSeconds: null,
  thumbnailUrl: null,
  formats: [
    {
      formatId: "orig",
      label: "Original",
      ext: "jpg",
      kind: "image",
      width: 1200,
      height: 1800,
      fps: null,
      vcodec: null,
      acodec: null,
      filesizeBytes: 420_000,
      isEstimatedSize: false,
    },
  ],
  items: [],
  warnings: [],
};

describe("formatOptions", () => {
  it("provides pre-analysis defaults when mediaInfo is null", () => {
    const formats = getFormatOptions(null);
    assert.deepEqual(
      formats.map((f) => f.value),
      ["mp4", "webm", "audio_only"]
    );

    const mp4Qualities = getQualityOptionsForFormat("mp4", null);
    assert.deepEqual(
      mp4Qualities.map((q) => q.key),
      ["best", "2160", "1440", "1080", "720", "480", "360"]
    );
  });

  it("picks native avc1 for MP4 and native vp9 for WebM when present", () => {
    const mp4Q = getQualityOptionsForFormat("mp4", ytMediaWithWebm);
    assert.equal(mp4Q.find((q) => q.key === "1080")?.formatId, "137");
    assert.equal(mp4Q.find((q) => q.key === "720")?.formatId, "136");

    const webmQ = getQualityOptionsForFormat("webm", ytMediaWithWebm);
    assert.equal(webmQ.find((q) => q.key === "1080")?.formatId, "248");
    // 720p is MP4-only so native WebM list omits 720p
    assert.equal(webmQ.find((q) => q.key === "720"), undefined);
  });

  it("falls back to (FFmpeg WebM) with formatId=null when no native WebM streams exist", () => {
    const webmQ = getQualityOptionsForFormat("webm", mp4OnlyMedia);
    const best = webmQ.find((q) => q.key === "best");
    const q1920 = webmQ.find((q) => q.key === "1920");
    assert.ok(best?.label.includes("(FFmpeg WebM)"));
    assert.equal(best?.formatId, null);
    assert.ok(q1920?.label.includes("(FFmpeg WebM)"));
    assert.ok(q1920?.label.includes("1080p (Full HD · Vertical)"));
    assert.equal(q1920?.formatId, null);
    assert.equal(q1920?.maxHeight, 1920);
  });

  it("handles gallery-dl original image and audio_only presets", () => {
    assert.equal(getDefaultFormatForMedia(galleryMedia), "original");
    assert.deepEqual(
      getFormatOptions(galleryMedia).map((f) => f.value),
      ["original"]
    );
    const audioQ = getQualityOptionsForFormat("audio_only", ytMediaWithWebm);
    assert.deepEqual(
      audioQ.map((q) => q.key),
      ["mp3_320", "mp3_192", "mp3_128", "m4a_best", "opus_best", "flac_lossless"]
    );
  });

  it("coerces invalid quality keys when switching formats and builds DownloadRequest fields", () => {
    assert.equal(coerceQualityKeyForFormat("audio_only", "1080", ytMediaWithWebm), "mp3_320");
    assert.equal(coerceQualityKeyForFormat("mp4", "mp3_320", ytMediaWithWebm), "best");

    const audioReq = buildDownloadRequestFields("audio_only", "mp3_192", ytMediaWithWebm);
    assert.deepEqual(audioReq, {
      formatId: null,
      extractAudioOnly: true,
      audioFormat: "mp3",
      container: null,
      maxHeight: null,
      audioQuality: "192K",
    });

    const mp4Req = buildDownloadRequestFields("mp4", "1080", ytMediaWithWebm);
    assert.deepEqual(mp4Req, {
      formatId: "137",
      extractAudioOnly: false,
      audioFormat: null,
      container: "mp4",
      maxHeight: 1080,
      audioQuality: null,
    });
  });
});
