import { theme } from "./theme";

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const colors = (mode: "light" | "dark") =>
  Object.entries(theme.colors[mode]).map(([name, value]) => `--${kebab(name)}:${value};`).join("") + `color-scheme:${mode};`;

export const themeCss = `
:root{${colors("light")}--font:${theme.font};--radius:${theme.radius};--sidebar:${theme.sidebarWidth};--rail:${theme.railWidth};--gutter:${theme.gutter};font-size:${theme.textSize.normal}}
:root[data-theme="dark"]{${colors("dark")}}
@media (prefers-color-scheme:dark){:root:not([data-theme]){${colors("dark")}}}
:root[data-text="large"]{font-size:${theme.textSize.large}}`;

// Runs before the page paints, so a saved choice never flashes the wrong colours.
export const themeScript = `try{var d=document.documentElement,m=localStorage.getItem("mode")||"${theme.defaultMode}",t=localStorage.getItem("text");if(m!=="system")d.dataset.theme=m;if(t==="large")d.dataset.text=t}catch(e){}`;
