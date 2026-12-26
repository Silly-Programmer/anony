// Every worker setting, from environment variables. Thresholds live in the API (config [moderation]).

export function loadConfig(vars: NodeJS.ProcessEnv) {
  const number = (name: string, fallback: number) => {
    const value = vars[name] ? Number(vars[name]) : fallback;
    if (!Number.isFinite(value)) throw new Error(`${name} must be a number`);
    return value;
  };
  return {
    apiUrl: (vars.API_URL || "http://localhost:8080").replace(/\/$/, ""),
    websiteOrigin: vars.WEBSITE_ORIGIN || "http://localhost:3000",
    workerToken: vars.WORKER_TOKEN?.trim() || "",
    // Ships inside the nsfwjs package: "MobileNetV2Mid" (more accurate) or "MobileNetV2" (smaller).
    model: vars.MODEL_NAME || "MobileNetV2Mid",
    pollSeconds: number("POLL_SECONDS", 5),
    jobTimeoutSeconds: number("JOB_TIMEOUT_SECONDS", 60),
    /** 0 switches the health endpoint off. */
    healthPort: number("HEALTH_PORT", 0),
  };
}
export type Config = ReturnType<typeof loadConfig>;
