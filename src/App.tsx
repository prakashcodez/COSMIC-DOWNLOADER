import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Images, Settings } from "lucide-react";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar, type AppRoute } from "./components/layout/TopBar";
import { PlaceholderPage } from "./components/PlaceholderPage";
import { DiagnosticsPage } from "./features/diagnostics/DiagnosticsPage";
import { DownloadsPage } from "./features/downloads/DownloadsPage";
import { ExplorePage } from "./features/explore/ExplorePage";
import { HomePage } from "./features/home/HomePage";
import {
  applyThemeToDocument,
  loadThemePreference,
  saveThemePreference,
  type ResolvedTheme,
} from "./lib/theme";
import { useDownloadQueue } from "./state/downloadQueue";
import type { EngineDiscoveryReport } from "./types/mediaCore";

function getInitialRoute(): AppRoute {
  if (typeof window !== "undefined" && window.location.hash === "#diagnostics") {
    return "diagnostics";
  }
  return "home";
}

export default function App() {
  const { setEngineDiscovery } = useDownloadQueue();
  const [activeRoute, setActiveRoute] = useState<AppRoute>(getInitialRoute);
  const [theme, setTheme] = useState<ResolvedTheme>(() =>
    applyThemeToDocument(loadThemePreference())
  );
  const [discovery, setDiscovery] = useState<EngineDiscoveryReport | null>(null);
  const [diagEnabled, setDiagEnabled] = useState<boolean>(
    import.meta.env.DEV || window.location.hash === "#diagnostics"
  );

  const refreshDiscovery = useCallback(() => {
    invoke<EngineDiscoveryReport>("discover_engines")
      .then(setDiscovery)
      .catch(() => {
        // Running in browser-only preview without Tauri backend
      });
  }, []);

  useEffect(() => {
    setEngineDiscovery(discovery);
  }, [discovery, setEngineDiscovery]);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    refreshDiscovery();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toUpperCase() === "D") {
        e.preventDefault();
        setDiagEnabled(true);
        setActiveRoute("diagnostics");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [refreshDiscovery]);

  function handleToggleTheme() {
    setTheme((prev) => {
      const next: ResolvedTheme = prev === "dark" ? "light" : "dark";
      saveThemePreference(next);
      applyThemeToDocument(next);
      return next;
    });
  }

  function renderMainContent() {
    switch (activeRoute) {
      case "home":
        return (
          <HomePage
            resolvedTheme={theme}
            discovery={discovery}
            onRefreshDiscovery={refreshDiscovery}
            onNavigate={setActiveRoute}
          />
        );
      case "explore":
        return <ExplorePage onNavigate={setActiveRoute} />;
      case "downloads":
        return <DownloadsPage />;
      case "gallery":
        return (
          <PlaceholderPage
            eyebrow="Gallery"
            title="Local Media Gallery"
            subtitle="Browse and organize downloaded videos, images, and audio stored on this device."
            cardTitle="Gallery Workspace (Phase 6)"
            cardDescription="Local media browsing, type filters, and file reveal actions will be implemented in Phase 6."
            plannedPhase="Phase 6"
            icon={<Images size={20} strokeWidth={2} aria-hidden="true" />}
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
            icon={<Settings size={20} strokeWidth={2} aria-hidden="true" />}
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
        theme={theme}
        onToggleTheme={handleToggleTheme}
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
