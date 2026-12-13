// @ts-expect-error Node 24 built-in test runner (no @types/node needed)
import { describe, it } from "node:test";
// @ts-expect-error Node 24 built-in assert module (no @types/node needed)
import assert from "node:assert/strict";
import {
  detectPlatformHint,
  extractUrlsFromText,
  isValidHttpUrl,
  looksLikeCollectionUrl,
  normalizePastedUrlText,
} from "../urlUtils.ts";

describe("urlUtils", () => {
  it("validates http and https URLs strictly", () => {
    assert.equal(isValidHttpUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw"), true);
    assert.equal(isValidHttpUrl("http://example.com/video.mp4"), true);
    assert.equal(isValidHttpUrl("ftp://example.com/file.mp4"), false);
    assert.equal(isValidHttpUrl("javascript:alert(1)"), false);
    assert.equal(isValidHttpUrl("not a url"), false);
    assert.equal(isValidHttpUrl("https://localhost"), false);
    assert.equal(isValidHttpUrl(""), false);
  });

  it("extracts and deduplicates multi-line pasted URLs", () => {
    const pasted = `
      https://www.youtube.com/watch?v=jNQXAC9IVRw
      <https://www.instagram.com/reel/C123456/>,
      invalid-token
      https://www.youtube.com/watch?v=jNQXAC9IVRw
      "https://x.com/user/status/12345"
      (https://example.com/wrapped)
      https://en.wikipedia.org/wiki/Python_(programming_language)
    `;
    const urls = extractUrlsFromText(pasted);
    assert.deepEqual(urls, [
      "https://www.youtube.com/watch?v=jNQXAC9IVRw",
      "https://www.instagram.com/reel/C123456/",
      "https://x.com/user/status/12345",
      "https://example.com/wrapped",
      "https://en.wikipedia.org/wiki/Python_(programming_language)",
    ]);
  });

  it("normalizes newlines into space-separated text for single-line paste", () => {
    const normalized = normalizePastedUrlText(
      "https://a.com/1\r\nhttps://b.com/2\n\n  https://c.com/3  "
    );
    assert.equal(normalized, "https://a.com/1 https://b.com/2 https://c.com/3");
  });

  it("detects unambiguous collection URLs while leaving single items false", () => {
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/playlist?list=PL123"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/@mkbhd"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/c/Veritasium"), true);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/user/scishow"), true);
    assert.equal(looksLikeCollectionUrl("https://www.pinterest.com/nasa/space-art/"), true);
    assert.equal(looksLikeCollectionUrl("https://commons.wikimedia.org/wiki/Category:Nebulae"), true);
    assert.equal(looksLikeCollectionUrl("https://www.deviantart.com/artist/gallery"), true);
    assert.equal(looksLikeCollectionUrl("https://www.instagram.com/nasa/"), true);

    // Single items must NOT be flagged as collections
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw"), false);
    assert.equal(looksLikeCollectionUrl("https://www.youtube.com/watch?v=jNQXAC9IVRw&list=PL123"), false);
    assert.equal(looksLikeCollectionUrl("https://youtu.be/jNQXAC9IVRw"), false);
    assert.equal(looksLikeCollectionUrl("https://www.pinterest.com/pin/123456789/"), false);
    assert.equal(looksLikeCollectionUrl("https://www.instagram.com/reel/C12345/"), false);
    assert.equal(looksLikeCollectionUrl("https://www.instagram.com/p/C12345/"), false);
    assert.equal(looksLikeCollectionUrl("https://x.com/SpaceX/status/123456"), false);
  });

  it("detects platform hints accurately", () => {
    assert.equal(detectPlatformHint("https://youtu.be/abc"), "YouTube");
    assert.equal(detectPlatformHint("https://www.instagram.com/p/abc/"), "Instagram");
    assert.equal(detectPlatformHint("https://twitter.com/nasa/status/1"), "X (Twitter)");
    assert.equal(detectPlatformHint("https://in.pinterest.com/pin/123/"), "Pinterest");
    assert.equal(detectPlatformHint("https://commons.wikimedia.org/wiki/Category:Earth"), "Wikimedia");
    assert.equal(detectPlatformHint("https://vimeo.com/123456"), "Vimeo");
  });
});
