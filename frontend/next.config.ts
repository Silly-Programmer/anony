import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase: string): NextConfig {
  // In development, forward /api to the API server so the browser sees one origin.
  // Production is a static export; there functions/api proxies /api.
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const api = process.env.API_ORIGIN ?? "http://localhost:8080";
    // Lets phones on your Wi-Fi load the dev server, even when this computer's IP changes.
    const lan = Object.values(networkInterfaces()).flatMap((list) => list ?? [])
      .filter((net) => net.family === "IPv4" && !net.internal).map((net) => net.address);
    return { devIndicators: false, allowedDevOrigins: lan, rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }] };
  }
  return { output: "export" };
}
