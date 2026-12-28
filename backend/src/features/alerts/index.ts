// Tells the owner that something is waiting in /admin. Never sends post text or anything about a visitor.
import type { FastifyInstance } from "fastify";

const URGENT = ["child_safety", "intimate_image", "illegal"];

/** Works with a Discord or Slack incoming webhook. Does nothing without a URL. Call before the routes. */
export function registerAlerts(app: FastifyInstance, webhookUrl: string | undefined, siteUrl: string): void {
  if (!webhookUrl) return;
  if (!webhookUrl.startsWith("https://")) throw new Error("ALERT_WEBHOOK_URL must be an https address");
  let quietUntil = 0;

  async function send(text: string): Promise<void> {
    const response = await fetch(webhookUrl!, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: text, text }), // Discord reads "content", Slack reads "text"
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`webhook answered ${response.status}`);
  }

  app.addHook("onResponse", async (request, reply) => {
    const route = `${request.method} ${request.routeOptions.url}`;
    if (reply.statusCode >= 300 || !["POST /api/v1/reports", "POST /api/v1/appeals"].includes(route)) return;
    const { category, target_type, target_id } = (request.body ?? {}) as { category?: string; target_type?: string; target_id?: string };
    const urgent = URGENT.includes(category ?? "");
    // Urgent ones are always sent. The rest at most once a minute, so a flood cannot spam the channel.
    if (!urgent && Date.now() < quietUntil) return;
    if (!urgent) quietUntil = Date.now() + 60_000;
    const what = category ? `${urgent ? "URGENT report" : "New report"} (${category})` : "New appeal";
    // Not awaited: the person reporting must not wait for, or see, a webhook problem.
    void send(`${what}. Review it at ${siteUrl}/admin?${category ? `type=${target_type}&id=${target_id}` : "tab=appeals"}`).catch((error) => app.log.error({ err: error.message }, "alert failed"));
  });
}
