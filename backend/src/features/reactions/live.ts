// Pushes new like counts to open browsers (Server-Sent Events).
// Held in memory, so it reaches only browsers connected to this API instance.
import type { FastifyInstance } from "fastify";
import type { ServerResponse } from "node:http";

const MAX_OPEN = 300;
const MAX_PER_ADDRESS = 30;

export function liveLikes(app: FastifyInstance) {
  const open = new Map<ServerResponse, string>();

  app.get("/api/v1/reactions/stream", (request, reply) => {
    const same = [...open.values()].filter((key) => key === request.clientKey).length;
    // 204 tells the browser to stop reconnecting.
    if (open.size >= MAX_OPEN || same >= MAX_PER_ADDRESS) return reply.code(204).send();
    reply.hijack();
    const stream = reply.raw;
    // no-transform stops proxies from compressing, which would hold events back.
    stream.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform" });
    stream.write("retry: 5000\n\n");
    open.set(stream, request.clientKey);
    stream.on("close", () => open.delete(stream));
  });

  const sendAll = (text: string) => open.forEach((_, stream) => stream.write(text));
  const heartbeat = setInterval(() => sendAll(": keep-alive\n\n"), 25_000);
  heartbeat.unref();
  // Open streams would otherwise stop the server from shutting down.
  app.addHook("preClose", async () => {
    clearInterval(heartbeat);
    open.forEach((_, stream) => stream.end());
  });

  const likes = (target: "posts" | "comments", id: string, count: number) =>
    sendAll(`data: ${JSON.stringify({ target, id, count })}\n\n`);

  // Feed and post-page events, so the browser does not have to poll.
  const notify = (event: { type: "post-new" | "post-changed" | "post-removed" | "comment-new"; id: string; postId?: string; nsfw?: boolean }) =>
    sendAll(`data: ${JSON.stringify(event)}\n\n`);

  return Object.assign(likes, { notify });
}
