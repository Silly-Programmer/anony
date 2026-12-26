import { createHash, createHmac } from "node:crypto";

/** What the app needs from object storage. Features depend on this, never on a provider. */
export interface ObjectStorage {
  /** A short-lived URL for one request on one key. Extra headers must be sent exactly as given. */
  signedUrl(method: "GET" | "PUT" | "DELETE", key: string, expiresSeconds: number, headers?: Record<string, string>): string;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface S3Options {
  /** Full bucket URL, e.g. https://bucket.host */
  bucketUrl: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  now?: () => Date;
}

const encode = (value: string) =>
  encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

/** Any S3-compatible provider (AWS Signature Version 4, query-string form). */
export function createS3Storage(options: S3Options): ObjectStorage {
  const base = options.bucketUrl.replace(/\/$/, "");

  const storage: ObjectStorage = {
    signedUrl(method, key, expiresSeconds, headers = {}) {
      const url = new URL(`${base}/${key.split("/").map(encode).join("/")}`);
      const date = (options.now?.() ?? new Date()).toISOString().replace(/[-:]|\.\d{3}/g, "");
      const scope = `${date.slice(0, 8)}/${options.region}/s3/aws4_request`;
      const signed: Record<string, string> = { host: url.host };
      for (const [name, value] of Object.entries(headers)) signed[name.toLowerCase()] = value.trim();
      const names = Object.keys(signed).sort();
      const query = Object.entries({
        "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
        "X-Amz-Credential": `${options.accessKeyId}/${scope}`,
        "X-Amz-Date": date,
        "X-Amz-Expires": String(expiresSeconds),
        "X-Amz-SignedHeaders": names.join(";"),
      })
        .map(([name, value]) => `${encode(name)}=${encode(value)}`)
        .sort()
        .join("&");
      const request = [method, url.pathname, query, ...names.map((n) => `${n}:${signed[n]}`), "", names.join(";"), "UNSIGNED-PAYLOAD"].join("\n");
      const toSign = ["AWS4-HMAC-SHA256", date, scope, createHash("sha256").update(request).digest("hex")].join("\n");
      let signingKey = hmac(`AWS4${options.secretAccessKey}`, date.slice(0, 8));
      for (const part of [options.region, "s3", "aws4_request"]) signingKey = hmac(signingKey, part);
      return `${url.origin}${url.pathname}?${query}&X-Amz-Signature=${hmac(signingKey, toSign).toString("hex")}`;
    },
    async put(key, body, contentType) {
      const headers = { "content-type": contentType };
      const response = await fetch(storage.signedUrl("PUT", key, 60, headers), {
        method: "PUT", headers, body: new Uint8Array(body), signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`storage upload failed: ${response.status}`);
    },
    async delete(key) {
      const response = await fetch(storage.signedUrl("DELETE", key, 60), { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw new Error(`storage delete failed: ${response.status}`);
    },
  };
  return storage;
}
