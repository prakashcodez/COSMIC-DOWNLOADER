# Cosmic Downloader — Design System (`DESIGN_SYSTEM.md`)

> **Phase 1B Status:** Implemented in `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/shell.css`, `src/lib/theme.ts`, `src/components/layout/TopBar.tsx`, and `src/components/layout/Sidebar.tsx`. Grounded in the 9 reference boards in `design-references/`, Cosmic Cutz's structural rhythm, and Windows desktop HIG.

---

## 1. Visual Language & Ecosystem Identity

- **Sister Product to Cosmic Cutz:** Shares Cosmic Cutz's clean dark/light surface hierarchy, 52px top bar + left navigation sidebar geometry, Phosphor duotone/fill iconography, and "truth over decoration" status reporting.
- **Cosmic Blue Primary Accent:** Uses `#2563eb` (`--accent-primary`) to distinguish Cosmic Downloader from Cosmic Cutz's red accent (`#ef4444`).
- **Restraint:** Neutral charcoal (`#0f1115`) in dark mode and neutral off-white/gray (`#f5f6f8`) in light mode. No decorative glows, glassmorphism, oversized banners, or sidebar promo cards.

---

## 2. Color Tokens (`src/styles/tokens.css`)

Theme state is managed via `data-theme-pref` (`"light" | "dark" | "system"`) and `data-resolved-theme` (`"light" | "dark"`) on `<html>`, persisted in `localStorage` (`cosmic_downloader_theme`) and applied before first paint in `index.html`.

### Light Theme (`data-resolved-theme="light"`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--app-bg` | `#f5f6f8` | Window / workspace canvas |
| `--app-sidebar-bg` / `--app-topbar-bg` | `#ffffff` | Navigation & top bar |
| `--app-surface` | `#ffffff` | Primary cards & panels |
| `--app-surface-raised` | `#f8fafc` | Secondary surfaces, segments, pills |
| `--app-surface-hover` / `--app-surface-active` | `#eef2f6` / `#e2e8f0` | Hover & pressed states |
| `--app-border` / `--app-border-subtle` | `#dce1e8` / `#eaeef3` | `1px` borders & dividers |
| `--app-text` | `#0f172a` | Primary text (~17.7:1 on white) |
| `--app-text-secondary` | `#475569` | Secondary text (~7.5:1 on white) |
| `--app-text-muted` | `#64748b` | Eyebrows & muted labels (~4.76:1 on white) |
| `--accent-primary` / `-hover` / `-active` | `#2563eb` / `#1d4ed8` / `#1e40af` | Primary actions & active nav (`5.17:1`+ with white text) |
| `--focus-ring` | `#2563eb` | `2px` `:focus-visible` outline |

### Dark Theme (`data-resolved-theme="dark"`)
| Token | Value | Usage |
| :--- | :--- | :--- |
| `--app-bg` | `#0f1115` | Window / workspace canvas |
| `--app-sidebar-bg` / `--app-topbar-bg` | `#12151b` | Navigation & top bar |
| `--app-surface` | `#15181e` | Primary cards & panels |
| `--app-surface-raised` | `#1c2028` | Secondary surfaces, segments, pills |
| `--app-surface-hover` / `--app-surface-active` | `#232833` / `#2a303d` | Hover & pressed states |
| `--app-border` / `--app-border-subtle` | `#262b36` / `#1d212a` | `1px` borders & dividers |
| `--app-text` | `#f1f5f9` | Primary text (~16.2:1 on `#15181e`) |
| `--app-text-secondary` | `#94a3b8` | Secondary text (~6.3:1 on `#15181e`) |
| `--app-text-muted` | `#7c8594` | Eyebrows & muted labels (~4.6:1 on `#15181e`) |
| `--accent-primary` / `-hover` / `-active` | `#2563eb` / `#3b82f6` / `#1d4ed8` | Primary actions & active nav |
| `--focus-ring` | `#60a5fa` | `2px` `:focus-visible` outline |

### Semantic Status Tokens
- **Ready / OK (`--status-ok*`):** Emerald (`#059669` light / `#10b981` dark)
- **Warning (`--status-warn*`):** Amber (`#d97706` light / `#f59e0b` dark)
- **Error (`--status-err*`):** Red (`#dc2626` light / `#ef4444` dark)

---

## 3. Typography & Spacing

- **UI Font Stack:** `"Segoe UI Variable", "Segoe UI", system-ui, -apple-system, sans-serif` (zero bundled font bloat)
- **Monospace Stack:** `"Cascadia Mono", Consolas, ui-monospace, monospace`
- **Type Scale:** `11px` (`--text-xs`), `12px` (`--text-sm`), `13px` (`--text-base`), `14px` (`--text-md`), `18px` (`--text-lg`), `22px` (`--text-xl`)
- **Spacing Scale:** `4px` base (`4, 8, 12, 16, 20, 24, 32px`)
- **Radii:** `6px` (`--radius-sm`), `8px` (`--radius-md`), `12px` (`--radius-lg`), `999px` (`--radius-pill`)
- **Motion:** `120ms` fast / `180ms` normal (`cubic-bezier(0.2, 0, 0, 1)`), collapsed to `0ms` under `prefers-reduced-motion: reduce`.

---

## 4. Application Shell Geometry & Responsive Rules

- **Native Window Frame:** Native Windows decorations (`decorations: true` in `tauri.conf.json`) provide native Windows minimize, maximize, close, and Snap Layouts; minimum window size `920 × 620`.
- **TopBar (`52px`):** Brand mark + `Cosmic Downloader` (`PREVIEW` tag), live `Engines Ready` pill (from `discover_engines`), 3-way `Light / Dark / System` switch, dev-only `Diagnostics` trigger (`import.meta.env.DEV`, `#diagnostics`, or `Ctrl+Shift+D`), and top-right **Settings** gear button.
- **Sidebar (`216px` desktop, `176px` at `<= 860px`):** Four primary destinations (`Home`, `Explore`, `Downloads`, `Gallery`).
- **Narrow Viewport Behavior (`<= 860px`, including `920px` physical at 125% Windows scaling):** Edition badge and theme segment text labels collapse to clean icon-only controls (`aria-label` preserved) so no horizontal clipping occurs.
