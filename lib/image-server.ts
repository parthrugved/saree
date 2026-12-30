import sharp from "sharp";

const MAX_DIMENSION = 1200;
const WEBP_QUALITY = 80;
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

export interface ParsedDataUrl {
  mimeType: string;
  buffer: Buffer;
}

/**
 * Parses a base64 image data URI into its MIME type and raw binary buffer.
 */
export function parseImageDataUrl(raw: string): ParsedDataUrl | null {
  const match = raw.match(
    /^data:(image\/(?:png|jpeg|jpg|webp|gif|bmp|avif));base64,(.+)$/i
  );
  if (!match) return null;

  const mimeType = match[1].toLowerCase() === "image/jpg"
    ? "image/jpeg"
    : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) return null;

  return { mimeType, buffer };
}

/**
 * Converts a base64 image data URI into an optimized WebP data URI server-side.
 * Matches the quality target (80) from public/convert_to_webp.py while ensuring
 * dimensions stay bounded for fast page loads.
 */
export async function convertDataUrlToWebp(
  rawDataUrl: string,
  options?: { maxDimension?: number; quality?: number }
): Promise<string> {
  const parsed = parseImageDataUrl(rawDataUrl);
  if (!parsed) {
    throw new Error("Invalid image data URI");
  }

  if (parsed.buffer.length > MAX_INPUT_BYTES) {
    throw new Error("Image file is too large (max 8 MB)");
  }

  const maxDimension = options?.maxDimension ?? MAX_DIMENSION;
  const quality = options?.quality ?? WEBP_QUALITY;

  const webpBuffer = await sharp(parsed.buffer)
    .rotate()
    .resize({
      width: maxDimension,
      height: maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 4 })
    .toBuffer();

  return `data:image/webp;base64,${webpBuffer.toString("base64")}`;
}

/**
 * Encodes an image buffer into a smaller WebP thumbnail buffer.
 */
export async function createWebpThumbnail(
  input: Buffer,
  width = 560,
  quality = 75
): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({
      width,
      withoutEnlargement: true,
    })
    .webp({ quality, effort: 3 })
    .toBuffer();
}
