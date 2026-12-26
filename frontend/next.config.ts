import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default function config(phase: string): NextConfig {
  // In development, forward /api to the Rust server so the browser sees one origin.
  // Production is a static export; the Pages Function proxy arrives in Phase 2.
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    const api = process.env.API_ORIGIN ?? "http://localhost:8080";
    return { rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }] };
  }
  return { output: "export" };
}
