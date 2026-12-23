const UNICODE_ESCAPE_RE = /\\U\+([0-9A-Fa-f]{4})/g;

/**
 * Expand `\U+XXXX` escapes into characters.
 *
 * DXF older than R2007 (AC1021) stores characters outside the drawing code page
 * this way — in text values and in names (layers, blocks, styles, linetypes).
 * Returns the same string when there is nothing to expand.
 */
export const decodeUnicodeEscapes = (s: string): string =>
  s.indexOf("\\U+") < 0
    ? s
    : s.replace(UNICODE_ESCAPE_RE, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
