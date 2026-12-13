# Cosmic Downloader — Design System (`DESIGN_SYSTEM.md`)

> **Source Basis:** Derived from read-only inspection of the existing Cosmic Cutz codebase (`COSMIC CUTZ/src/themes/theme.css`, `COSMIC CUTZ/src/styles.css`, `COSMIC CUTZ/src/components/layout/Sidebar.jsx`, `COSMIC CUTZ/src/components/layout/TitleBar.jsx`), `cosmic-cutz-design-product-guide.md`, and the hero assets (`hero-astronaut-dark.png`, `hero-astronaut-light.png`) in this workspace. *(Note: No separate UI screenshots were attached in the Phase 0 prompt; the visual tokens below are verified directly from Cosmic Cutz's live CSS and components.)*

---

## 1. Visual Language & Ecosystem Identity

Cosmic Downloader must feel like a sibling desktop application to **Cosmic Cutz 2.0**:
- **Dark-first, dual-theme** Windows desktop shell with a restrained **Cosmic Red** accent (`#ef4444`) and subtle radial atmospheric glow at the top of the workspace.
- **Content-first hierarchy:** Media thumbnails, format options, and real-time download progress take visual priority over decorative chrome.
- **Truth over decoration:** Never invent fake progress, fake speeds, or hardcoded resolutions. Display real engine states (`online`, `warning`, `offline`) and real capability-driven controls.

---

## 2. Color Tokens

### Dark Theme (`:root`, default)
| Semantic Token | Value | Usage |
| :--- | :--- | :--- |
| `--app-bg` | `#0b0b0c` | Primary window background |
| `--app-bg-secondary` | `#101013` | Secondary background / sidebar base |
| `--app-titlebar-bg` | `rgba(12, 12, 14, 0.96)` | Translucent top bar (`backdrop-filter: blur(12px)`) |
| `--app-surface` | `#141416` | Main surface panels |
| `--app-surface-raised` | `#1b1b20` | Elevated controls, inputs, dropdowns |
| `--app-surface-hover` | `#222229` | Hover state for interactive surfaces |
| `--app-card` | `#161619` | Card containers |
| `--app-border` | `#26262b` | Primary 1px borders (`--app-card-border`) |
| `--app-border-subtle` | `#1e1e23` | Subtle dividers |
| `--app-text` | `#e5e7eb` | Primary text |
| `--app-text-secondary` | `#a1a1aa` | Secondary / supporting text |
| `--app-text-muted` | `#71717a` | Muted labels, eyebrows, metadata |
| `--brand-red` | `#ef4444` | Primary brand accent |
| `--brand-red-bright` | `#ff4747` | Focus rings, highlights, active accents |
| `--brand-red-glow` | `rgba(239, 68, 68, 0.35)` | Active glow shadows |
| `--red-deep` | `#b91c1c` | Gradient end-stop for primary CTAs |
| `--status-online` / `--accent-green` | `#10b981` | Engine online / completed |
| `--status-warning` / `--accent-amber` | `#f59e0b` | Missing optional dependency / warning |
| `--accent-blue` | `#0284c7` | Informational accent |
| `--accent-purple` | `#8b5cf6` | Auxiliary accent |
| `--status-offline` | `#6b7280` | Engine offline / disconnected |

### Light Theme (`:root[data-theme="light"]`)
| Semantic Token | Value | Usage |
| :--- | :--- | :--- |
| `--app-bg` | `#f4f5f8` | Primary window background |
| `--app-bg-secondary` | `#ffffff` | Secondary background |
| `--app-titlebar-bg` | `#ffffff` | Top bar background |
| `--app-surface` | `#ffffff` | Main surface panels |
| `--app-surface-raised` | `#f8f9fc` | Elevated controls |
| `--app-surface-hover` | `#f1f4f9` | Hover state |
| `--app-card` | `#ffffff` | Card containers |
| `--app-border` | `#e2e8f0` | Primary 1px borders |
| `--app-border-subtle` | `#edf2f7` | Subtle dividers |
| `--app-text` | `#0f172a` | Primary text |
| `--app-text-secondary` | `#334155` | Secondary text |
| `--app-text-muted` | `#64748b` | Muted labels |
| `--brand-red-bright` | `#dc2626` | Accessible darker red for light surfaces |
| `--status-warning` / `--accent-amber` | `#d97706` | Accessible amber on light surfaces |

> **Contrast Rule:** Target **WCAG 2.2 AA** (`>= 4.5:1` normal text, `>= 3:1` large text & UI boundaries) in both dark and light themes.

---

## 3. Typography

Bundled locally via `@fontsource/inter` and `@fontsource/sora` (SIL OFL 1.1):
- **Interface / Body Font:** `"Inter", sans-serif` (weights `400`, `500`, `600`, `700`)
- **Heading / Display Font:** `"Sora", "Inter", sans-serif` (weights `500`, `600`, `700`), `letter-spacing: -0.04em` to `-0.075em` on large headings.
- **Monospace (logs, URLs, error details):** `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
- **Eyebrows / Kickers:** `9px`, `font-weight: 700`, `letter-spacing: 0.14em`, uppercase, `--app-text-muted`.

---

## 4. Layout, Spacing & Window Geometry

- **Minimum Window Size:** `920px × 620px` (`overflow: hidden` on `body`, scrollable `.page` inside `.workspace-scroll`).
- **Frame Structure:**
  1. **Top TitleBar (`.window-bar` / `.topbar`):** `58px` fixed height, `1px solid var(--app-border)` bottom border, edition tag (`DOWNLOADER`), `Cosmic Downloader`, engine status pill (`Local Engine (Online/Offline)`), Apple-style theme toggle switch (`role="switch"`), notifications button, and Settings gear button.
  2. **Left Sidebar (`.app-sidebar`):** Brand header (mascot logo + `Cosmic Downloader` title + subtitle) + vertical navigation list (`.sidebar-nav-item`). Active item uses red gradient glow (`0 4px 18px rgba(239, 68, 68, 0.38)`), subtle inner top highlight, and a `3px` vertical left indicator pill.
  3. **Main Workspace (`.workspace`):** Centered `.page` container (`max-width: 1480px`, `padding: 32px clamp(24px, 3.2vw, 48px) 38px`).

---

## 5. Icons, Buttons, Inputs & Borders

- **Iconography:** `@phosphor-icons/react` (`size={18}`, `weight="duotone"` in sidebar nav; `regular`/`fill`/`bold` in titlebar and actions).
- **Buttons (`.button`):** `min-height: 35px` (`.button-large`: `42px`), `border-radius: 8px`, `1px solid` border, `gap: 8px`, subtle `translateY(1px)` active press.
  - `.button-primary`: `linear-gradient(135deg, #ef4444, #bd2021)`, border `#f15b51`, white text.
  - `.button-secondary`: dark gradient `#252529 -> #1b1b1f` (light: `#ffffff`, border `#d1d5db`).
  - `.button-quiet`: `#1d1d20`, border `#35353a` (light: `#f8fafc`, border `#e5e7eb`).
  - `.button-danger-outline`: `rgba(91, 19, 19, 0.12)`, border `rgba(239, 68, 68, 0.43)`.
- **Inputs & Selects:** `height: 35px`, `border-radius: 8px`, `1px solid #3a3a40` (light: `#cbd5e1`).
- **Cards / Panels (`.panel`):** `border-radius: 14px`, `1px solid var(--app-card-border)`.
- **Tags / Badges (`.tag`):** `border-radius: 100px`, `padding: 4px 7px`, `8px` bold uppercase (`tag-red`, `tag-amber`, `tag-green`).
- **Focus & Accessibility:** `outline: 2px solid var(--red-bright); outline-offset: 2px;` on `:focus-visible`. Respect `prefers-reduced-motion`.
