import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError, apiGet } from "./index.ts";

const respond = (body: string, status: number) => (async () => new Response(body, { status })) as typeof fetch;

test("returns parsed data", async () => {
  assert.deepEqual(await apiGet("/x", respond('{"status":"ready"}', 200)), { status: "ready" });
});

test("turns API errors into ApiError", async () => {
  const fetcher = respond('{"error":{"code":"unavailable","message":"Down."}}', 503);
  await assert.rejects(apiGet("/x", fetcher), (e: ApiError) => e.code === "unavailable" && e.status === 503);
});

test("rejects a non-JSON success, such as a proxy error page", async () => {
  await assert.rejects(apiGet("/x", respond("<html>", 200)), (e: ApiError) => e.code === "bad_response");
});
