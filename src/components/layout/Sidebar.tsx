import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  DownloadsFolderIcon,
  ExploreTelescopeIcon,
  GalleryImageIcon,
  HouseIcon,
  SettingsGearIcon,
} from "../icons/AppIcons";
import type { AppRoute } from "./TopBar";

interface SidebarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({
  activeRoute,
  onNavigate,
  collapsed,
  onToggleCollapse,
}: SidebarProps) {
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
      renderIcon: () => <GalleryImageIcon size={18} className="nav-icon" />,
    },
  ];

  const isSettingsActive = activeRoute === "settings";

  if (collapsed) {
    return (
      <nav
        className="floating-glass-dock"
        aria-label="Floating Navigation Dock"
      >
        {navItems.map(({ id, label, renderIcon }) => {
          const isActive = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              className={`dock-icon-btn ${isActive ? "is-active" : ""}`}
              onClick={() => onNavigate(id)}
              aria-label={label}
              aria-current={isActive ? "page" : undefined}
              data-tooltip={label}
              title={label}
            >
              {renderIcon()}
            </button>
          );
        })}

        <span className="dock-divider" aria-hidden="true" />

        <button
          type="button"
          className={`dock-icon-btn ${isSettingsActive ? "is-active" : ""}`}
          onClick={() => onNavigate("settings")}
          aria-label="Settings"
          aria-current={isSettingsActive ? "page" : undefined}
          data-tooltip="Settings"
          title="Settings"
        >
          <SettingsGearIcon size={18} className="nav-icon" />
        </button>

        <button
          type="button"
          className="dock-icon-btn dock-expand-btn"
          onClick={onToggleCollapse}
          aria-label="Expand sidebar"
          data-tooltip="Expand Menu"
          title="Expand Sidebar"
        >
          <PanelLeftOpen size={18} strokeWidth={2} className="nav-icon" />
        </button>
      </nav>
    );
  }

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

        <button
          type="button"
          className="sidebar-nav-item sidebar-collapse-btn"
          onClick={onToggleCollapse}
          title="Minimize sidebar to floating dock"
        >
          <PanelLeftClose size={18} strokeWidth={2} className="nav-icon" />
          <span>Minimize</span>
        </button>
      </div>
    </aside>
  );
}
