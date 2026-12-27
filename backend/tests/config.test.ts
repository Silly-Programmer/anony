import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSettings } from "../src/app.ts";
import { parseEnvironment } from "../src/core/config.ts";

test("risky features are on only where expected", () => {
  for (const environment of ["development", "testing", "production"] as const) {
    const settings = loadSettings(environment, {});
    // The sensitive section is on only for local development.
    assert.equal(settings.feeds.nsfw_feed_enabled, environment === "development");
    assert.equal(settings.uploads.enabled, environment === "development");
  }
});

test("variables override files, including PORT", () => {
  assert.equal(loadSettings("testing", { APP__SERVER__PORT: "9000" }).server.port, 9000);
  assert.equal(loadSettings("testing", { PORT: "9100" }).server.port, 9100);
});

test("production refuses gated features", () => {
  for (const key of ["APP__FEEDS__NSFW_FEED_ENABLED", "APP__UPLOADS__ENABLED"]) {
    assert.throws(() => loadSettings("production", { [key]: "true" }), /cannot be true/);
  }
});

test("invalid values and typos are rejected", () => {
  assert.throws(() => loadSettings("testing", { APP__DATABASE__MAX_CONNECTIONS: "0" }));
  assert.throws(() => loadSettings("testing", { APP__SERVER__PROT: "1" }));
  assert.throws(() => parseEnvironment("prod"));
});
