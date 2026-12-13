import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import "../../styles/controls.css";

export interface ThemedSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  disabled?: boolean;
}

export interface ThemedSelectProps {
  value: string;
  options: ThemedSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
  id?: string;
  minMenuWidth?: number;
}

interface MenuCoords {
  left: number;
  top: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
  flippedUp: boolean;
}

const VIEWPORT_PADDING = 8;
const MENU_GAP = 4;
const MAX_MENU_HEIGHT = 280;

export function ThemedSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "Select...",
  disabled = false,
  size = "md",
  className = "",
  id,
  minMenuWidth,
}: ThemedSelectProps) {
  const reactId = useId();
  const listboxId = id ? `${id}-listbox` : `themed-select-listbox-${reactId}`;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );

  const selectedOption =
    selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const findFirstEnabledIndex = useCallback(
    (startFrom = 0): number => {
      for (let i = startFrom; i < options.length; i++) {
        if (!options[i].disabled) return i;
      }
      return -1;
    },
    [options]
  );

  const findLastEnabledIndex = useCallback((): number => {
    for (let i = options.length - 1; i >= 0; i--) {
      if (!options[i].disabled) return i;
    }
    return -1;
  }, [options]);

  const findNextEnabledIndex = useCallback(
    (from: number, delta: 1 | -1): number => {
      if (options.length === 0) return -1;
      let idx = from;
      for (let step = 0; step < options.length; step++) {
        idx = (idx + delta + options.length) % options.length;
        if (!options[idx].disabled) return idx;
      }
      return -1;
    },
    [options]
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const desiredMinWidth = Math.max(rect.width, minMenuWidth ?? 180);
    const maxAllowedWidth = Math.max(160, vw - VIEWPORT_PADDING * 2);
    const clampedMinWidth = Math.min(desiredMinWidth, maxAllowedWidth);

    const spaceBelow = Math.max(0, vh - rect.bottom - VIEWPORT_PADDING - MENU_GAP);
    const spaceAbove = Math.max(0, rect.top - VIEWPORT_PADDING - MENU_GAP);

    const estimatedContentHeight = Math.min(
      MAX_MENU_HEIGHT,
      Math.max(44, options.length * 42 + 12)
    );

    const flippedUp = spaceBelow < Math.min(estimatedContentHeight, 170) && spaceAbove > spaceBelow;
    const availableVertical = flippedUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(96, Math.min(MAX_MENU_HEIGHT, availableVertical));

    const actualMenuWidth = menuRef.current
      ? Math.min(maxAllowedWidth, Math.max(clampedMinWidth, menuRef.current.offsetWidth))
      : clampedMinWidth;

    let left = rect.left;
    if (left + actualMenuWidth > vw - VIEWPORT_PADDING) {
      left = Math.max(VIEWPORT_PADDING, vw - VIEWPORT_PADDING - actualMenuWidth);
    }
    if (left < VIEWPORT_PADDING) {
      left = VIEWPORT_PADDING;
    }

    const actualMenuHeight = menuRef.current
      ? Math.min(maxHeight, menuRef.current.scrollHeight + 2)
      : Math.min(maxHeight, estimatedContentHeight);

    const top = flippedUp
      ? Math.max(VIEWPORT_PADDING, rect.top - MENU_GAP - actualMenuHeight)
      : Math.min(vh - VIEWPORT_PADDING - actualMenuHeight, rect.bottom + MENU_GAP);

    setMenuCoords({
      left,
      top,
      minWidth: clampedMinWidth,
      maxWidth: maxAllowedWidth,
      maxHeight,
      flippedUp,
    });
  }, [minMenuWidth, options.length]);

  const openMenu = useCallback(
    (preferredIndex?: number) => {
      if (disabled || options.length === 0) return;
      const initialIdx =
        preferredIndex !== undefined &&
        preferredIndex >= 0 &&
        preferredIndex < options.length &&
        !options[preferredIndex].disabled
          ? preferredIndex
          : selectedIndex >= 0 && !options[selectedIndex].disabled
          ? selectedIndex
          : findFirstEnabledIndex(0);

      setActiveIndex(initialIdx);
      setOpen(true);
    },
    [disabled, findFirstEnabledIndex, options, selectedIndex]
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const commitOption = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      if (opt.value !== value) {
        onChange(opt.value);
      }
      closeMenu(true);
    },
    [closeMenu, onChange, options, value]
  );

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const onReposition = () => updateMenuPosition();
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [closeMenu, open, updateMenuPosition]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const activeEl = document.getElementById(`${listboxId}-opt-${activeIndex}`);
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listboxId, open]);

  function handleTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        if (!open) {
          openMenu(
            selectedIndex >= 0
              ? selectedIndex
              : findFirstEnabledIndex(0)
          );
        } else {
          setActiveIndex((prev) =>
            prev < 0 ? findFirstEnabledIndex(0) : findNextEnabledIndex(prev, 1)
          );
        }
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        if (!open) {
          openMenu(
            selectedIndex >= 0 ? selectedIndex : findLastEnabledIndex()
          );
        } else {
          setActiveIndex((prev) =>
            prev < 0 ? findLastEnabledIndex() : findNextEnabledIndex(prev, -1)
          );
        }
        break;
      }
      case "Home": {
        if (open) {
          e.preventDefault();
          setActiveIndex(findFirstEnabledIndex(0));
        }
        break;
      }
      case "End": {
        if (open) {
          e.preventDefault();
          setActiveIndex(findLastEnabledIndex());
        }
        break;
      }
      case "Enter":
      case " ": {
        e.preventDefault();
        if (!open) {
          openMenu();
        } else if (activeIndex >= 0) {
          commitOption(activeIndex);
        } else {
          closeMenu(true);
        }
        break;
      }
      case "Escape": {
        if (open) {
          e.preventDefault();
          closeMenu(true);
        }
        break;
      }
      case "Tab": {
        if (open) {
          setOpen(false);
        }
        break;
      }
      default: {
        if (
          e.key.length === 1 &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.altKey
        ) {
          const needle = e.key.toLowerCase();
          const start = open && activeIndex >= 0 ? activeIndex + 1 : 0;
          const ordered = [
            ...options.map((opt, idx) => ({ opt, idx })).slice(start),
            ...options.map((opt, idx) => ({ opt, idx })).slice(0, start),
          ];
          const match = ordered.find(
            ({ opt }) =>
              !opt.disabled && opt.label.toLowerCase().startsWith(needle)
          );
          if (match) {
            if (!open) {
              openMenu(match.idx);
            } else {
              setActiveIndex(match.idx);
            }
          }
        }
        break;
      }
    }
  }

  const activeDescendantId =
    open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <div
      className={`themed-select-root size-${size} ${className}`.trim()}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        aria-label={ariaLabel}
        disabled={disabled}
        className="themed-select-trigger"
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="themed-select-value">
          {selectedOption ? (
            <span className="themed-select-value-label">
              {selectedOption.label}
            </span>
          ) : (
            <span className="themed-select-value-placeholder">
              {placeholder}
            </span>
          )}
        </span>
        <ChevronDown
          size={size === "sm" ? 13 : 15}
          className="themed-select-chevron"
          aria-hidden="true"
        />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            className={`themed-select-portal ${
              menuCoords?.flippedUp ? "is-flipped-up" : ""
            }`.trim()}
            style={{
              left: menuCoords ? `${menuCoords.left}px` : "-9999px",
              top: menuCoords ? `${menuCoords.top}px` : "-9999px",
              minWidth: menuCoords ? `${menuCoords.minWidth}px` : undefined,
              maxWidth: menuCoords ? `${menuCoords.maxWidth}px` : undefined,
              maxHeight: menuCoords ? `${menuCoords.maxHeight}px` : undefined,
            }}
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <div
                  key={opt.value}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={opt.disabled || undefined}
                  className={`themed-select-option ${
                    isSelected ? "is-selected" : ""
                  } ${isHighlighted ? "is-highlighted" : ""} ${
                    opt.disabled ? "is-disabled" : ""
                  }`.trim()}
                  onMouseEnter={() => {
                    if (!opt.disabled) setActiveIndex(idx);
                  }}
                  onMouseDown={(e) => {
                    // Prevent trigger blur before click commits
                    e.preventDefault();
                  }}
                  onClick={() => {
                    if (!opt.disabled) commitOption(idx);
                  }}
                >
                  <div className="themed-select-option-main">
                    <span className="themed-select-option-label">
                      {opt.label}
                    </span>
                    {opt.description && (
                      <span className="themed-select-option-desc">
                        {opt.description}
                      </span>
                    )}
                  </div>
                  <div className="themed-select-option-right">
                    {opt.badge && (
                      <span className="themed-select-option-badge">
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && (
                      <Check
                        size={14}
                        className="themed-select-check"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </div>
  );
}
