import { useEffect, useId, useRef, useState } from "react";
import { AudioLines, MessageSquare, Video, type LucideIcon } from "lucide-react";
import youtube3d from "../assets/platforms/youtube-3d.png";
import instagram3d from "../assets/platforms/instagram-3d.png";
import x3d from "../assets/platforms/x-3d.png";
import pinterest3d from "../assets/platforms/pinterest-3d.png";
import tiktok3d from "../assets/platforms/tiktok-3d.png";
import ytFolderLight from "../assets/folders/youtube-light.png";
import ytFolderDark from "../assets/folders/youtube-dark.png";
import igFolderLight from "../assets/folders/instagram-light.png";
import igFolderDark from "../assets/folders/instagram-dark.png";
import xFolderLight from "../assets/folders/x-light.png";
import xFolderDark from "../assets/folders/x-dark.png";
import pinFolderLight from "../assets/folders/pinterest-light.png";
import pinFolderDark from "../assets/folders/pinterest-dark.png";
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
};

function FolderEmbossedTexture({ id }: { id: PlatformFolderVisualId }) {
  switch (id) {
    case "tiktok":
      return (
        <g className="folder-emboss-art">
          <circle cx="196" cy="134" r="22" />
          <line x1="158" y1="142" x2="178" y2="118" />
          <line x1="176" y1="142" x2="196" y2="118" />
          <line x1="194" y1="142" x2="214" y2="118" />
        </g>
      );
    case "reddit":
      return (
        <g className="folder-emboss-art">
          <circle cx="196" cy="134" r="22" />
          <circle cx="196" cy="134" r="38" />
        </g>
      );
    case "vimeo":
      return (
        <g className="folder-emboss-art">
          <path d="M132 144 Q166 122 220 128" />
          <path d="M160 144 Q188 132 220 137" />
        </g>
      );
    case "soundcloud":
      return (
        <g className="folder-emboss-art">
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

/* ---------- 21st.dev-inspired Compact Glassmorphic Folder for More Platforms ---------- */

const glassPathL = (w: number, h: number, r: number, d: number, tw: number, s: number) =>
  `M0 ${r}A${r} ${r} 0 0 1 ${r} 0L${tw} 0C${tw + s * 0.55} 0 ${tw + s * 0.45} ${d} ${tw + s} ${d}L${w - r} ${d}A${r} ${r} 0 0 1 ${w} ${d + r}L${w} ${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}L${r} ${h}A${r} ${r} 0 0 1 0 ${h - r}Z`;

const glassPathR = (w: number, h: number, r: number, d: number, tw: number, s: number) => {
  const x = w - tw;
  return `M0 ${d + r}A${r} ${r} 0 0 1 ${r} ${d}L${x - s} ${d}C${x - s * 0.45} ${d} ${x - s * 0.55} 0 ${x} 0L${w - r} 0A${r} ${r} 0 0 1 ${w} ${r}L${w} ${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}L${r} ${h}A${r} ${r} 0 0 1 0 ${h - r}Z`;
};

function useGlassFolderShape(
  ref: React.RefObject<HTMLDivElement | null>,
  make: (w: number, h: number) => string
) {
  const [d, setD] = useState("");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      if (el.offsetWidth > 0 && el.offsetHeight > 0) {
        setD(make(el.offsetWidth, el.offsetHeight));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return d;
}

const GLASS_FANNED_ICONS: Array<{
  label: string;
  pngSrc?: string;
  bg?: string;
  Icon?: LucideIcon;
}> = [
  { label: "TikTok", pngSrc: tiktok3d },
  { label: "Reddit", bg: "linear-gradient(135deg, #fb923c, #ea580c)", Icon: MessageSquare },
  { label: "Vimeo", bg: "linear-gradient(135deg, #38bdf8, #0284c7)", Icon: Video },
  { label: "SoundCloud", bg: "linear-gradient(135deg, #f59e0b, #d97706)", Icon: AudioLines },
];

export function MorePlatformsGlassCard({
  onClick,
  title,
}: {
  onClick: () => void;
  title?: string;
}) {
  const gid = useId().replace(/:/g, "");
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);

  const frontD = useGlassFolderShape(frontRef, (w, h) =>
    glassPathL(w, h, 16, 15, Math.round(w * 0.42), 26)
  );
  const backD = useGlassFolderShape(backRef, (w, h) =>
    glassPathR(w, h, 16, 15, Math.round(w * 0.4), 26)
  );

  const n = GLASS_FANNED_ICONS.length;
  const rs = 22 / (n - 1);
  const spread = hover ? 30 : 23;

  return (
    <button
      type="button"
      className={`glass-folder-card ${hover ? "is-open" : ""}`}
      onClick={onClick}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
      title={title}
    >
      {/* Subtle Cosmic Blue radial glow behind folder */}
      <div className="glass-folder-glow" aria-hidden="true" />

      {/* Back glass plate with right-aligned tab */}
      <div
        ref={backRef}
        className="glass-folder-back"
        style={{ clipPath: backD ? `path('${backD}')` : undefined }}
        aria-hidden="true"
      >
        <svg className="glass-folder-stroke-svg" aria-hidden="true">
          <path d={backD} className="glass-folder-back-stroke" />
        </svg>
      </div>

      {/* Fanned platform mini-tiles tucked behind frosted front glass */}
      <div className="glass-folder-fan" aria-hidden="true">
        {GLASS_FANNED_ICONS.map((item, i) => {
          const k = i - (n - 1) / 2;
          const y = k * k * 3.5 - (hover ? 8 : 0);
          const rot = k * rs * (hover ? 1.15 : 0.95);
          const ItemIcon = item.Icon;
          return (
            <div
              key={item.label}
              className="glass-fan-tile"
              style={{
                transform: `translate3d(${k * spread}px, ${y}px, 0) rotate(${rot}deg)`,
                transitionDelay: `${i * 28}ms`,
                background: item.pngSrc ? "transparent" : item.bg,
              }}
            >
              {item.pngSrc ? (
                <img src={item.pngSrc} alt="" draggable={false} />
              ) : ItemIcon ? (
                <ItemIcon size={22} strokeWidth={2.3} color="#ffffff" />
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Frosted glass front pocket (no bottom pill bar) */}
      <div
        ref={frontRef}
        className="glass-folder-front"
        style={{ clipPath: frontD ? `path('${frontD}')` : undefined }}
      >
        <svg className="glass-folder-stroke-svg" aria-hidden="true">
          <defs>
            <linearGradient id={`glass-edge-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="glass-edge-top" />
              <stop offset="0.4" className="glass-edge-mid" />
              <stop offset="1" className="glass-edge-bot" />
            </linearGradient>
          </defs>
          <path
            d={frontD}
            fill="none"
            stroke={`url(#glass-edge-${gid})`}
            strokeWidth="1.6"
          />
        </svg>

        <div className="glass-folder-copy">
          <strong>More Platforms</strong>
          <small>1000+ supported sites</small>
        </div>
      </div>
    </button>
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
  if (visualId === "more") {
    return <MorePlatformsGlassCard onClick={onClick} title={title} />;
  }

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

      <div className="platform-folder-pop-icon" aria-hidden="true">
        {iconPngSrc ? (
          <img src={iconPngSrc} alt="" className="platform-folder-png" />
        ) : FallbackIcon ? (
          <div className="platform-solid-tile">
            <FallbackIcon size={32} strokeWidth={2.2} />
          </div>
        ) : null}
      </div>

      <div className="platform-folder-copy">
        <strong>{name}</strong>
        <small>{subtitle}</small>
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
