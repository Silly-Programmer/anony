// Cloudflare Pages Function: handles every /api/* request.
import { proxy, type ProxyEnv } from "../../src/shared/proxy/index.ts";

export const onRequest = (context: { request: Request; env: ProxyEnv }) => proxy(context.request, context.env);
