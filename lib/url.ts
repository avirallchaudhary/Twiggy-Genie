/**
 * Validates a post-login redirect target so only safe internal relative paths
 * beginning with a single "/" are allowed.
 */
export function getSafeRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/account"
): string {
  if (!rawNext) return fallback;

  const trimmed = rawNext.trim();
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://twiggy.local");
    if (parsed.origin !== "https://twiggy.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
