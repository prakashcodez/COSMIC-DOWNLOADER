import {
  Desktop,
  Gear,
  Moon,
  Planet,
  Sun,
  Wrench,
} from "@phosphor-icons/react";
import type { EngineDiscoveryReport } from "../../types/mediaCore";
import type { ThemePreference } from "../../lib/theme";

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
  themePref: ThemePreference;
  onChangeTheme: (pref: ThemePreference) => void;
  discovery: EngineDiscoveryReport | null;
  showDiagnosticsButton: boolean;
}

export function TopBar({
  activeRoute,
  onNavigate,
  themePref,
  onChangeTheme,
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
          <span className="brand-edition">Preview</span>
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

        <div
          className="theme-segment"
          role="group"
          aria-label="Theme preference"
        >
          <button
            type="button"
            className={`theme-segment-btn ${
              themePref === "light" ? "is-active" : ""
            }`}
            onClick={() => onChangeTheme("light")}
            aria-pressed={themePref === "light"}
            aria-label="Light theme"
            title="Light theme"
          >
            <Sun size={14} weight={themePref === "light" ? "fill" : "regular"} />
            <span>Light</span>
          </button>
          <button
            type="button"
            className={`theme-segment-btn ${
              themePref === "dark" ? "is-active" : ""
            }`}
            onClick={() => onChangeTheme("dark")}
            aria-pressed={themePref === "dark"}
            aria-label="Dark theme"
            title="Dark theme"
          >
            <Moon size={14} weight={themePref === "dark" ? "fill" : "regular"} />
            <span>Dark</span>
          </button>
          <button
            type="button"
            className={`theme-segment-btn ${
              themePref === "system" ? "is-active" : ""
            }`}
            onClick={() => onChangeTheme("system")}
            aria-pressed={themePref === "system"}
            aria-label="Follow system theme"
            title="Follow Windows system theme"
          >
            <Desktop
              size={14}
              weight={themePref === "system" ? "fill" : "regular"}
            />
            <span>System</span>
          </button>
        </div>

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
