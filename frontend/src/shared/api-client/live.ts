// One EventSource per tab, shared by every component that wants live updates.
// Opened on the first subscriber and closed when the last one leaves.
export type LiveEvent =
  | { type: "post-new" | "post-changed" | "post-removed"; id: string; nsfw?: boolean }
  | { type: "comment-new"; id: string; postId?: string }
  | { target: "posts" | "comments"; id: string; count: number };

type Listener = (event: LiveEvent) => void;
const listeners = new Set<Listener>();
let source: EventSource | null = null;

export function subscribeLive(listener: Listener): () => void {
  listeners.add(listener);
  if (!source) {
    source = new EventSource("/api/v1/reactions/stream");
    source.onmessage = (message) => {
      let data: LiveEvent;
      try {
        data = JSON.parse(message.data) as LiveEvent;
      } catch {
        return;
      }
      // Like events carry a target; feed/comment events carry a type.
      for (const fn of [...listeners]) {
        try {
          fn(data);
        } catch {
          // One bad listener must not stop the others.
        }
      }
    };
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      source?.close();
      source = null;
    }
  };
}
