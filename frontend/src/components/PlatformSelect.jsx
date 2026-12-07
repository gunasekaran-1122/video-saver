import { useEffect, useId, useRef, useState } from "react";

const PLATFORMS = [
  { value: "YouTube", label: "YouTube" },
  { value: "Instagram", label: "Instagram" },
  { value: "Audio", label: "Audio (MP3)" },
];

function YouTubeIcon({ size = 20 }) {
  return (
    <svg
      className="platform-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="1.5" y="4.5" width="21" height="15" rx="4.6" fill="#FF0000" />
      <path d="M9.8 8.7 16 12l-6.2 3.3Z" fill="#FFFFFF" />
    </svg>
  );
}

function InstagramIcon({ size = 20 }) {
  const rawId = useId();
  const gradientId = `ig-gradient-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      className="platform-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.3" stopColor="#FA7E1E" />
          <stop offset="0.58" stopColor="#D62976" />
          <stop offset="0.8" stopColor="#962FBF" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="21" height="21" rx="6.4" fill={`url(#${gradientId})`} />
      <rect
        x="6.4"
        y="6.4"
        width="11.2"
        height="11.2"
        rx="3.4"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="2.75" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
      <circle cx="16.7" cy="7.35" r="1.15" fill="#FFFFFF" />
    </svg>
  );
}

function AudioIcon({ size = 20 }) {
  const rawId = useId();
  const gradientId = `audio-gradient-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <svg
      className="platform-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#4F2BB8" />
          <stop offset="1" stopColor="#925EFF" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="21" height="21" rx="6.4" fill={`url(#${gradientId})`} />
      <rect x="4.4" y="10.2" width="2.5" height="3.6" rx="1.25" fill="#FFFFFF" />
      <rect x="8.6" y="7.1" width="2.5" height="9.8" rx="1.25" fill="#FFFFFF" />
      <rect x="12.8" y="4.4" width="2.5" height="15.2" rx="1.25" fill="#FFFFFF" />
      <rect x="17" y="8.4" width="2.5" height="7.2" rx="1.25" fill="#FFFFFF" />
    </svg>
  );
}

export function PlatformIcon({ value, size = 20 }) {
  if (value === "Instagram") return <InstagramIcon size={size} />;
  if (value === "Audio") return <AudioIcon size={size} />;
  return <YouTubeIcon size={size} />;
}

export default function PlatformSelect({ value, onChange, disabled = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);

  const selected = PLATFORMS.find((platform) => platform.value === value) || PLATFORMS[0];
  const selectedIndex = Math.max(
    0,
    PLATFORMS.findIndex((platform) => platform.value === selected.value)
  );

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      optionRefs.current[selectedIndex]?.focus();
    }
  }, [open, selectedIndex]);

  function openMenu() {
    if (!disabled) setOpen(true);
  }

  function closeMenu(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }

  function choose(nextValue) {
    onChange(nextValue);
    closeMenu(true);
  }

  function handleTriggerKeyDown(event) {
    if (disabled) return;
    if (
      !open &&
      (event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " ")
    ) {
      event.preventDefault();
      openMenu();
    }
  }

  function handleMenuKeyDown(event) {
    const count = PLATFORMS.length;
    const current = optionRefs.current.findIndex((element) => element === document.activeElement);

    if (event.key === "Escape") {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      optionRefs.current[(current + 1) % count]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      optionRefs.current[(current - 1 + count) % count]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      optionRefs.current[count - 1]?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div className="platform-select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`platform-select-trigger${open ? " is-open" : ""}`}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Platform: ${selected.label}`}
      >
        <PlatformIcon value={selected.value} />
        <span className="platform-select-label">{selected.label}</span>
        <svg
          className="platform-select-chevron"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          className="platform-select-menu"
          role="listbox"
          aria-label="Choose platform"
          onKeyDown={handleMenuKeyDown}
        >
          {PLATFORMS.map((platform, index) => (
            <button
              key={platform.value}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              type="button"
              role="option"
              aria-selected={platform.value === selected.value}
              className={`platform-select-option${
                platform.value === selected.value ? " is-selected" : ""
              }`}
              onClick={() => choose(platform.value)}
            >
              <PlatformIcon value={platform.value} />
              <span className="platform-select-option-label">{platform.label}</span>
              {platform.value === selected.value && (
                <svg
                  className="platform-select-check"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
