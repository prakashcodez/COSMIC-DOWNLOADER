/**
 * URL validation, multi-URL extraction, platform detection & collection detection.
 * Pure TypeScript module (Node 24 `--test` compatible).
 */

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.length > 0 &&
      parsed.hostname.includes(".")
    );
  } catch {
    return false;
  }
}

/**
 * Extracts deduplicated valid http(s) URLs from pasted text (newlines, spaces, tabs,
 * optional wrapping quotes or angle brackets).
 */
export function extractUrlsFromText(text: string): string[] {
  if (!text || !text.trim()) return [];
  const tokens = text.split(/[\s\r\n]+/);
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const token of tokens) {
    if (!token) continue;
    let cleaned = token.replace(/^[<"'(]+/, "");
    while (
      cleaned.length > 0 &&
      /[,;>"')]/.test(cleaned[cleaned.length - 1])
    ) {
      if (cleaned.endsWith(")")) {
        const openCount = (cleaned.match(/\(/g) ?? []).length;
        const closeCount = (cleaned.match(/\)/g) ?? []).length;
        if (closeCount <= openCount) break;
      }
      cleaned = cleaned.slice(0, -1);
    }

    if (!isValidHttpUrl(cleaned)) continue;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      urls.push(cleaned);
    }
  }

  return urls;
}

/**
 * Normalizes multi-line pasted clipboard text into single-line space-separated URLs
 * so single-line `<input type="text">` does not concatenate adjacent URLs.
 */
export function normalizePastedUrlText(text: string): string {
  return text
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Detects unambiguous channel, playlist, board, profile, or gallery URLs
 * that belong in Explore rather than flooding single-item Home downloads.
 */
export function looksLikeCollectionUrl(rawUrl: string): boolean {
  if (!isValidHttpUrl(rawUrl)) return false;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const path = parsed.pathname;
  const lowerPath = path.toLowerCase();
  const segments = path
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  // YouTube channels, handles, playlists
  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com"
  ) {
    if (lowerPath === "/watch" || lowerPath.startsWith("/watch/")) {
      return false;
    }
    if (lowerPath.startsWith("/shorts/") || lowerPath.startsWith("/live/")) {
      return false;
    }
    if (lowerPath === "/playlist" && parsed.searchParams.has("list")) {
      return true;
    }
    if (
      segments.length >= 1 &&
      (segments[0].startsWith("@") ||
        segments[0] === "channel" ||
        segments[0] === "c" ||
        segments[0] === "user")
    ) {
      return true;
    }
    return false;
  }

  if (host === "youtu.be") {
    return false;
  }

  // Pinterest boards & user collections (single pins are /pin/<id>/)
  if (host === "pinterest.com" || host.endsWith(".pinterest.com")) {
    if (segments.length === 0) return false;
    const first = segments[0].toLowerCase();
    if (
      first === "pin" ||
      first === "ideas" ||
      first === "search" ||
      first === "settings" ||
      first === "today" ||
      first === "business"
    ) {
      return false;
    }
    // /<user>/<board>/ or /<user>/_saved/
    if (segments.length >= 2) {
      return true;
    }
    return false;
  }

  // Wikimedia Commons Categories
  if (host === "commons.wikimedia.org") {
    if (
      lowerPath.includes("/wiki/category:") ||
      lowerPath.includes("category:")
    ) {
      return true;
    }
  }

  // DeviantArt galleries & favorites
  if (host === "deviantart.com" || host.endsWith(".deviantart.com")) {
    if (
      segments.length >= 2 &&
      (segments[1].toLowerCase() === "gallery" ||
        segments[1].toLowerCase() === "favourites")
    ) {
      return true;
    }
    if (segments.length === 1) {
      return true;
    }
    return false;
  }

  // Instagram profiles (not /p/, /reel/, /reels/, /tv/, /stories/)
  if (host === "instagram.com") {
    if (segments.length === 1) {
      const first = segments[0].toLowerCase();
      if (
        !["p", "reel", "reels", "tv", "stories", "explore", "accounts"].includes(
          first
        )
      ) {
        return true;
      }
    }
    return false;
  }

  // TikTok profiles (/@user without /video/)
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    if (
      segments.length === 1 &&
      segments[0].startsWith("@")
    ) {
      return true;
    }
    return false;
  }

  // Pixiv users / bookmarks
  if (host === "pixiv.net" || host.endsWith(".pixiv.net")) {
    if (lowerPath.includes("/users/") && !lowerPath.includes("/artworks/")) {
      return true;
    }
    return false;
  }

  // SoundCloud sets / playlists / user tracks
  if (host === "soundcloud.com") {
    if (
      segments.length >= 3 &&
      (segments[1].toLowerCase() === "sets" ||
        segments[1].toLowerCase() === "tracks" ||
        segments[1].toLowerCase() === "albums")
    ) {
      return true;
    }
    return false;
  }

  // Generic explicit collection paths
  if (
    /\/(gallery|galleries|album|albums|playlist|playlists)\b/i.test(lowerPath)
  ) {
    return true;
  }

  return false;
}

export function detectPlatformHint(rawUrl: string): string {
  if (!isValidHttpUrl(rawUrl)) return "Web";
  let host = "";
  try {
    host = new URL(rawUrl.trim()).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "Web";
  }

  if (
    host === "youtube.com" ||
    host === "youtu.be" ||
    host.endsWith(".youtube.com")
  ) {
    return "YouTube";
  }
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    return "Instagram";
  }
  if (
    host === "x.com" ||
    host === "twitter.com" ||
    host.endsWith(".x.com") ||
    host.endsWith(".twitter.com")
  ) {
    return "X (Twitter)";
  }
  if (host === "pinterest.com" || host.endsWith(".pinterest.com")) {
    return "Pinterest";
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return "TikTok";
  }
  if (host === "reddit.com" || host.endsWith(".reddit.com") || host === "v.redd.it") {
    return "Reddit";
  }
  if (host === "deviantart.com" || host.endsWith(".deviantart.com")) {
    return "DeviantArt";
  }
  if (host === "commons.wikimedia.org" || host.endsWith(".wikimedia.org")) {
    return "Wikimedia";
  }
  if (host === "pixiv.net" || host.endsWith(".pixiv.net")) {
    return "Pixiv";
  }
  if (host === "soundcloud.com" || host.endsWith(".soundcloud.com")) {
    return "SoundCloud";
  }
  if (host === "twitch.tv" || host.endsWith(".twitch.tv")) {
    return "Twitch";
  }
  if (host === "vimeo.com" || host.endsWith(".vimeo.com")) {
    return "Vimeo";
  }

  return host;
}
