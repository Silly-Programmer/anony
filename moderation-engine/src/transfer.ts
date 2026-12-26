import type { Transfer } from "./job.ts";

const MAX_BYTES = 10 * 1024 * 1024;

export const httpTransfer: Transfer = {
  async download(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`storage download failed: ${response.status}`);
    if (Number(response.headers.get("content-length")) > MAX_BYTES) throw new Error("image is too large");
    const data = Buffer.from(await response.arrayBuffer());
    if (data.length > MAX_BYTES) throw new Error("image is too large");
    return data;
  },
  async upload(url, data, signal) {
    const response = await fetch(url, {
      method: "PUT", body: new Uint8Array(data), headers: { "content-type": "image/webp" }, signal,
    });
    if (!response.ok) throw new Error(`storage upload failed: ${response.status}`);
  },
};
