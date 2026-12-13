import {
  Gear,
  Moon,
  Planet,
  Sun,
  Wrench,
} from "@phosphor-icons/react";
import type { EngineDiscoveryReport } from "../../types/mediaCore";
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
  onToggleTheme: () => void;
  discovery: EngineDiscoveryReport | null;
  showDiagnosticsButton: boolean;
}

export function TopBar({
  activeRoute,
  onNavigate,
  theme,
  onToggleTheme,
  discovery,
  showDiagnosticsButton,
}: TopBarProps) {
  const inTauri =
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>);

  const readyCount = discovery
    ? discovery.engines.filter((e) => e.ready).length
    : 0;
  const totalCount = discovery ? discovery.engines.length : 0;
  const primaryReady = discovery
    ? discovery.engines.some((e) => e.engineId === "yt-dlp" && e.ready)
    : false;

  const statusLabel = !inTauri
    ? "Browser Preview (UI Only)"
    : !discovery
    ? "Checking Engines..."
    : primaryReady
    ? `Engines Ready (${readyCount}/${totalCount})`
    : "Engine Attention Needed";

  const statusClass = !inTauri
    ? "is-warn"
    : !discovery
    ? ""
    : primaryReady
    ? "is-ready"
    : "is-warn";

  return (
    <header className="app-topbar" aria-label="Application Bar">
      <div className="topbar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Planet size={18} weight="duotone" />
        </div>
        <div className="brand-text">
          <span className="brand-name">Cosmic Downloader</span>
        </div>
      </div>

      <div className="topbar-actions">
        <div
          className={`engine-status-pill ${statusClass}`}
          title="Live local engine readiness detected by Cosmic Media Core"
        >
          <span className="engine-status-dot" aria-hidden="true" />
          <span>{statusLabel}</span>
        </div>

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
          onClick={onToggleTheme}
        >
          <span className="theme-toggle-thumb" aria-hidden="true" />
          <span className="theme-toggle-slot slot-sun" aria-hidden="true">
            <Sun size={15} weight={theme === "light" ? "fill" : "regular"} />
          </span>
          <span className="theme-toggle-slot slot-moon" aria-hidden="true">
            <Moon size={15} weight={theme === "dark" ? "fill" : "regular"} />
          </span>
        </button>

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
            <Wrench size={16} />
            <span>Diagnostics</span>
          </button>
        )}

        <button
          type="button"
          className={`topbar-icon-btn ${
            activeRoute === "settings" ? "is-active" : ""
          }`}
          onClick={() => onNavigate("settings")}
          title="Settings"
          aria-label="Settings"
          aria-current={activeRoute === "settings" ? "page" : undefined}
        >
          <Gear
            size={18}
            weight={activeRoute === "settings" ? "fill" : "regular"}
          />
        </button>
      </div>
    </header>
  );
}
