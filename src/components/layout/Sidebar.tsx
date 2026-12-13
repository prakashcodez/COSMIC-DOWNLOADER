import {
  Compass,
  DownloadSimple,
  House,
  Images,
} from "@phosphor-icons/react";
import type { AppRoute } from "./TopBar";

interface SidebarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: Array<{
  id: Exclude<AppRoute, "settings" | "diagnostics">;
  label: string;
  Icon: typeof House;
}> = [
  { id: "home", label: "Home", Icon: House },
  { id: "explore", label: "Explore", Icon: Compass },
  { id: "downloads", label: "Downloads", Icon: DownloadSimple },
  { id: "gallery", label: "Gallery", Icon: Images },
];

export function Sidebar({ activeRoute, onNavigate }: SidebarProps) {
  return (
    <aside className="app-sidebar" aria-label="Primary Navigation">
      <div className="sidebar-section-label">Library</div>
      <nav className="sidebar-nav">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeRoute === id;
          return (
            <button
              key={id}
              type="button"
              className={`sidebar-nav-item ${isActive ? "is-active" : ""}`}
              onClick={() => onNavigate(id)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={18}
                weight={isActive ? "fill" : "duotone"}
                className="nav-icon"
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
