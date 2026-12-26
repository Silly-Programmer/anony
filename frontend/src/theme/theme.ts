// The one file to edit to change how the site looks. Components use these through CSS variables.
export const theme = {
  appName: "Chalk",
  /** Used until the visitor picks one in Settings: "system", "light" or "dark". */
  defaultMode: "light",
  colors: {
    light: {
      bg: "#ffffff", surface: "#f7f7f5", text: "#111827", muted: "#4b5563",
      line: "#e5e5e2", accent: "#95002a", accentText: "#ffffff", danger: "#ba1a1a", tag: "#006a62",
    },
    dark: {
      bg: "#101114", surface: "#1a1c20", text: "#f4f4f0", muted: "#a5abb5",
      line: "#2b2e34", accent: "#ffb2b7", accentText: "#40000d", danger: "#ffb4ab", tag: "#6fd8cb",
    },
  },
  font: 'var(--font-body), system-ui, sans-serif',
  radius: "14px",
  sidebarWidth: "clamp(15rem, 18vw, 20rem)",
  railWidth: "clamp(16rem, 24vw, 26rem)",
  /** Space at the sides of each column; grows with the screen. */
  gutter: "clamp(1rem, 2.5vw, 2.5rem)",
  textSize: { normal: "16px", large: "18px" },
} as const;
