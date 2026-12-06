import { createContext, useContext } from "react";

/* ---------- palette ---------- */
export const DARK = {
  bg: "#0F1614",
  panel: "#18211E",
  panel2: "#1E2A26",
  line: "#2C3B35",
  ink: "#EDF3F0",
  sub: "#8FA39B",
  credit: "#3ECF8E",
  debit: "#FF6B5E",
  accent: "#F5C451",
  onAccent: "#14100A",
};
export const LIGHT = {
  bg: "#F5F7F6",
  panel: "#FFFFFF",
  panel2: "#EEF2F0",
  line: "#DCE3DF",
  ink: "#13201B",
  sub: "#5B6E66",
  // credit / debit / accent darkened so text meets WCAG AA (4.5:1) on every light surface
  credit: "#167A4C",
  debit: "#C2392E",
  accent: "#8A6200",
  onAccent: "#FFFFFF",
};
export const ThemeCtx = createContext(DARK);
export const useTheme = () => useContext(ThemeCtx);

export const MONO = "'IBM Plex Mono', monospace";

/* ---------- small UI atoms ---------- */
export const Card = ({ children, style, panelRef, ...rest }) => {
  const P = useTheme();
  const b = `1px solid ${P.line}`;
  return <div ref={panelRef} tabIndex={panelRef ? -1 : undefined} {...rest} style={{ background: P.panel, borderTop: b, borderRight: b, borderBottom: b, borderLeft: b, borderRadius: 14, padding: 18, ...style }}>{children}</div>;
};
export const Label = ({ children }) => {
  const P = useTheme();
  return <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: P.sub, fontFamily: MONO }}>{children}</div>;
};

export function GlobalStyle({ P }) {
  return (
    <style>{`
        * { box-sizing: border-box; }
        ::selection { background: ${P.accent}; color: #111; }
        select, input { outline: none; }
        select:focus-visible, input:focus-visible, button:focus-visible { outline: 2px solid ${P.accent}; outline-offset: 2px; }
        .grid-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
        .grid-main { display: grid; grid-template-columns: 1.1fr 1fr; gap: 12px; }
        @media (max-width: 820px) { .grid-main { grid-template-columns: 1fr; } }
        .row:hover { background: ${P.panel2}; }
        .chip { cursor: pointer; border: 1px solid ${P.line}; border-radius: 999px; padding: 4px 12px; font-size: 12px; background: transparent; color: ${P.sub}; font-family: 'IBM Plex Mono', monospace; }
        .chip.on { background: ${P.accent}; color: ${P.onAccent}; border-color: ${P.accent}; font-weight: 600; }
        .sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
      `}</style>
  );
}
