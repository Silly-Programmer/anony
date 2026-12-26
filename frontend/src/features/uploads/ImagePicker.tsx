"use client";

import { useEffect, useState } from "react";
import { apiGet, apiSend, errorText } from "@/shared/api-client";

/** Shows nothing while uploads are switched off on the server. */
export function ImagePicker() {
  const [maxBytes, setMaxBytes] = useState(0);
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => void apiGet<{ max_bytes: number }>("/v1/uploads/config").then((c) => setMaxBytes(c.max_bytes), () => {}), []);
  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  async function send(file: File) {
    if (file.size > maxBytes) return setMessage("That image is too large.");
    setPreview(URL.createObjectURL(file));
    setMessage("Uploading…");
    try {
      const { id, upload_url } = await apiSend<{ id: string; upload_url: string }>("POST", "/v1/uploads", { content_type: file.type, size: file.size });
      const put = await fetch(upload_url, { method: "PUT", body: file, headers: { "content-type": file.type } });
      if (!put.ok) throw new Error("upload failed");
      await apiSend("POST", `/v1/uploads/${id}/complete`);
      setMessage("Uploaded privately. It stays hidden until it has been reviewed.");
    } catch (error) {
      setMessage(errorText(error));
    }
  }

  if (!maxBytes) return null;
  return (
    <div className="card py-3 text-sm">
      <label className="button-quiet inline-flex items-center">
        Add an image
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
          onChange={(event) => { const file = event.target.files?.[0]; if (file) void send(file); event.target.value = ""; }} />
      </label>
      {preview && <img src={preview} alt="Your selected image" className="mt-3 max-h-48 rounded-md" />}
      {message && <p role="status" className="mt-2 text-muted">{message}</p>}
    </div>
  );
}
