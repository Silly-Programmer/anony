// Posts this browser chose not to see. Nothing is sent to the server.
const KEY = "hidden-posts";

export function hiddenPosts(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function save(ids: string[]): void {
  try {
    // Only the most recent are kept, so the list cannot grow for ever.
    localStorage.setItem(KEY, JSON.stringify(ids.slice(-500)));
  } catch {
    // Storage is blocked: the post stays hidden only until the page is reloaded.
  }
}

export const hidePost = (id: string) => save([...hiddenPosts().filter((x) => x !== id), id]);
export const unhidePost = (id: string) => save(hiddenPosts().filter((x) => x !== id));
export const unhideAll = () => save([]);
