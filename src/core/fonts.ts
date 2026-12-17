/** Bundled UI family; never removed so a missing system font always falls back. */
export const BUNDLED_UI_FONT = 'Plus Jakarta Sans Variable';

const UI_FALLBACKS = `"${BUNDLED_UI_FONT}", -apple-system, BlinkMacSystemFont, sans-serif`;

/**
 * Family names come from fontconfig. Strip characters that could break out of
 * the quoted CSS value; the name itself is passed through untouched.
 */
export function sanitizeFontFamily(family: string): string {
  return family.replace(/["'\\;{}\r\n]/g, '').trim();
}

export function buildUiFontStack(family: string): string {
  const clean = sanitizeFontFamily(family);
  return clean ? `"${clean}", ${UI_FALLBACKS}` : UI_FALLBACKS;
}

export const MIN_UI_FONT_SIZE = 12;
export const MAX_UI_FONT_SIZE = 20;

export function clampUiFontSize(size: number): number {
  if (!Number.isFinite(size)) return 16;
  return Math.min(MAX_UI_FONT_SIZE, Math.max(MIN_UI_FONT_SIZE, Math.round(size)));
}
