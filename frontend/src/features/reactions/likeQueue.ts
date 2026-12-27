// Shows a like at once and tells the server only where the visitor ended up.
export type LikeState = { liked: boolean; count: number };

type Entry = { server: LikeState; want: boolean; sending: boolean; timer?: ReturnType<typeof setTimeout> };

export function createLikeQueue(options: {
  delayMs: number;
  send: (path: string, liked: boolean, leaving: boolean) => Promise<unknown>;
  show: (path: string, state: LikeState) => void;
  fail: (error: unknown) => void;
}) {
  // Kept outside the buttons, so a tap is not lost when a button leaves the screen.
  const entries = new Map<string, Entry>();
  const view = ({ server, want }: Entry): LikeState => ({
    liked: want,
    count: Math.max(0, server.count + Number(want) - Number(server.liked)),
  });

  async function flush(path: string, leaving = false) {
    const entry = entries.get(path);
    if (!entry || entry.sending) return;
    clearTimeout(entry.timer);
    const liked = entry.want;
    // Tapped back to where it started: nothing to send.
    if (liked === entry.server.liked) return void entries.delete(path);
    entry.sending = true;
    try {
      const reply = (await options.send(path, liked, leaving)) as { count?: number } | undefined;
      // The server's total includes other people's likes.
      entry.server = { liked, count: reply?.count ?? view({ ...entry, want: liked }).count };
      entry.sending = false;
      options.show(path, view(entry));
      if (entry.want === liked) entries.delete(path);
      else schedule(path, entry);
    } catch (error) {
      entries.delete(path);
      options.show(path, entry.server);
      options.fail(error);
    }
  }

  function schedule(path: string, entry: Entry) {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => void flush(path), options.delayMs);
  }

  return {
    /** `current` is what the server last said about this item. */
    toggle(path: string, current: LikeState) {
      const entry = entries.get(path) ?? { server: current, want: current.liked, sending: false };
      entries.set(path, entry);
      entry.want = !entry.want;
      options.show(path, view(entry));
      schedule(path, entry);
    },
    pending(path: string): LikeState | undefined {
      const entry = entries.get(path);
      return entry && view(entry);
    },
    flushAll: () => entries.forEach((_, path) => void flush(path, true)),
  };
}
