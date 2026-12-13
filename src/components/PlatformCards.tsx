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

function PlatformBadgeGlyph({ id }: { id: PlatformDef["id"] }) {
  switch (id) {
    case "youtube":
      return (
        <svg viewBox="0 0 48 48" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="yt-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ff3b30" />
              <stop offset="100%" stopColor="#c8102e" />
            </linearGradient>
          </defs>
          <rect
            x="4"
            y="8"
            width="40"
            height="32"
            rx="11"
            fill="url(#yt-grad)"
          />
          <rect
            x="5"
            y="9"
            width="38"
            height="30"
            rx="10"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.2"
          />
          <path d="M20 18.5 L31.5 24 L20 29.5 Z" fill="#ffffff" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 48 48" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="ig-grad" x1="0.1" y1="1" x2="0.9" y2="0">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="45%" stopColor="#ec4899" />
              <stop offset="100%" stopColor="#7c3aed" />
            </linearGradient>
          </defs>
          <rect
            x="6"
            y="6"
            width="36"
            height="36"
            rx="11"
            fill="url(#ig-grad)"
          />
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="10"
            fill="none"
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1.2"
          />
          <rect
            x="14.5"
            y="14.5"
            width="19"
            height="19"
            rx="6"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
          />
          <circle
            cx="24"
            cy="24"
            r="4.5"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
          />
          <circle cx="30" cy="18" r="1.4" fill="#ffffff" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 48 48" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="x-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2c313c" />
              <stop offset="100%" stopColor="#0f1115" />
            </linearGradient>
          </defs>
          <rect
            x="6"
            y="6"
            width="36"
            height="36"
            rx="11"
            fill="url(#x-grad)"
          />
          <rect
            x="7"
            y="7"
            width="34"
            height="34"
            rx="10"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.2"
          />
          <path
            d="M28.6 14.5h3.1l-6.8 7.8 8 11.2h-6.3l-4.9-6.5-5.6 6.5H13l7.3-8.4-7.7-10.6h6.4l4.4 5.9 5.2-5.9zm-1.1 17.1h1.7L18.4 16.3h-1.8l10.9 15.3z"
            fill="#ffffff"
          />
        </svg>
      );
    case "pinterest":
      return (
        <svg viewBox="0 0 48 48" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="pin-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
          </defs>
          <circle cx="24" cy="24" r="18" fill="url(#pin-grad)" />
          <circle
            cx="24"
            cy="24"
            r="17"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.2"
          />
          <path
            d="M24.4 13.5c-5.7 0-8.9 3.8-8.9 7.6 0 1.9 1 4.1 2.7 4.8.3.1.4 0 .5-.3l.4-1.5c0-.2 0-.4-.2-.6-.6-.7-.9-1.7-.9-2.8 0-2.9 2.2-5.6 6-5.6 3.3 0 5.4 2.1 5.4 5.1 0 3.5-1.8 6-4.1 6-1.3 0-2.2-1.1-1.9-2.4.4-1.5 1.1-3.1 1.1-4.2 0-1-.5-1.8-1.6-1.8-1.3 0-2.3 1.3-2.3 3.1 0 1.1.4 1.9.4 1.9l-1.5 6.4c-.3 1.4-.1 3.3 0 3.7 0 .2.2.2.3.1.2-.2 1.9-2.4 2.5-4.4l.8-2.9c.7 1.3 2.5 2.4 4.4 2.4 5.8 0 9.8-5.3 9.8-12 0-6-5.1-10.6-11.9-10.6z"
            fill="#ffffff"
          />
        </svg>
      );
    case "more":
      return (
        <svg viewBox="0 0 48 48" className="platform-3d-svg" aria-hidden="true">
          <defs>
            <linearGradient id="more-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#4f46e5" />
            </linearGradient>
          </defs>
          <rect x="8" y="8" width="14" height="14" rx="4.5" fill="url(#more-grad)" />
          <rect x="26" y="8" width="14" height="14" rx="4.5" fill="url(#more-grad)" opacity="0.88" />
          <rect x="8" y="26" width="14" height="14" rx="4.5" fill="url(#more-grad)" opacity="0.88" />
          <rect x="26" y="26" width="14" height="14" rx="4.5" fill="url(#more-grad)" />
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
            <span className="platform-folder-tab" aria-hidden="true" />
            <span className="platform-watermark" aria-hidden="true">
              <PlatformBadgeGlyph id={p.id} />
            </span>

            <div className="platform-icon-3d">
              <PlatformBadgeGlyph id={p.id} />
            </div>

            <div className="platform-card-copy">
              <strong>{p.name}</strong>
              <small>{p.subtitle}</small>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
