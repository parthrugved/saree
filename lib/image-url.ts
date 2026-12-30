/**
 * Sentinel returned by MongoDB projections when a product's first image is an
 * inline base64 data URI, avoiding sending megabytes of image data in HTML/RSC.
 */
export const PRODUCT_DATA_IMAGE_MARKER = "__DATA_IMAGE__";

/**
 * Returns a Next/Image-safe image URL, normalizing local relative paths
 * and falling back cleanly when a stored image URL is empty or malformed.
 */
export function getSafeImageSrc(
  raw: string | undefined | null,
  fallbackSeed: string
): string {
  const fallback = `https://picsum.photos/seed/saree${fallbackSeed}/600/800`;
  if (!raw || typeof raw !== "string") {
    return fallback;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return fallback;
  }

  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    try {
      new URL(trimmed);
      return trimmed;
    } catch {
      return fallback;
    }
  }

  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)) {
    return fallback;
  }

  let normalized = trimmed.replace(/^\/public/, "");
  if (!normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }
  return normalized.replace(/ /g, "%20");
}

/**
 * Converts a stored product image (either inline data URI, sentinel marker,
 * or URL/path) into a fast, cacheable URL.
 */
export function getProductImageSrc(
  productId: string,
  raw: string | undefined | null,
  options?: {
    version?: string | number | Date | null;
    size?: "thumb" | "full";
  }
): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";

  if (
    trimmed === PRODUCT_DATA_IMAGE_MARKER ||
    trimmed.startsWith("data:image/")
  ) {
    const params = new URLSearchParams();
    if (options?.version) {
      const ts =
        options.version instanceof Date
          ? options.version.getTime()
          : typeof options.version === "number"
            ? options.version
            : Date.parse(options.version);
      if (Number.isFinite(ts) && ts > 0) {
        params.set("v", String(Math.floor(ts)));
      }
    }
    if (options?.size === "thumb") {
      params.set("size", "thumb");
    }
    const query = params.toString();
    const base = `/api/products/${encodeURIComponent(productId)}/image`;
    return query ? `${base}?${query}` : base;
  }

  return getSafeImageSrc(raw, productId);
}

/**
 * Returns true if the value points to this app's own product image API route,
 * preventing accidental self-referential overwrites when updating products.
 */
export function isSelfImageApiUrl(value: string): boolean {
  return /^\/api\/products\/[^/]+\/image(?:\?.*)?$/i.test(value.trim());
}
