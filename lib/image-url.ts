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
