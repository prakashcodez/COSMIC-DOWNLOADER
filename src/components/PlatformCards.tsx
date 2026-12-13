import youtube3d from "../assets/platforms/youtube-3d.png";
import instagram3d from "../assets/platforms/instagram-3d.png";
import x3d from "../assets/platforms/x-3d.png";
import pinterest3d from "../assets/platforms/pinterest-3d.png";
import type { ExplorePlatformId } from "../types/mediaCore";
import "../styles/controls.css";

interface PlatformCardsProps {
  onSelectPlatform: (platformId: ExplorePlatformId) => void;
}

export interface PlatformCardConfig {
  id: "youtube" | "instagram" | "x" | "pinterest" | "more";
  explorePlatform: ExplorePlatformId;
  name: string;
  subtitle: string;
  iconPngSrc?: string;
}

export const PLATFORM_CARDS: PlatformCardConfig[] = [
  {
    id: "youtube",
    explorePlatform: "youtube",
    name: "YouTube",
    subtitle: "Videos, channels & playlists",
    iconPngSrc: youtube3d,
  },
  {
    id: "instagram",
    explorePlatform: "instagram",
    name: "Instagram",
    subtitle: "Reels, posts & stories",
    iconPngSrc: instagram3d,
  },
  {
    id: "x",
    explorePlatform: "x",
    name: "X (Twitter)",
    subtitle: "Videos & media posts",
    iconPngSrc: x3d,
  },
  {
    id: "pinterest",
    explorePlatform: "pinterest",
    name: "Pinterest",
    subtitle: "Images, pins & boards",
    iconPngSrc: pinterest3d,
  },
  {
    id: "more",
    explorePlatform: "all",
    name: "More Platforms",
    subtitle: "1000+ supported sites",
  },
];

function FolderBackdropSvg() {
  return (
    <svg
      className="folder-shape-svg"
      viewBox="0 0 220 144"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        className="folder-back-tab"
        d="M16 4 H76 C84 4 89 9 94 16 L99 22 H204 C212.8 22 220 29.2 220 38 V128 C220 136.8 212.8 144 204 144 H16 C7.2 144 0 136.8 0 128 V20 C0 11.2 7.2 4 16 4 Z"
      />
      <rect
        className="folder-front-pocket"
        x="0.75"
        y="22"
        width="218.5"
        height="121.25"
        rx="16"
      />
      <line
        className="folder-pocket-highlight"
        x1="14"
        y1="23"
        x2="206"
        y2="23"
      />
    </svg>
  );
}

function MorePlatforms3dGlyph() {
  return (
    <svg viewBox="0 0 64 64" className="platform-more-3d-svg" aria-hidden="true">
      <defs>
        <linearGradient id="more-tile-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="55%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect x="8" y="12" width="21" height="21" rx="6.5" fill="#2e2a7e" />
      <rect x="35" y="12" width="21" height="21" rx="6.5" fill="#2e2a7e" />
      <rect x="8" y="39" width="21" height="21" rx="6.5" fill="#2e2a7e" />
      <rect x="35" y="39" width="21" height="21" rx="6.5" fill="#2e2a7e" />

      <rect x="8" y="8" width="21" height="21" rx="6.5" fill="url(#more-tile-face)" />
      <rect x="35" y="8" width="21" height="21" rx="6.5" fill="url(#more-tile-face)" opacity="0.94" />
      <rect x="8" y="35" width="21" height="21" rx="6.5" fill="url(#more-tile-face)" opacity="0.94" />
      <rect x="35" y="35" width="21" height="21" rx="6.5" fill="url(#more-tile-face)" />
    </svg>
  );
}

export function PlatformCards({ onSelectPlatform }: PlatformCardsProps) {
  return (
    <section className="platforms-section" aria-label="Explore Platforms">
      <div className="section-heading">
        <h2>Explore Platforms</h2>
      </div>

      <div className="platform-folder-grid">
        {PLATFORM_CARDS.map((card) => (
          <button
            key={card.id}
            type="button"
            className={`platform-folder-card platform-${card.id}`}
            onClick={() => onSelectPlatform(card.explorePlatform)}
            title={`Open ${card.name} section in Explore`}
          >
            <FolderBackdropSvg />

            <div className="platform-folder-content">
              <div className="platform-folder-icon" aria-hidden="true">
                {card.iconPngSrc ? (
                  <img
                    src={card.iconPngSrc}
                    alt=""
                    className="platform-folder-png"
                  />
                ) : (
                  <MorePlatforms3dGlyph />
                )}
              </div>

              <div className="platform-folder-copy">
                <strong>{card.name}</strong>
                <small>{card.subtitle}</small>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
