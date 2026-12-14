import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem("cosmic_sidebar_collapsed") === "true";
    } catch {
      return false;
    }
  });

  function handleToggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("cosmic_sidebar_collapsed", String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }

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

  function handleToggleTheme(event?: React.MouseEvent<HTMLButtonElement>) {
    const next: ResolvedTheme = theme === "dark" ? "light" : "dark";
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (!doc.startViewTransition || reducedMotion || !event) {
      saveThemePreference(next);
      applyThemeToDocument(next);
      setTheme(next);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        saveThemePreference(next);
        applyThemeToDocument(next);
        setTheme(next);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 520,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {});
  }

  function renderMainContent() {
    return (
      <>
        <div
          className="route-pane"
          style={{ display: activeRoute === "home" ? "block" : "none" }}
          aria-hidden={activeRoute !== "home"}
        >
          <HomePage
            resolvedTheme={theme}
            discovery={discovery}
            onRefreshDiscovery={refreshDiscovery}
            onNavigate={setActiveRoute}
          />
        </div>

        <div
          className="route-pane"
          style={{ display: activeRoute === "explore" ? "block" : "none" }}
          aria-hidden={activeRoute !== "explore"}
        >
          <ExplorePage onNavigate={setActiveRoute} />
        </div>

        <div
          className="route-pane"
          style={{ display: activeRoute === "downloads" ? "block" : "none" }}
          aria-hidden={activeRoute !== "downloads"}
        >
          <DownloadsPage onBackToExplore={() => setActiveRoute("explore")} />
        </div>

        {activeRoute === "gallery" && (
          <PlaceholderPage
            eyebrow="Gallery"
            title="Local Media Gallery"
            subtitle="Browse and organize downloaded videos, images, and audio stored on this device."
            cardTitle="Gallery Workspace (Phase 6)"
            cardDescription="Local media browsing, type filters, and file reveal actions will be implemented in Phase 6."
            plannedPhase="Phase 6"
            icon={<Images size={20} strokeWidth={2} aria-hidden="true" />}
          />
        )}

        {activeRoute === "settings" && (
          <PlaceholderPage
            eyebrow="Settings"
            title="Preferences, Engines & Storage"
            subtitle="Configure appearance, download location, managed engines, and cache limits."
            cardTitle="Settings Workspace (Phase 7)"
            cardDescription="Full preferences, Engine Manager, storage breakdown, and cache controls will be implemented in Phase 7."
            plannedPhase="Phase 7"
            icon={<Settings size={20} strokeWidth={2} aria-hidden="true" />}
          />
        )}

        {activeRoute === "diagnostics" && (
          <DiagnosticsPage onDiscoveryChange={setDiscovery} />
        )}
      </>
    );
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
      <div className={`app-body ${sidebarCollapsed ? "is-sidebar-collapsed" : ""}`}>
        <Sidebar
          activeRoute={activeRoute}
          onNavigate={setActiveRoute}
          collapsed={sidebarCollapsed}
          onToggleCollapse={handleToggleSidebar}
        />
        <main className="app-workspace" aria-label="Workspace">
          {renderMainContent()}
        </main>
      </div>
    </div>
  );
}
