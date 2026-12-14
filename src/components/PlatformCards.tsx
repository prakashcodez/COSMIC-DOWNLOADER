import type { LucideIcon } from "lucide-react";
import youtube3d from "../assets/platforms/youtube-3d.png";
import instagram3d from "../assets/platforms/instagram-3d.png";
import x3d from "../assets/platforms/x-3d.png";
import pinterest3d from "../assets/platforms/pinterest-3d.png";
import ytFolderLight from "../assets/folders/youtube-light.png";
import ytFolderDark from "../assets/folders/youtube-dark.png";
import igFolderLight from "../assets/folders/instagram-light.png";
import igFolderDark from "../assets/folders/instagram-dark.png";
import xFolderLight from "../assets/folders/x-light.png";
import xFolderDark from "../assets/folders/x-dark.png";
import pinFolderLight from "../assets/folders/pinterest-light.png";
import pinFolderDark from "../assets/folders/pinterest-dark.png";
import moreFolderLight from "../assets/folders/more-light.png";
import moreFolderDark from "../assets/folders/more-dark.png";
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

const FOLDER_PNG_ASSETS: Partial<
  Record<PlatformFolderVisualId, { light: string; dark: string }>
> = {
  youtube: { light: ytFolderLight, dark: ytFolderDark },
  instagram: { light: igFolderLight, dark: igFolderDark },
  x: { light: xFolderLight, dark: xFolderDark },
  pinterest: { light: pinFolderLight, dark: pinFolderDark },
  more: { light: moreFolderLight, dark: moreFolderDark },
};

function FolderEmbossedTexture({ id }: { id: PlatformFolderVisualId }) {
  switch (id) {
    case "tiktok":
      return (
        <g className="folder-emboss-art">
          <path d="M183 56 V36 C187 40 192 42 197 42" />
          <circle cx="179" cy="56" r="4.5" />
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
    default:
      return null;
  }
}

export function FolderBackdropSvg({
  id,
  clipPrefix = "home",
}: {
  id: PlatformFolderVisualId;
  clipPrefix?: string;
}) {
  const pngPair = FOLDER_PNG_ASSETS[id];
  if (pngPair) {
    return (
      <div className="folder-image-backdrop" aria-hidden="true">
        <img src={pngPair.light} alt="" className="folder-img folder-img-light" />
        <img src={pngPair.dark} alt="" className="folder-img folder-img-dark" />
      </div>
    );
  }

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
              <FallbackIcon size={28} strokeWidth={2.2} />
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
