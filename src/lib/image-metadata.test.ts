import { describe, expect, it } from "vitest";
import { stripJpegMetadata } from "./image-metadata";

const seg = (marker: number, payload: number[]) => {
  const len = payload.length + 2;
  return [0xff, marker, len >> 8, len & 0xff, ...payload];
};

describe("stripJpegMetadata", () => {
  it("drops EXIF, XMP-style APP1, IPTC and comments but keeps image segments", () => {
    const jpeg = Uint8Array.from([
      0xff, 0xd8,
      ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00]), // APP0 JFIF (kept)
      ...seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x47, 0x50, 0x53]), // APP1 EXIF with "GPS" (dropped)
      ...seg(0xed, [1, 2, 3]), // APP13 (dropped)
      ...seg(0xfe, [0x68, 0x69]), // COM (dropped)
      ...seg(0xdb, [9, 9, 9]), // DQT (kept)
      0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9, // SOS + data + EOI (kept)
    ]);
    const out = stripJpegMetadata(jpeg)!;
    expect(Array.from(out)).toEqual([
      0xff, 0xd8,
      ...seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0x00]),
      ...seg(0xdb, [9, 9, 9]),
      0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9,
    ]);
  });

  it("rejects non-JPEG or truncated input", () => {
    expect(stripJpegMetadata(Uint8Array.from([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(stripJpegMetadata(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40, 1]))).toBeNull();
  });
});
