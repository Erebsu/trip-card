/**
 * Removes metadata segments (EXIF incl. GPS location, XMP, Photoshop/IPTC,
 * comments) from a JPEG without re-encoding it. Image data is untouched.
 * Returns null when the bytes are not a well-formed JPEG.
 *
 * Used as a fallback when the browser can't re-draw the photo on a canvas
 * (which drops all metadata by itself).
 */
export function stripJpegMetadata(input: Uint8Array): Uint8Array | null {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) return null;

  const out: Uint8Array[] = [input.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= input.length) {
    if (input[i] !== 0xff) return null;
    const marker = input[i + 1];
    // Start of scan: the rest is compressed image data, keep it as-is.
    if (marker === 0xda) {
      out.push(input.subarray(i));
      return concat(out);
    }
    const len = (input[i + 2] << 8) | input[i + 3];
    if (len < 2 || i + 2 + len > input.length) return null;
    const segment = input.subarray(i, i + 2 + len);
    // APP1 (EXIF / XMP), APP13 (Photoshop / IPTC), COM (comment).
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!drop) out.push(segment);
    i += 2 + len;
  }
  return null;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const buf = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    buf.set(p, at);
    at += p.length;
  }
  return buf;
}
