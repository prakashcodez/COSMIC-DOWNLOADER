import type { LucideIcon } from "lucide-react";
import youtube3d from "../assets/platforms/youtube-3d.png";
import instagram3d from "../assets/platforms/instagram-3d.png";
import x3d from "../assets/platforms/x-3d.png";
import pinterest3d from "../assets/platforms/pinterest-3d.png";
import type { ExplorePlatformId } from "../types/mediaCore";
import "../styles/controls.css";

interface PlatformCardsProps {
  onSelectPlatform: (platformId: ExplorePlatformId) => void;
}

export type PlatformFolderVisualId =
  | "youtube"
  | "instagram"
  | "x"
  | "pinterest"
  | "tiktok"
  | "reddit"
  | "vimeo"
  | "soundcloud"
  | "more";

export interface PlatformCardConfig {
  id: PlatformFolderVisualId;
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

function FolderEmbossedTexture({ id }: { id: PlatformFolderVisualId }) {
  switch (id) {
    case "youtube":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle clapperboard outline */}
          <rect x="168" y="34" width="32" height="24" rx="4" />
          <path d="M168 42 H200 M174 34 L179 42 M186 34 L191 42 M181 47 L189 51 L181 55 Z" />
          {/* Bottom-right corner embossed waves */}
          <path d="M118 144 Q158 118 220 124" />
          <path d="M142 144 Q176 126 220 132" />
          <path d="M168 144 Q194 134 220 139" />
        </g>
      );
    case "instagram":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle camera outline */}
          <rect x="170" y="34" width="28" height="24" rx="6" />
          <circle cx="184" cy="46" r="5.5" />
          <circle cx="192.5" cy="39.5" r="1.4" />
          {/* Bottom-right concentric soft ripples */}
          <circle cx="198" cy="138" r="24" />
          <circle cx="198" cy="138" r="40" />
          <circle cx="198" cy="138" r="56" />
        </g>
      );
    case "x":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle quill / feather outline */}
          <path d="M196 32 C182 36 173 48 171 60 L167 64 M171 58 C184 56 194 46 196 32 Z M178 49 L188 41" />
          {/* Bottom-right crisp hex honeycomb grid */}
          <polygon points="154,116 164,110 174,116 174,128 164,134 154,128" />
          <polygon points="174,116 184,110 194,116 194,128 184,134 174,128" />
          <polygon points="194,116 204,110 214,116 214,128 204,134 194,128" />
          <polygon points="164,134 174,128 184,134 184,146 174,152 164,146" />
          <polygon points="184,134 194,128 204,134 204,146 194,152 184,146" />
        </g>
      );
    case "pinterest":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle pushpin outline */}
          <path d="M180 35 H194 L191 44 L196 49 H178 L183 44 Z M187 49 V60" />
          {/* Bottom-right concentric arcs */}
          <circle cx="204" cy="136" r="20" />
          <circle cx="204" cy="136" r="35" />
          <circle cx="204" cy="136" r="50" />
        </g>
      );
    case "tiktok":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle music note */}
          <path d="M183 56 V36 C187 40 192 42 197 42" />
          <circle cx="179" cy="56" r="4.5" />
          {/* Bottom-right angled rhythm bars */}
          <line x1="158" y1="142" x2="178" y2="118" />
          <line x1="176" y1="142" x2="196" y2="118" />
          <line x1="194" y1="142" x2="214" y2="118" />
        </g>
      );
    case "reddit":
      return (
        <g className="folder-emboss-art">
          <rect x="171" y="35" width="26" height="20" rx="5" />
          <path d="M178 55 L174 61 L185 55" />
          <circle cx="196" cy="134" r="22" />
          <circle cx="196" cy="134" r="38" />
        </g>
      );
    case "vimeo":
      return (
        <g className="folder-emboss-art">
          <rect x="169" y="36" width="24" height="18" rx="4" />
          <path d="M193 42 L201 38 V52 L193 48" />
          <path d="M132 144 Q166 122 220 128" />
          <path d="M160 144 Q188 132 220 137" />
        </g>
      );
    case "soundcloud":
      return (
        <g className="folder-emboss-art">
          <line x1="172" y1="53" x2="172" y2="45" />
          <line x1="179" y1="53" x2="179" y2="39" />
          <line x1="186" y1="53" x2="186" y2="35" />
          <line x1="193" y1="53" x2="193" y2="42" />
          <circle cx="198" cy="138" r="26" />
          <circle cx="198" cy="138" r="44" />
        </g>
      );
    case "more":
      return (
        <g className="folder-emboss-art">
          {/* Top-right subtle stacked layers */}
          <polygon points="184,33 199,40 184,47 169,40" />
          <polyline points="169,46 184,53 199,46" />
          <polyline points="169,52 184,59 199,52" />
          {/* Bottom-right gentle layered arches */}
          <path d="M126 144 Q174 114 220 124" />
          <path d="M154 144 Q188 127 220 135" />
        </g>
      );
  }
}

export function FolderBackdropSvg({
  id,
  clipPrefix = "home",
}: {
  id: PlatformFolderVisualId;
  clipPrefix?: string;
}) {
  const clipId = `folder-clip-${clipPrefix}-${id}`;
  return (
    <svg
      className="folder-shape-svg"
      viewBox="0 0 220 148"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="1" y="22" width="218" height="125" rx="16" />
        </clipPath>
      </defs>
      <path
        className="folder-back-tab"
        d="M16 4 H78 C86 4 91 9 96 16 L101 22 H204 C212.8 22 220 29.2 220 38 V132 C220 140.8 212.8 148 204 148 H16 C7.2 148 0 140.8 0 132 V20 C0 11.2 7.2 4 16 4 Z"
      />
      <rect
        className="folder-front-pocket"
        x="0.75"
        y="22"
        width="218.5"
        height="125.25"
        rx="16"
      />
      <g clipPath={`url(#${clipId})`}>
        <FolderEmbossedTexture id={id} />
      </g>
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

export function MorePlatforms3dGlyph() {
  return (
    <svg viewBox="0 0 64 64" className="platform-more-3d-svg" aria-hidden="true">
      <rect x="8" y="12" width="21" height="21" rx="6.5" fill="#1d4ed8" />
      <rect x="35" y="12" width="21" height="21" rx="6.5" fill="#1d4ed8" />
      <rect x="8" y="39" width="21" height="21" rx="6.5" fill="#1d4ed8" />
      <rect x="35" y="39" width="21" height="21" rx="6.5" fill="#1d4ed8" />

      <rect x="8" y="8" width="21" height="21" rx="6.5" fill="#3b82f6" />
      <rect x="35" y="8" width="21" height="21" rx="6.5" fill="#4f8ef7" />
      <rect x="8" y="35" width="21" height="21" rx="6.5" fill="#4f8ef7" />
      <rect x="35" y="35" width="21" height="21" rx="6.5" fill="#2563eb" />
    </svg>
  );
}

interface FolderPlatformCardProps {
  visualId: PlatformFolderVisualId;
  clipPrefix?: string;
  name: string;
  subtitle: string;
  iconPngSrc?: string;
  fallbackIcon?: LucideIcon;
  selected?: boolean;
  onClick: () => void;
  title?: string;
}

export function FolderPlatformCard({
  visualId,
  clipPrefix = "folder",
  name,
  subtitle,
  iconPngSrc,
  fallbackIcon: FallbackIcon,
  selected = false,
  onClick,
  title,
}: FolderPlatformCardProps) {
  return (
    <button
      type="button"
      className={`platform-folder-card platform-${visualId} ${
        selected ? "is-selected" : ""
      }`}
      onClick={onClick}
      title={title}
    >
      <FolderBackdropSvg id={visualId} clipPrefix={clipPrefix} />

      <div className="platform-folder-content">
        <div className="platform-folder-icon" aria-hidden="true">
          {iconPngSrc ? (
            <img src={iconPngSrc} alt="" className="platform-folder-png" />
          ) : FallbackIcon ? (
            <div className="platform-solid-tile">
              <FallbackIcon size={26} strokeWidth={2.2} />
            </div>
          ) : (
            <MorePlatforms3dGlyph />
          )}
        </div>

        <div className="platform-folder-copy">
          <strong>{name}</strong>
          <small>{subtitle}</small>
        </div>
      </div>
    </button>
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
          <FolderPlatformCard
            key={card.id}
            visualId={card.id}
            clipPrefix="home"
            name={card.name}
            subtitle={card.subtitle}
            iconPngSrc={card.iconPngSrc}
            onClick={() => onSelectPlatform(card.explorePlatform)}
            title={`Open ${card.name} section in Explore`}
          />
        ))}
      </div>
    </section>
  );
}
