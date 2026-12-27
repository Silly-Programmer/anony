// Unsent text, kept in this browser only.
const key = (name: string) => `draft:${name}`;

export function readDraft(name: string): string {
  try {
    return localStorage.getItem(key(name)) ?? "";
  } catch {
    return "";
  }
}

export function saveDraft(name: string, text: string): void {
  try {
    if (text) localStorage.setItem(key(name), text);
    else localStorage.removeItem(key(name));
  } catch {
    // Storage is blocked or full: the draft lasts only while the page is open.
  }
}
