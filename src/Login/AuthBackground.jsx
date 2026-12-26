import { useEffect, useRef, useState } from "react";

const PALETTES = {
  pond: {
    water: "#0e2a32",
    ink: "#ebe6dc",
    accent: "#e8784f",
    koiLight: "#ece6da",
    koiDark: "#3a3632",
    dark: true,
  },
  black: {
    water: "#0d1315",
    ink: "#ebe6dc",
    accent: "#e8784f",
    koiLight: "#ece6da",
    koiDark: "#3a3632",
    dark: true,
  },
  light: {
    water: "#e9e4da",
    ink: "#1c1a17",
    accent: "#9e3214",
    koiLight: "#f7f2e8",
    koiDark: "#2b2723",
    dark: false,
  },
};

const THEME_OPTIONS = [
  { id: "pond", label: "Pond", swatch: "#0e2a32" },
  { id: "black", label: "Black", swatch: "#0d1315" },
  { id: "light", label: "Light", swatch: "#e9e4da" },
];

const DARK_WATER_KEY = "ams-auth-dark-water";

function getPreferredDarkWater() {
  try {
    return localStorage.getItem(DARK_WATER_KEY) === "pond" ? "pond" : "black";
  } catch {
    return "black";
  }
}

function setPreferredDarkWater(water) {
  try {
    localStorage.setItem(DARK_WATER_KEY, water === "pond" ? "pond" : "black");
  } catch {
    // Ignore storage errors (e.g., private browsing)
  }
}

function isDarkRootTheme() {
  const root = document.documentElement;
  if (root.dataset.theme === "dark") return true;
  if (root.dataset.theme === "light") return false;
  if (root.classList.contains("dark")) return true;
  try {
    return localStorage.getItem("ams-theme") === "dark";
  } catch {
    return false;
  }
}

function resolveInitialWater() {
  return isDarkRootTheme() ? getPreferredDarkWater() : "light";
}

let pondScriptPromise = null;

function loadPondScript() {
  if (window.AsciiKoi && window.AsciiKoi.createPond) {
    return Promise.resolve();
  }
  if (pondScriptPromise) {
    return pondScriptPromise;
  }

  pondScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="/ascii-koi/pond.js"]');
    if (existing) {
      if (window.AsciiKoi && window.AsciiKoi.createPond) {
        resolve();
        return;
      }
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        (err) => {
          pondScriptPromise = null;
          reject(err);
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "/ascii-koi/pond.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = (err) => {
      pondScriptPromise = null;
      reject(err);
    };
    document.body.appendChild(script);
  });

  return pondScriptPromise;
}

function applyWaterToRoot(water) {
  const valid = PALETTES[water] ? water : "light";
  const isDark = PALETTES[valid].dark;

  if (isDark) {
    setPreferredDarkWater(valid);
  }

  const root = document.documentElement;
  root.dataset.authTheme = valid;
  root.classList.toggle("dark", isDark);
  root.dataset.theme = isDark ? "dark" : "light";
  root.style.colorScheme = isDark ? "dark" : "light";
  try {
    localStorage.setItem("ams-theme", isDark ? "dark" : "light");
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(
    new CustomEvent("ams-theme-change", { detail: { isDark } })
  );
  return valid;
}

const INTERACTIVE_SELECTOR =
  "button, a, input, select, textarea, label, form, [role='dialog'], [role='menu'], .ams-theme-toggle, .auth-card-shell, .auth-pond-themes";

// ASCII Koi Pond Background - Interactive koi fish swimming in ASCII art
// Supports three auth-screen-only waters: pond (deep teal), black, and light.
export default function AuthBackground({ imageUrl }) {
  // imageUrl is intentionally unused - we render the interactive ASCII koi pond
  void imageUrl;
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const pondRef = useRef(null);
  const [water, setWater] = useState(resolveInitialWater);
  const waterRef = useRef(water);

  const handleSelectWater = (nextWater) => {
    const valid = applyWaterToRoot(nextWater);
    waterRef.current = valid;
    setWater(valid);
    if (pondRef.current) {
      pondRef.current.colors();
      pondRef.current.render();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let pond = null;
    let observer = null;

    // Apply initial auth-only theme attribute immediately
    const initialWater = resolveInitialWater();
    waterRef.current = initialWater;
    document.documentElement.dataset.authTheme = initialWater;

    const getPalette = () => PALETTES[waterRef.current] || PALETTES.light;

    const handleResize = () => {
      if (!pond) return;
      pond.size(window.innerWidth, window.innerHeight);
      pond.render();
    };

    const handleClick = (e) => {
      if (!pond || !pond.paw) return;
      if (e.target && e.target.closest && e.target.closest(INTERACTIVE_SELECTOR)) return;
      pond.paw(e.clientX, e.clientY);
    };

    const handleContextMenu = (e) => {
      if (!pond || !pond.feed) return;
      if (e.target && e.target.closest && e.target.closest(INTERACTIVE_SELECTOR)) return;
      e.preventDefault();
      pond.feed(e.clientX, e.clientY);
    };

    const syncFromRootTheme = () => {
      const darkNow = isDarkRootTheme();
      const currentWater = waterRef.current;
      const nextWater = darkNow
        ? PALETTES[currentWater]?.dark
          ? currentWater
          : getPreferredDarkWater()
        : "light";

      if (nextWater === currentWater && document.documentElement.dataset.authTheme === nextWater) {
        return;
      }

      waterRef.current = nextWater;
      setWater(nextWater);
      document.documentElement.dataset.authTheme = nextWater;
      if (pond) {
        pond.colors();
        pond.render();
      }
    };

    loadPondScript()
      .then(() => {
        if (cancelled) return;
        if (!window.AsciiKoi || !window.AsciiKoi.createPond) {
          console.warn("AsciiKoi not loaded properly");
          return;
        }

        const { createPond } = window.AsciiKoi;
        const resolved = resolveInitialWater();
        waterRef.current = resolved;
        setWater(resolved);
        document.documentElement.dataset.authTheme = resolved;

        pond = createPond({
          canvas,
          palette: getPalette,
          reduce: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          gpu: true,
          dim: () => null,
        });
        pondRef.current = pond;

        pond.size(window.innerWidth, window.innerHeight);
        pond.start();
        pond.render();

        // Redraw once the monospace font finishes loading so glyphs are crisp
        document.fonts?.load?.('600 12px "Geist Mono"').then(() => {
          if (cancelled || !pond) return;
          pond.colors();
          pond.render();
        });

        window.addEventListener("resize", handleResize);
        window.addEventListener("click", handleClick);
        window.addEventListener("contextmenu", handleContextMenu);

        observer = new MutationObserver(syncFromRootTheme);
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["class", "data-theme"],
        });

        // Re-check in case the theme changed while pond.js was loading
        syncFromRootTheme();
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Failed to initialize ASCII Koi pond:", error);
        }
      });

    return () => {
      cancelled = true;
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("click", handleClick);
      window.removeEventListener("contextmenu", handleContextMenu);
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      if (pond) {
        pond.stop();
        pond = null;
      }
      pondRef.current = null;
      // Scope pond theme strictly to the auth screen
      delete document.documentElement.dataset.authTheme;
    };
  }, []);

  return (
    <>
      <div
        ref={containerRef}
        className="auth-background-root"
        style={{
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          pointerEvents: "none",
          zIndex: 0,
          userSelect: "none",
          WebkitUserSelect: "none",
          touchAction: "none",
        }}
        aria-hidden="true"
      >
        <style>{`
          @font-face {
            font-family: "Geist Mono";
            font-weight: 100 900;
            font-display: swap;
            src: url("/ascii-koi/fonts/geist-mono.woff2") format("woff2");
          }

          .auth-background-root {
            background: #e9e4da;
          }

          :root.dark .auth-background-root,
          :root[data-theme="dark"] .auth-background-root {
            background: #0d1315;
          }

          :root[data-auth-theme="pond"] .auth-background-root {
            background: #0e2a32;
          }

          .auth-background-root canvas {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            display: block;
            pointer-events: none;
          }

          .auth-pond-themes {
            position: fixed;
            top: 14px;
            right: 18px;
            z-index: 45;
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 4px;
            border-radius: 999px;
            border: 1px solid var(--ams-border);
            background: color-mix(in srgb, var(--ams-surface) 88%, transparent);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            box-shadow: var(--ams-shadow);
            pointer-events: auto;
          }

          .auth-pond-themes button {
            display: inline-flex;
            align-items: center;
            gap: 7px;
            padding: 6px 11px;
            border: 1px solid transparent;
            border-radius: 999px;
            background: transparent;
            color: var(--ams-text-muted);
            font-family: "Geist Mono", ui-monospace, Menlo, monospace;
            font-size: 12px;
            font-weight: 500;
            line-height: 1.2;
            letter-spacing: 0.03em;
            text-transform: lowercase;
            cursor: pointer;
            transition: color 150ms ease, background-color 150ms ease, border-color 150ms ease;
          }

          .auth-pond-themes button:hover {
            color: var(--ams-text);
          }

          .auth-pond-themes button[aria-checked="true"] {
            color: var(--ams-text);
            background: color-mix(in srgb, var(--ams-text) 8%, transparent);
            border-color: color-mix(in srgb, var(--ams-text) 22%, transparent);
          }

          .auth-pond-swatch {
            width: 9px;
            height: 9px;
            border-radius: 50%;
            flex: 0 0 auto;
            box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ams-text) 35%, transparent);
          }

          @media (max-width: 640px) {
            .auth-pond-themes {
              top: 10px;
              right: 10px;
            }
            .auth-pond-themes button {
              padding: 6px 9px;
              font-size: 11px;
              gap: 5px;
            }
          }
        `}</style>
        <canvas ref={canvasRef} />
      </div>

      <div
        className="auth-pond-themes"
        role="radiogroup"
        aria-label="Auth screen water theme"
      >
        {THEME_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={water === opt.id}
            onClick={() => handleSelectWater(opt.id)}
            title={`Switch auth screen to ${opt.label} theme`}
          >
            <span
              className="auth-pond-swatch"
              style={{ backgroundColor: opt.swatch }}
              aria-hidden="true"
            />
            <span>{opt.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
