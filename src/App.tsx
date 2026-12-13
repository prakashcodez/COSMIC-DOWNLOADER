import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Compass,
  DownloadSimple,
  Gear,
  House,
  Images,
} from "@phosphor-icons/react";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar, type AppRoute } from "./components/layout/TopBar";
import { PlaceholderPage } from "./components/PlaceholderPage";
import { DiagnosticsPage } from "./features/diagnostics/DiagnosticsPage";
import {
  applyThemeToDocument,
  loadThemePreference,
  saveThemePreference,
  type ThemePreference,
} from "./lib/theme";
import type { EngineDiscoveryReport } from "./types/mediaCore";

function getInitialRoute(): AppRoute {
  if (typeof window !== "undefined" && window.location.hash === "#diagnostics") {
    return "diagnostics";
  }
  return "home";
}

export default function App() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>(getInitialRoute);
  const [themePref, setThemePref] = useState<ThemePreference>(loadThemePreference);
  const [discovery, setDiscovery] = useState<EngineDiscoveryReport | null>(null);
  const [diagEnabled, setDiagEnabled] = useState<boolean>(
    import.meta.env.DEV || window.location.hash === "#diagnostics"
  );

  useEffect(() => {
    applyThemeToDocument(themePref);
    if (themePref !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyThemeToDocument("system");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [themePref]);

  useEffect(() => {
    invoke<EngineDiscoveryReport>("discover_engines")
      .then(setDiscovery)
      .catch(() => {
        // Leave null if running outside Tauri during browser-only preview
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === "D") {
        e.preventDefault();
        setDiagEnabled(true);
        setActiveRoute("diagnostics");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function handleChangeTheme(pref: ThemePreference) {
    setThemePref(pref);
    saveThemePreference(pref);
    applyThemeToDocument(pref);
  }

  function renderMainContent() {
    switch (activeRoute) {
      case "home":
        return (
          <PlaceholderPage
            eyebrow="Home"
            title="Start a Download"
            subtitle="Universal URL intake, automatic platform detection, and capability-driven quality controls."
            cardTitle="Homepage Workspace (Phase 2)"
            cardDescription="This screen is reserved for the Phase 2 homepage design and implementation. Navigation, theme switching, and live engine status checks are active in the application shell."
            plannedPhase="Phase 2"
            icon={<House size={20} weight="duotone" />}
          />
        );
      case "explore":
        return (
          <PlaceholderPage
            eyebrow="Explore"
            title="Explore Collections"
            subtitle="Browse public channels, playlists, and creator profiles before queueing downloads."
            cardTitle="Explore Workspace (Phase 4)"
            cardDescription="Channel, playlist, and collection browsing will be designed and implemented in Phase 4."
            plannedPhase="Phase 4"
            icon={<Compass size={20} weight="duotone" />}
          />
        );
      case "downloads":
        return (
          <PlaceholderPage
            eyebrow="Downloads"
            title="Download Manager"
            subtitle="Track active transfers, queued items, completed files, and recoverable errors."
            cardTitle="Downloads Workspace (Phase 3)"
            cardDescription="Download queue management, concurrency controls, and SQLite history persistence will be implemented in Phase 3."
            plannedPhase="Phase 3"
            icon={<DownloadSimple size={20} weight="duotone" />}
          />
        );
      case "gallery":
        return (
          <PlaceholderPage
            eyebrow="Gallery"
            title="Local Media Gallery"
            subtitle="Browse and organize downloaded videos, images, and audio stored on this device."
            cardTitle="Gallery Workspace (Phase 6)"
            cardDescription="Local media browsing, type filters, and file reveal actions will be implemented in Phase 6."
            plannedPhase="Phase 6"
            icon={<Images size={20} weight="duotone" />}
          />
        );
      case "settings":
        return (
          <PlaceholderPage
            eyebrow="Settings"
            title="Preferences, Engines & Storage"
            subtitle="Configure appearance, download location, managed engines, and cache limits."
            cardTitle="Settings Workspace (Phase 7)"
            cardDescription="Full preferences, Engine Manager, storage breakdown, and cache controls will be implemented in Phase 7."
            plannedPhase="Phase 7"
            icon={<Gear size={20} weight="duotone" />}
          />
        );
      case "diagnostics":
        return <DiagnosticsPage onDiscoveryChange={setDiscovery} />;
    }
  }

  return (
    <div className="app-shell">
      <TopBar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        themePref={themePref}
        onChangeTheme={handleChangeTheme}
        discovery={discovery}
        showDiagnosticsButton={diagEnabled}
      />
      <div className="app-body">
        <Sidebar activeRoute={activeRoute} onNavigate={setActiveRoute} />
        <main className="app-workspace" aria-label="Workspace">
          {renderMainContent()}
        </main>
      </div>
    </div>
  );
}
