// The one file to edit to change how the site looks. Components use these through CSS variables.
export const theme = {
  appName: "Anonymous",
  /** Used until the visitor picks one in Settings: "system", "light" or "dark". */
  defaultMode: "system",
  colors: {
    light: {
      bg: "#f2f4f3", surface: "#ffffff", text: "#182220", muted: "#57655f",
      line: "#d8dedb", accent: "#0b6b58", accentText: "#ffffff", danger: "#a8321f",
    },
    dark: {
      bg: "#131a1c", surface: "#1b2427", text: "#e6edeb", muted: "#94a5a1",
      line: "#2d3a3d", accent: "#6fd3b8", accentText: "#0c211c", danger: "#ff9b85",
    },
  },
  font: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  radius: "10px",
  sidebarWidth: "15rem",
  contentWidth: "40rem",
  textSize: { normal: "16px", large: "18px" },
} as const;
