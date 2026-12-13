import { Images } from "@phosphor-icons/react";
import {
  DownloadsFolderIcon,
  ExploreTelescopeIcon,
  HouseIcon,
  SettingsGearIcon,
} from "../icons/AppIcons";
import type { AppRoute } from "./TopBar";

interface SidebarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function Sidebar({ activeRoute, onNavigate }: SidebarProps) {
  const navItems: Array<{
    id: Exclude<AppRoute, "settings" | "diagnostics">;
    label: string;
    renderIcon: () => React.ReactNode;
  }> = [
    {
      id: "home",
      label: "Home",
      renderIcon: () => <HouseIcon size={18} className="nav-icon" />,
    },
    {
      id: "explore",
      label: "Explore",
      renderIcon: () => <ExploreTelescopeIcon size={18} className="nav-icon" />,
    },
    {
      id: "downloads",
      label: "Downloads",
      renderIcon: () => <DownloadsFolderIcon size={18} className="nav-icon" />,
    },
    {
      id: "gallery",
      label: "Gallery",
      renderIcon: () => (
        <Images
          size={18}
          weight={activeRoute === "gallery" ? "fill" : "regular"}
          className="nav-icon"
        />
      ),
    },
  ];

  const isSettingsActive = activeRoute === "settings";

  return (
    <aside className="app-sidebar" aria-label="Primary Navigation">
      <nav className="sidebar-nav">
        {navItems.map(({ id, label, renderIcon }) => {
          const isActive = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              className={`sidebar-nav-item ${isActive ? "is-active" : ""}`}
              onClick={() => onNavigate(id)}
              aria-current={isActive ? "page" : undefined}
            >
              {renderIcon()}
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className={`sidebar-nav-item ${isSettingsActive ? "is-active" : ""}`}
          onClick={() => onNavigate("settings")}
          aria-current={isSettingsActive ? "page" : undefined}
        >
          <SettingsGearIcon size={18} className="nav-icon" />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
