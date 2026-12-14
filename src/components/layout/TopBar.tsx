import { Moon, Sun, Wrench } from "lucide-react";
import { CosmicCometLogo } from "../icons/AppIcons";
import type { ResolvedTheme } from "../../lib/theme";

export type AppRoute =
  | "home"
  | "explore"
  | "downloads"
  | "gallery"
  | "settings"
  | "diagnostics";

interface TopBarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  theme: ResolvedTheme;
  onToggleTheme: (event: React.MouseEvent<HTMLButtonElement>) => void;
  showDiagnosticsButton: boolean;
}

export function TopBar({
  activeRoute,
  onNavigate,
  theme,
  onToggleTheme,
  showDiagnosticsButton,
}: TopBarProps) {
  return (
    <header className="app-topbar" aria-label="Application Bar">
      <div className="topbar-brand">
        <div className="brand-mark" aria-hidden="true">
          <CosmicCometLogo size={54} />
        </div>
        <div className="brand-text">
          <span className="brand-name">Cosmic Downloader</span>
        </div>
      </div>

      <div className="topbar-actions">
        {showDiagnosticsButton && (
          <button
            type="button"
            className={`topbar-icon-btn ${
              activeRoute === "diagnostics" ? "is-active" : ""
            }`}
            onClick={() => onNavigate("diagnostics")}
            title="Phase 1A Technical Diagnostics (Ctrl+Shift+D)"
            aria-label="Open Technical Diagnostics"
            aria-current={activeRoute === "diagnostics" ? "page" : undefined}
          >
            <Wrench size={15} strokeWidth={2} />
            <span>Diagnostics</span>
          </button>
        )}

        {/* Smooth animated Light / Dark Toggle Switch */}
        <button
          type="button"
          role="switch"
          aria-checked={theme === "dark"}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          className={`theme-toggle-pill ${
            theme === "dark" ? "is-dark" : "is-light"
          }`}
          onClick={(e) => onToggleTheme(e)}
        >
          <span className="theme-toggle-thumb" aria-hidden="true" />
          <span className="theme-toggle-slot slot-sun" aria-hidden="true">
            <Sun size={15} strokeWidth={theme === "light" ? 2.4 : 1.9} />
          </span>
          <span className="theme-toggle-slot slot-moon" aria-hidden="true">
            <Moon size={15} strokeWidth={theme === "dark" ? 2.4 : 1.9} />
          </span>
        </button>
      </div>
    </header>
  );
}
