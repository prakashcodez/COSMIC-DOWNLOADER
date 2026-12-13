interface PlatformCardsProps {
  onSelectPlatform: (hintUrl: string) => void;
}

interface PlatformDef {
  id: "youtube" | "instagram" | "x" | "pinterest" | "more";
  name: string;
  subtitle: string;
  hintUrl: string;
}

const PLATFORMS: PlatformDef[] = [
  {
    id: "youtube",
    name: "YouTube",
    subtitle: "Videos, channels & playlists",
    hintUrl: "https://www.youtube.com/watch?v=",
  },
  {
    id: "instagram",
    name: "Instagram",
    subtitle: "Reels, posts & stories",
    hintUrl: "https://www.instagram.com/",
  },
  {
    id: "x",
    name: "X (Twitter)",
    subtitle: "Videos & media posts",
    hintUrl: "https://x.com/",
  },
  {
    id: "pinterest",
    name: "Pinterest",
    subtitle: "Images, pins & boards",
    hintUrl: "https://www.pinterest.com/",
  },
  {
    id: "more",
    name: "More Platforms",
    subtitle: "1000+ supported sites",
    hintUrl: "",
  },
];

function FolderBackdropSvg({ id }: { id: PlatformDef["id"] }) {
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
      <defs>
        <clipPath id={`clip-${id}`}>
          <rect x="0" y="22" width="220" height="122" rx="16" />
        </clipPath>
      </defs>
    </svg>
  );
}

function PlatformBadgeGlyph({ id }: { id: PlatformDef["id"] }) {
  switch (id) {
    case "youtube":
      return (
        <svg viewBox="0 0 56 56" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="yt-face" x1="0.1" y1="0" x2="0.9" y2="1">
              <stop offset="0%" stopColor="#ff453a" />
              <stop offset="60%" stopColor="#ef1d24" />
              <stop offset="100%" stopColor="#b80d14" />
            </linearGradient>
            <linearGradient id="yt-edge" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff6b63" />
              <stop offset="100%" stopColor="#8e0910" />
            </linearGradient>
          </defs>
          {/* 3D Extruded Bottom Rim */}
          <rect x="5" y="13" width="46" height="34" rx="12" fill="url(#yt-edge)" />
          {/* Glossy Front Face */}
          <rect x="5" y="9" width="46" height="34" rx="12" fill="url(#yt-face)" />
          <rect
            x="6.2"
            y="10.2"
            width="43.6"
            height="31.6"
            rx="11"
            fill="none"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="1.2"
          />
          <path d="M23.5 19.8 L36 26 L23.5 32.2 Z" fill="#ffffff" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 56 56" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="ig-face" x1="0.15" y1="1" x2="0.85" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="48%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
            <linearGradient id="ig-edge" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#5b21b6" />
            </linearGradient>
          </defs>
          <rect x="8" y="11" width="40" height="40" rx="12" fill="url(#ig-edge)" />
          <rect x="8" y="7" width="40" height="40" rx="12" fill="url(#ig-face)" />
          <rect
            x="9.2"
            y="8.2"
            width="37.6"
            height="37.6"
            rx="11"
            fill="none"
            stroke="rgba(255,255,255,0.36)"
            strokeWidth="1.2"
          />
          <rect
            x="17"
            y="16"
            width="22"
            height="22"
            rx="6.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.6"
          />
          <circle
            cx="28"
            cy="27"
            r="5.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.6"
          />
          <circle cx="34.8" cy="20.2" r="1.6" fill="#ffffff" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 56 56" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="x-face" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#323743" />
              <stop offset="100%" stopColor="#101319" />
            </linearGradient>
          </defs>
          <rect x="8" y="11" width="40" height="40" rx="12" fill="#07080b" />
          <rect x="8" y="7" width="40" height="40" rx="12" fill="url(#x-face)" />
          <rect
            x="9.2"
            y="8.2"
            width="37.6"
            height="37.6"
            rx="11"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
          />
          <path
            d="M33.2 17h3.4l-7.4 8.5 8.7 12h-6.8l-5.4-7-6.1 7h-3.4l8-9.1-8.4-11.4h7l4.8 6.4 5.6-6.4zm-1.2 18.4h1.9L22.1 19h-2l11.9 16.4z"
            fill="#ffffff"
          />
        </svg>
      );
    case "pinterest":
      return (
        <svg viewBox="0 0 56 56" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="pin-face" x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#fb4964" />
              <stop offset="100%" stopColor="#b9102d" />
            </linearGradient>
          </defs>
          {/* 3D Rounded Square matching YouTube, Instagram, X & More Platforms */}
          <rect x="8" y="11" width="40" height="40" rx="12" fill="#880b21" />
          <rect x="8" y="7" width="40" height="40" rx="12" fill="url(#pin-face)" />
          <rect
            x="9.2"
            y="8.2"
            width="37.6"
            height="37.6"
            rx="11"
            fill="none"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="1.2"
          />
          <path
            fill="#ffffff"
            d="M28.4 15.5c-5.8 0-9.6 3.9-9.6 8.2 0 2 .9 4 2.5 4.8.3.1.5 0 .6-.4l.4-1.6c.1-.2 0-.4-.2-.6-.6-.7-.9-1.6-.9-2.6 0-3 2.3-5.2 5.9-5.2 3.2 0 5.3 2 5.3 4.9 0 3.3-1.7 5.7-3.9 5.7-1.3 0-2.2-1-1.9-2.3.3-1.4 1-2.9 1-4 0-.9-.5-1.7-1.6-1.7-1.2 0-2.3 1.3-2.3 3 0 1 .4 1.8.4 1.8l-1.5 6.3c-.3 1.4-.1 3.1 0 3.5 0 .2.2.2.4.1.2-.2 1.9-2.3 2.4-4.2l.8-2.9c.7 1.2 2.4 2.2 4.3 2.2 5.6 0 9.6-5.1 9.6-11.4 0-5.7-4.9-10.4-11.7-10.4Z"
          />
        </svg>
      );
    case "more":
      return (
        <svg viewBox="0 0 56 56" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="more-face" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <rect x="9" y="11" width="17" height="17" rx="5.5" fill="#3730a3" />
          <rect x="30" y="11" width="17" height="17" rx="5.5" fill="#3730a3" />
          <rect x="9" y="32" width="17" height="17" rx="5.5" fill="#3730a3" />
          <rect x="30" y="32" width="17" height="17" rx="5.5" fill="#3730a3" />

          <rect x="9" y="8" width="17" height="17" rx="5.5" fill="url(#more-face)" />
          <rect x="30" y="8" width="17" height="17" rx="5.5" fill="url(#more-face)" opacity="0.92" />
          <rect x="9" y="29" width="17" height="17" rx="5.5" fill="url(#more-face)" opacity="0.92" />
          <rect x="30" y="29" width="17" height="17" rx="5.5" fill="url(#more-face)" />
        </svg>
      );
  }
}

export function PlatformCards({ onSelectPlatform }: PlatformCardsProps) {
  return (
    <section className="platforms-section" aria-label="Explore Platforms">
      <div className="section-heading">
        <h2>Explore Platforms</h2>
      </div>

      <div className="platform-grid">
        {PLATFORMS.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`platform-folder-card platform-${p.id}`}
            onClick={() => onSelectPlatform(p.hintUrl)}
            title={`Paste a ${p.name} URL in the input above`}
          >
            <FolderBackdropSvg id={p.id} />

            <div className="platform-folder-content">
              <div className="platform-icon-3d">
                <PlatformBadgeGlyph id={p.id} />
              </div>

              <div className="platform-card-copy">
                <strong>{p.name}</strong>
                <small>{p.subtitle}</small>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
