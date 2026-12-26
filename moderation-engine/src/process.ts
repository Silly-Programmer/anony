import sharp from "sharp";

/** Decodes and re-encodes. Re-encoding drops EXIF, including GPS location. Throws on anything unsafe. */
export async function processImage(input: Buffer): Promise<{ clean: Buffer; thumbnail: Buffer }> {
  const open = () => sharp(input, { limitInputPixels: 40_000_000, failOn: "warning" });
  const { format } = await open().metadata();
  if (!["jpeg", "png", "webp"].includes(format ?? "")) throw new Error("unsupported image");
  const resize = (side: number) =>
    open().rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  return { clean: await resize(2048), thumbnail: await resize(400) };
}
