import sharp from "sharp";

const MAX_PIXELS = 40_000_000;

// A small server: keep no decoded images around, and work on one thread.
sharp.cache(false);
sharp.concurrency(1);

/**
 * Decodes and re-encodes. Re-encoding drops EXIF, including GPS location.
 * Throws on anything that is not a single, well-formed JPEG, PNG or WebP image.
 */
export async function processImage(input: Buffer) {
  const open = () => sharp(input, { limitInputPixels: MAX_PIXELS, failOn: "warning" });
  const { format, pages } = await open().metadata();
  if (!["jpeg", "png", "webp"].includes(format ?? "")) throw new Error("unsupported image");
  if ((pages ?? 1) > 1) throw new Error("animated images are not accepted");
  const resize = (side: number) =>
    open().rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 });
  const { data: clean, info } = await resize(2048).toBuffer({ resolveWithObject: true });
  return { clean, thumbnail: await resize(400).toBuffer(), width: info.width, height: info.height };
}

/** The model's input: 224 x 224 raw RGB. */
export async function toPixels(image: Buffer, size = 224): Promise<Buffer> {
  const pixels = await sharp(image)
    .flatten({ background: "#ffffff" })
    .resize(size, size, { fit: "fill" })
    .toColourspace("srgb")
    .raw()
    .toBuffer();
  if (pixels.length !== size * size * 3) throw new Error("expected an RGB image");
  return pixels;
}
