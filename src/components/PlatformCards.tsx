import { useEffect, useId, useRef, useState } from "react";
import { LayoutGrid, type LucideIcon } from "lucide-react";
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
    subtitle: "Browse supported sources",
  },
];

/* Folder outlines: front pocket has its tab on the left, back plate on the right */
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
  name,
  subtitle,
  iconPngSrc,
  fallbackIcon: FallbackIcon,
  selected = false,
  onClick,
  title,
}: FolderPlatformCardProps) {
  const gid = useId().replace(/:/g, "");
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);

  const frontD = useGlassFolderShape(frontRef, (w, h) =>
    glassPathL(w, h, 18, 16, Math.round(w * 0.42), 28)
  );
  const backD = useGlassFolderShape(backRef, (w, h) =>
    glassPathR(w, h, 18, 16, Math.round(w * 0.4), 28)
  );

  const EffectiveIcon = FallbackIcon ?? (visualId === "more" ? LayoutGrid : undefined);

  return (
    <button
      type="button"
      className={`glass-folder-card platform-${visualId} ${hover ? "is-open" : ""} ${
        selected ? "is-selected" : ""
      }`}
      onClick={onClick}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
      title={title}
    >
      {/* Soft ambient platform glow behind frosted folder */}
      <div className="glass-folder-glow" aria-hidden="true" />

      {/* Translucent back plate with right-aligned folder tab */}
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

      {/* Top-right popping 3D platform logo (or clean placeholder tile for More Platforms) */}
      {(iconPngSrc || EffectiveIcon) && (
        <div className="platform-folder-pop-icon" aria-hidden="true">
          {iconPngSrc ? (
            <img src={iconPngSrc} alt="" className="platform-folder-png" draggable={false} />
          ) : EffectiveIcon ? (
            <div className="platform-solid-tile">
              <EffectiveIcon size={30} strokeWidth={2.2} />
            </div>
          ) : null}
        </div>
      )}

      {/* Frosted glass front pocket with subtle specular rim (minimal border) */}
      <div
        ref={frontRef}
        className="glass-folder-front"
        style={{ clipPath: frontD ? `path('${frontD}')` : undefined }}
      >
        <div className="glass-folder-frost-sheen" aria-hidden="true" />
        <svg className="glass-folder-stroke-svg" aria-hidden="true">
          <defs>
            <linearGradient id={`glass-edge-${gid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" className="glass-edge-top" />
              <stop offset="0.38" className="glass-edge-mid" />
              <stop offset="1" className="glass-edge-bot" />
            </linearGradient>
          </defs>
          <path
            d={frontD}
            fill="none"
            stroke={`url(#glass-edge-${gid})`}
            strokeWidth="1"
          />
        </svg>

        <div className="glass-folder-copy">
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
