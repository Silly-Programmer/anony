"use client";

import { useEffect, useState } from "react";
import { theme } from "@/theme/theme";

const choices = {
  mode: { legend: "Colour mode", options: { system: "Match device", light: "Light", dark: "Dark" }, fallback: theme.defaultMode as string },
  text: { legend: "Text size", options: { normal: "Normal", large: "Large" }, fallback: "normal" },
};

function apply(name: keyof typeof choices, value: string) {
  const key = name === "mode" ? "theme" : "text";
  if (value === "system" || value === "normal") delete document.documentElement.dataset[key];
  else document.documentElement.dataset[key] = value;
}

export function Appearance() {
  const [saved, setSaved] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      setSaved({ mode: localStorage.getItem("mode") ?? choices.mode.fallback, text: localStorage.getItem("text") ?? "normal" });
    } catch {
      setSaved({ mode: choices.mode.fallback, text: "normal" });
    }
  }, []);

  function choose(name: keyof typeof choices, value: string) {
    setSaved((old) => ({ ...old, [name]: value }));
    apply(name, value);
    try {
      localStorage.setItem(name, value);
    } catch {
      // Storage is blocked: the choice lasts until the page is reloaded.
    }
  }

  return (
    <>
      {(["mode", "text"] as const).map((name) => (
        <fieldset key={name} className="rounded-(--radius) border border-line bg-surface p-4">
          <legend className="px-1 font-bold">{choices[name].legend}</legend>
          <div className="flex flex-wrap gap-4">
            {Object.entries(choices[name].options).map(([value, label]) => (
              <label key={value} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name={name} checked={saved[name] === value} onChange={() => choose(name, value)} className="accent-accent" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </>
  );
}
