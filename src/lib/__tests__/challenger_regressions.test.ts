// @ts-expect-error Node 24 built-in test runner (no @types/node needed)
import { describe, it } from "node:test";
// @ts-expect-error Node 24 built-in assert module (no @types/node needed)
import assert from "node:assert/strict";
import type { MediaInfo } from "../../types/mediaCore.ts";
import {
  buildDownloadRequestFields,
  coerceFormatForMedia,
  coerceQualityKeyForFormat,
  getFormatOptions,
  getQualityOptionsForFormat,
} from "../formatOptions.ts";
import {
  extractUrlsFromText,
  looksLikeCollectionUrl,
} from "../urlUtils.ts";

const h264OnlyMedia: MediaInfo = {
  engineId: "yt-dlp",
  platform: "Instagram",
  extractorKey: "Instagram",
  sourceUrl: "https://www.instagram.com/reel/C999/",
  kind: "video",
  id: "C999",
  title: "H.264 Only Clip",
  uploader: "creator",
  durationSeconds: 18,
  thumbnailUrl: null,
  formats: [
    {
      formatId: "h264-1080",
      label: "1080p avc1",
      ext: "mp4",
      kind: "video_only",
      width: 1080,
      height: 1920,
      fps: 30,
      vcodec: "avc1.64002a",
      acodec: "none",
      filesizeBytes: 5_000_000,
      isEstimatedSize: false,
    },
    {
      formatId: "aac-128",
      label: "m4a audio",
      ext: "m4a",
      kind: "audio_only",
      width: null,
      height: null,
      fps: null,
      vcodec: "none",
      acodec: "mp4a.40.2",
      filesizeBytes: 400_000,
      isEstimatedSize: false,
    },
  ],
  items: [],
  warnings: [],
};

const storyboardOnlyMedia: MediaInfo = {
  engineId: "yt-dlp",
  platform: "YouTube",
  extractorKey: "Youtube",
  sourceUrl: "https://www.youtube.com/watch?v=sb_only",
  kind: "video",
  id: "sb_only",
  title: "Storyboard Only Edge Case",
  uploader: null,
  durationSeconds: 30,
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
  ],
  items: [],
  warnings: [],
};

describe("challenger boundary & regression checks", () => {
  it("switches H.264-only video cleanly to FFmpeg WebM transcode with formatId=null", () => {
    const webmOptions = getQualityOptionsForFormat("webm", h264OnlyMedia);
    assert.ok(webmOptions.length >= 2);
    assert.ok(webmOptions.every((opt) => opt.formatId === null));
    assert.ok(webmOptions.every((opt) => opt.label.includes("(FFmpeg WebM)")));

    const req = buildDownloadRequestFields("webm", "1920", h264OnlyMedia);
    assert.deepEqual(req, {
      formatId: null,
      extractAudioOnly: false,
      audioFormat: null,
      container: "webm",
      maxHeight: 1920,
      audioQuality: null,
    });
  });

  it("excludes mhtml/storyboard formats and falls back to pre-analysis video heights", () => {
    const mp4Options = getQualityOptionsForFormat("mp4", storyboardOnlyMedia);
    assert.deepEqual(
      mp4Options.map((o) => o.key),
      ["best", "2160", "1440", "1080", "720", "480", "360"]
    );
    assert.ok(!mp4Options.some((o) => o.formatId === "sb0"));

    const webmOptions = getQualityOptionsForFormat("webm", storyboardOnlyMedia);
    assert.deepEqual(
      webmOptions.map((o) => o.key),
      ["best", "2160", "1440", "1080", "720", "480", "360"]
    );
  });

  it("coerces audio-only media format and switches quality keys across containers", () => {
    const audioOnlyMedia: MediaInfo = {
      ...h264OnlyMedia,
      kind: "audio",
      formats: [h264OnlyMedia.formats[1]],
    };
    assert.deepEqual(
      getFormatOptions(audioOnlyMedia).map((f) => f.value),
      ["audio_only"]
    );
    assert.equal(coerceFormatForMedia("mp4", audioOnlyMedia), "audio_only");
    assert.equal(
      coerceQualityKeyForFormat("audio_only", "1080", h264OnlyMedia),
      "mp3_320"
    );
  });

  it("parses a 20-URL batch paste with duplicates and invalid URLs cleanly", () => {
    const valid20 = Array.from(
      { length: 20 },
      (_, idx) => `https://www.youtube.com/watch?v=vid_${String(idx + 1).padStart(2, "0")}`
    );
    const noisyBatch = [
      ...valid20.slice(0, 10),
      "not-a-url",
      "ftp://example.com/file.mp4",
      "javascript:alert(1)",
      valid20[0], // duplicate
      `<${valid20[3]}>,`, // wrapped duplicate
      "https://localhost/test",
      ...valid20.slice(10, 20),
      valid20[19], // duplicate
    ].join("\n");

    const extracted = extractUrlsFromText(noisyBatch);
    assert.equal(extracted.length, 20);
    assert.deepEqual(extracted, valid20);
  });

  it("distinguishes YouTube handles/playlists and Pinterest boards vs single items", () => {
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/@NASA"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/@NASA/videos"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/playlist?list=PL123"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/watch?v=abc"), false);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/shorts/abc"), false);
    assert.equal(looksLikeCollectionUrl("https://www.pinterest.com/user/board-name/"), true);
    assert.equal(looksLikeCollectionUrl("https://www.pinterest.com/pin/123456789/"), false);
  });

  it("preserves balanced trailing parentheses in Wikipedia/Wikimedia URLs", () => {
    const wikiUrl = "https://en.wikipedia.org/wiki/Python_(programming_language)";
    const extracted = extractUrlsFromText(wikiUrl);
    assert.deepEqual(extracted, [wikiUrl]);
  });
});
