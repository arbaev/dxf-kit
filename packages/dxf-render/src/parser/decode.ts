/**
 * Bytes → text for DXF files.
 *
 * Text DXF up to AutoCAD 2007 (AC1021) is stored in the drawing code page
 * named by $DWGCODEPAGE (e.g. ANSI_1251), not in UTF-8. From AC1021 on it is
 * UTF-8. Reading old files as UTF-8 turns every non-ASCII character into U+FFFD.
 */

/** Only the HEADER section is needed to find $ACADVER / $DWGCODEPAGE. */
const HEADER_SCAN_BYTES = 65536;

/** First DXF version whose text is always UTF-8 (AutoCAD 2007). */
const FIRST_UTF8_VERSION = "AC1021";

const CJK_CODEPAGES: Record<string, string> = {
  "932": "shift_jis",
  "936": "gbk",
  "949": "euc-kr",
  "950": "big5",
};

const ACADVER_RE = /\$ACADVER[ \t]*\r?\n[ \t]*1[ \t]*\r?\n[ \t]*(AC\d{4})/;
const DWGCODEPAGE_RE = /\$DWGCODEPAGE[ \t]*\r?\n[ \t]*3[ \t]*\r?\n[ \t]*([^\r\n]*)/;

/** $DWGCODEPAGE value → WHATWG encoding label, or null when unknown. */
function codepageToEncoding(codepage: string): string | null {
  const ansi = /^ANSI_(\d+)$/i.exec(codepage);
  if (ansi) return CJK_CODEPAGES[ansi[1]] ?? `windows-${ansi[1]}`;
  if (/^DOS866$/i.test(codepage)) return "ibm866";
  return null;
}

/** Legacy code page the file declares, or null when it must be read as UTF-8. */
function legacyEncoding(bytes: Uint8Array): string | null {
  // ASCII-only scan: non-ASCII bytes become U+FFFD and never match the patterns
  const head = new TextDecoder("utf-8").decode(bytes.subarray(0, HEADER_SCAN_BYTES));
  const version = ACADVER_RE.exec(head)?.[1];
  if (version && version >= FIRST_UTF8_VERSION) return null;
  const codepage = DWGCODEPAGE_RE.exec(head)?.[1].trim();
  return codepage ? codepageToEncoding(codepage) : null;
}

/**
 * Decode DXF file bytes to text.
 *
 * - UTF-16 LE/BE and UTF-8 byte order marks are honoured.
 * - DXF older than R2007 (AC1021) is decoded with its $DWGCODEPAGE code page
 *   (ANSI_1251 → windows-1251, ANSI_932 → shift_jis, …), unless the bytes are
 *   valid UTF-8: some exporters label UTF-8 text with a code page.
 * - Everything else, and code pages the runtime does not support, is UTF-8.
 */
export function decodeDxfBuffer(input: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : new Uint8Array(input.buffer, input.byteOffset, input.byteLength);

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder("utf-16be").decode(bytes);
  }

  // A UTF-8 BOM means UTF-8 regardless of the header; TextDecoder strips it
  const hasUtf8Bom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const encoding = hasUtf8Bom ? null : legacyEncoding(bytes);

  if (encoding) {
    try {
      // Fails fast on the first non-UTF-8 byte, so the common case stays cheap
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // Not UTF-8: use the declared code page below
    }
    try {
      return new TextDecoder(encoding).decode(bytes);
    } catch {
      // Code page unknown to this runtime (RangeError): fall back to UTF-8
    }
  }

  return new TextDecoder("utf-8").decode(bytes);
}
