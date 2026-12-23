import { useEffect, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/*  Theme detection                                                    */
/*  Works whether "dark" is on <html>, <body>, #root or any wrapper,   */
/*  or set through data-theme="dark".                                  */
/* ------------------------------------------------------------------ */
function detectDark() {
  if (typeof document === "undefined") return false;
  const hasDark = (el) =>
      !!el && (el.classList.contains("dark") || el.getAttribute("data-theme") === "dark");
  return (
      hasDark(document.documentElement) ||
      hasDark(document.body) ||
      !!document.querySelector(".dark, [data-theme='dark']")
  );
}

function useIsDark() {
  const [isDark, setIsDark] = useState(detectDark);

  useEffect(() => {
    const update = () => setIsDark(detectDark());
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, {
      attributes: true,
      subtree: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => mo.disconnect();
  }, []);

  return isDark;
}

/* Floating shapes for light mode */
const LIGHT_SHAPES = [
  { k: "ring", x: "6%", y: "14%", s: 90, d: 18, delay: 0 },
  { k: "disc", x: "18%", y: "70%", s: 46, d: 14, delay: 2 },
  { k: "square", x: "30%", y: "8%", s: 64, d: 20, delay: 4 },
  { k: "plus", x: "44%", y: "82%", s: 34, d: 16, delay: 1 },
  { k: "blob", x: "58%", y: "10%", s: 70, d: 22, delay: 3 },
  { k: "ring", x: "70%", y: "76%", s: 56, d: 15, delay: 5 },
  { k: "disc", x: "82%", y: "12%", s: 38, d: 17, delay: 2 },
  { k: "square", x: "92%", y: "58%", s: 72, d: 21, delay: 0 },
  { k: "plus", x: "10%", y: "44%", s: 30, d: 13, delay: 6 },
  { k: "blob", x: "88%", y: "86%", s: 60, d: 19, delay: 4 },
  { k: "disc", x: "50%", y: "46%", s: 22, d: 12, delay: 1 },
];

/* ------------------------------------------------------------------ */
/*  Styles (own class names, so global Tailwind/dark overrides         */
/*  can't recolor the scene)                                           */
/* ------------------------------------------------------------------ */
const css = `
.ab-root { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
.ab-scene { position: absolute; inset: 0; overflow: hidden; isolation: isolate; animation: abFade .7s ease both; }
.ab-layer { position: absolute; pointer-events: none; will-change: transform; }
.ab-canvas { position: absolute; inset: 0; width: 100%; height: 100%; }

@keyframes abFade { from { opacity: 0; } to { opacity: 1; } }

@keyframes abDriftA {
  0%,100% { transform: translate3d(0,0,0) scale(1); }
  50%     { transform: translate3d(7vmax,5vmax,0) scale(1.14); }
}
@keyframes abDriftB {
  0%,100% { transform: translate3d(0,0,0) scale(1.05); }
  50%     { transform: translate3d(-8vmax,-4vmax,0) scale(.92); }
}
@keyframes abDriftC {
  0%,100% { transform: translate3d(-50%,0,0) scale(1); }
  50%     { transform: translate3d(-42%,-9vmax,0) scale(1.18); }
}

/* ============================ LIGHT ============================ */
.ab-light {
  background: linear-gradient(135deg, #e8edff 0%, #dff1ff 48%, #f1eaff 100%);
}

/* big slowly rotating colour wash */
.ab-conic {
  top: 50%; left: 50%;
  width: 110vmax; height: 110vmax;
  margin: -55vmax 0 0 -55vmax;
  border-radius: 50%;
  background: conic-gradient(from 0deg,
    rgba(99,102,241,.55), rgba(56,189,248,.5), rgba(45,212,191,.42),
    rgba(244,114,182,.42), rgba(168,85,247,.5), rgba(99,102,241,.55));
  filter: blur(90px);
  animation: abSpin 50s linear infinite;
}
@keyframes abSpin { to { transform: rotate(360deg); } }

/* saturated orbs on top of the wash */
.ab-orb { border-radius: 50%; filter: blur(55px); }
.ab-orb--indigo {
  width: 40vmax; height: 40vmax; top: -14vmax; left: -10vmax;
  background: radial-gradient(circle, rgba(79,70,229,.6), rgba(79,70,229,0) 68%);
  animation: abDriftA 20s ease-in-out infinite;
}
.ab-orb--sky {
  width: 38vmax; height: 38vmax; right: -12vmax; bottom: -14vmax;
  background: radial-gradient(circle, rgba(14,165,233,.6), rgba(14,165,233,0) 68%);
  animation: abDriftB 24s ease-in-out infinite;
}
.ab-orb--rose {
  width: 26vmax; height: 26vmax; top: 8%; right: 12%;
  background: radial-gradient(circle, rgba(236,72,153,.38), rgba(236,72,153,0) 70%);
  animation: abDriftA 28s ease-in-out infinite reverse;
}

/* visible dot grid */
.ab-dots {
  inset: 0; opacity: .7;
  background-image: radial-gradient(rgba(67,56,202,.35) 1.4px, transparent 1.6px);
  background-size: 32px 32px;
  mask-image: radial-gradient(ellipse at 50% 50%, #000 20%, transparent 80%);
  -webkit-mask-image: radial-gradient(ellipse at 50% 50%, #000 20%, transparent 80%);
  animation: abDotsMove 30s linear infinite;
}
@keyframes abDotsMove { from { background-position: 0 0; } to { background-position: 32px 32px; } }

/* floating geometric shapes */
.ab-shape { animation: abFloat var(--d, 16s) ease-in-out var(--delay, 0s) infinite; }
.ab-shape--ring   { border: 2.5px solid rgba(79,70,229,.45); border-radius: 50%; }
.ab-shape--square { border: 2.5px solid rgba(14,165,233,.5); border-radius: 22%; }
.ab-shape--disc   { border-radius: 50%; background: linear-gradient(135deg, rgba(99,102,241,.55), rgba(56,189,248,.55)); box-shadow: 0 10px 30px rgba(79,70,229,.2); }
.ab-shape--blob   { border-radius: 40% 60% 55% 45% / 50% 45% 55% 50%; background: linear-gradient(135deg, rgba(236,72,153,.4), rgba(168,85,247,.4)); }
.ab-shape--plus::before, .ab-shape--plus::after {
  content: ""; position: absolute; background: rgba(67,56,202,.5); border-radius: 2px;
}
.ab-shape--plus::before { left: 0; right: 0; top: 50%; height: 3px; margin-top: -1.5px; }
.ab-shape--plus::after  { top: 0; bottom: 0; left: 50%; width: 3px; margin-left: -1.5px; }

@keyframes abFloat {
  0%,100% { transform: translate3d(0,0,0) rotate(0deg); }
  33%     { transform: translate3d(18px,-34px,0) rotate(60deg); }
  66%     { transform: translate3d(-16px,-14px,0) rotate(150deg); }
}

/* ============================ NIGHT ============================ */
.ab-night {
  background:
    radial-gradient(ellipse at 50% 120%, rgba(30,64,140,.55), transparent 55%),
    linear-gradient(130deg, #04060f 0%, #0a1026 48%, #07142b 100%);
}

.ab-aurora { border-radius: 50%; filter: blur(80px); mix-blend-mode: screen; }
.ab-aurora--blue {
  width: min(60vw, 820px); height: min(46vw, 580px); top: -22%; left: -14%;
  background: radial-gradient(circle, rgba(59,130,246,.75), rgba(59,130,246,0) 68%);
  opacity: .42; animation: abDriftA 24s ease-in-out infinite;
}
.ab-aurora--violet {
  width: min(62vw, 860px); height: min(48vw, 620px); right: -20%; bottom: -26%;
  background: radial-gradient(circle, rgba(139,92,246,.7), rgba(139,92,246,0) 69%);
  opacity: .40; animation: abDriftB 29s ease-in-out infinite;
}
.ab-aurora--cyan {
  width: min(44vw, 640px); height: min(34vw, 480px); top: 34%; left: 36%;
  background: radial-gradient(circle, rgba(34,211,238,.6), rgba(34,211,238,0) 70%);
  opacity: .24; animation: abDriftC 33s ease-in-out infinite;
}

/* two star layers at different speeds for depth */
.ab-stars {
  inset: -4%;
  background-image:
    radial-gradient(1.4px 1.4px at 8% 18%, rgba(226,236,255,.95) 98%, transparent),
    radial-gradient(1px 1px at 17% 73%, rgba(164,190,255,.85) 98%, transparent),
    radial-gradient(1.5px 1.5px at 28% 32%, rgba(220,232,255,.9) 98%, transparent),
    radial-gradient(1px 1px at 39% 82%, rgba(130,205,255,.85) 98%, transparent),
    radial-gradient(1.2px 1.2px at 52% 13%, rgba(226,236,255,.95) 98%, transparent),
    radial-gradient(1px 1px at 63% 61%, rgba(171,190,255,.85) 98%, transparent),
    radial-gradient(1.5px 1.5px at 77% 24%, rgba(216,230,255,.95) 98%, transparent),
    radial-gradient(1px 1px at 89% 79%, rgba(130,205,255,.85) 98%, transparent);
  background-size: 460px 380px;
  animation: abStarDrift 90s linear infinite, abTwinkle 6s ease-in-out infinite;
}
.ab-stars--far {
  background-size: 260px 220px; opacity: .45;
  animation: abStarDrift 160s linear infinite reverse, abTwinkle 9s ease-in-out infinite 2s;
}
@keyframes abStarDrift { from { transform: translate3d(0,0,0); } to { transform: translate3d(-46px,30px,0); } }
@keyframes abTwinkle { 0%,100% { opacity: .45; } 50% { opacity: .95; } }

/* glowing technical grid */
.ab-grid {
  inset: 0; opacity: .22;
  background-image:
    linear-gradient(rgba(107,145,224,.18) 1px, transparent 1px),
    linear-gradient(90deg, rgba(107,145,224,.18) 1px, transparent 1px);
  background-size: 72px 72px;
  mask-image: radial-gradient(ellipse at 52% 48%, #000 10%, transparent 80%);
  -webkit-mask-image: radial-gradient(ellipse at 52% 48%, #000 10%, transparent 80%);
  animation: abGrid 34s linear infinite;
}
@keyframes abGrid { from { background-position: 0 0, 0 0; } to { background-position: 72px 72px, 72px 72px; } }

/* orbital rings */
.ab-ring {
  top: 51%; left: 50%;
  width: min(78vw, 1120px); height: min(31vw, 390px);
  border: 1px solid rgba(125,160,255,.2); border-radius: 50%;
  box-shadow: 0 0 40px rgba(59,130,246,.08), inset 0 0 34px rgba(59,130,246,.05);
  animation: abOrbit 90s linear infinite;
}
.ab-ring::before, .ab-ring::after {
  content: ""; position: absolute; border-radius: inherit; inset: 13% -5%;
  border: 1px solid rgba(34,211,238,.12);
}
.ab-ring::after { inset: -13% 9%; border-color: rgba(167,139,250,.14); }
.ab-ring--two {
  width: min(60vw, 860px); height: min(25vw, 310px);
  border-color: rgba(34,211,238,.14);
  animation: abOrbitRev 120s linear infinite;
}
.ab-ring--two::after { display: none; }
@keyframes abOrbit    { from { transform: translate(-50%,-50%) rotate(-24deg); } to { transform: translate(-50%,-50%) rotate(336deg); } }
@keyframes abOrbitRev { from { transform: translate(-50%,-50%) rotate(28deg); }  to { transform: translate(-50%,-50%) rotate(-332deg); } }

/* shooting stars */
.ab-shoot {
  width: 160px; height: 1.5px; opacity: 0;
  background: linear-gradient(90deg, rgba(180,210,255,0), rgba(220,235,255,.95));
  border-radius: 2px; transform: rotate(-28deg);
  filter: drop-shadow(0 0 6px rgba(147,197,253,.9));
  animation: abShoot 11s ease-in infinite;
}
.ab-shoot--1 { top: 12%; left: 62%; animation-delay: 2s; }
.ab-shoot--2 { top: 30%; left: 86%; animation-delay: 7s; animation-duration: 14s; }
.ab-shoot--3 { top: 6%;  left: 30%; animation-delay: 12s; animation-duration: 17s; }
@keyframes abShoot {
  0%   { opacity: 0; transform: translate3d(0,0,0) rotate(-28deg); }
  2%   { opacity: 1; }
  8%   { opacity: 0; transform: translate3d(-420px,220px,0) rotate(-28deg); }
  100% { opacity: 0; transform: translate3d(-420px,220px,0) rotate(-28deg); }
}

.ab-vignette {
  inset: 0;
  background: radial-gradient(ellipse at center, transparent 40%, rgba(2,5,16,.5) 100%);
}

@media (prefers-reduced-motion: reduce) {
  .ab-layer, .ab-scene { animation: none !important; }
}
`;

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */
export default function AuthBackground({ imageUrl }) {
  const isDark = useIsDark();
  const canvasRef = useRef(null);
  const darkRef = useRef(isDark);

  // Keep the ref in sync after render (refs must not be written during render)
  useEffect(() => {
    darkRef.current = isDark;
    // repaint the static frame when reduced motion is on
    window.dispatchEvent(new Event("resize"));
  }, [isDark]);

  /* Constellation canvas: drifting nodes that link up, and reach
     toward the cursor so the page feels alive. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mouse = { x: -9999, y: -9999 };
    let particles = [];
    let w = 0;
    let h = 0;
    let raf = 0;

    const onMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };
    const onLeave = () => {
      mouse.x = -9999;
      mouse.y = -9999;
    };

    function draw() {
      const dark = darkRef.current;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        if (!reduceMotion) {
          p.x += p.vx;
          p.y += p.vy;
          p.phase += 0.02;
          if (p.x < -6 || p.x > w + 6) p.vx *= -1;
          if (p.y < -6 || p.y > h + 6) p.vy *= -1;
        }
        const tw = reduceMotion ? 0.75 : 0.5 + (Math.sin(p.phase) + 1) * 0.25;

        if (dark) {
          ctx.shadowBlur = 10;
          ctx.shadowColor = "rgba(96,165,250,.9)";
          ctx.fillStyle = `rgba(165,200,255,${tw})`;
        } else {
          ctx.shadowBlur = 0;
          ctx.fillStyle = `rgba(67,56,202,${tw * 0.9})`;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      const maxD = dark ? 160 : 140;
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < maxD) {
            const s = (1 - d / maxD) * (dark ? 0.3 : 0.45);
            ctx.strokeStyle = dark ? `rgba(99,149,255,${s})` : `rgba(79,70,229,${s})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        const md = Math.hypot(a.x - mouse.x, a.y - mouse.y);
        if (md < 190) {
          const s = (1 - md / 190) * (dark ? 0.55 : 0.7);
          ctx.strokeStyle = dark ? `rgba(34,211,238,${s})` : `rgba(14,165,233,${s})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }
      }

      if (!reduceMotion) raf = requestAnimationFrame(draw);
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(80, Math.max(28, Math.floor((w * h) / 22000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.36,
        vy: (Math.random() - 0.5) * 0.36,
        r: Math.random() * 1.4 + 0.6,
        phase: Math.random() * Math.PI * 2,
      }));
      if (reduceMotion) draw();
    }

    resize();
    if (!reduceMotion) draw();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
      <div className="ab-root auth-background-root" aria-hidden="true">
        <style>{css}</style>

        {isDark ? (
            <div key="night" className="ab-scene ab-night">
              <div className="ab-layer ab-stars ab-stars--far" />
              <div className="ab-layer ab-stars" />
              <div className="ab-layer ab-grid" />
              <div className="ab-layer ab-aurora ab-aurora--blue" />
              <div className="ab-layer ab-aurora ab-aurora--violet" />
              <div className="ab-layer ab-aurora ab-aurora--cyan" />
              <div className="ab-layer ab-ring" />
              <div className="ab-layer ab-ring ab-ring--two" />
              <div className="ab-layer ab-shoot ab-shoot--1" />
              <div className="ab-layer ab-shoot ab-shoot--2" />
              <div className="ab-layer ab-shoot ab-shoot--3" />
              <div className="ab-layer ab-vignette" />
            </div>
        ) : (
            <div key="light" className="ab-scene ab-light">
              {imageUrl && (
                  <div
                      className="ab-layer"
                      style={{
                        inset: 0,
                        opacity: 0.1,
                        backgroundImage: `url(${imageUrl})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                      }}
                  />
              )}
              <div className="ab-layer ab-conic" />
              <div className="ab-layer ab-orb ab-orb--indigo" />
              <div className="ab-layer ab-orb ab-orb--sky" />
              <div className="ab-layer ab-orb ab-orb--rose" />
              <div className="ab-layer ab-dots" />
              {LIGHT_SHAPES.map((s, i) => (
                  <div
                      key={i}
                      className={`ab-layer ab-shape ab-shape--${s.k}`}
                      style={{
                        left: s.x,
                        top: s.y,
                        width: s.s,
                        height: s.s,
                        "--d": `${s.d}s`,
                        "--delay": `-${s.delay}s`,
                      }}
                  />
              ))}
            </div>
        )}

        <canvas ref={canvasRef} className="ab-canvas" />
      </div>
  );
}