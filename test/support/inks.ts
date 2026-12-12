/**
 * Synthetic inks, written as Inkline writes them: an 8-bit RGBA PNG, 192
 * pixels high, every pixel `#7e7e7e`, the ink in the alpha channel alone, with
 * the record in an `inKL` chunk right after `IHDR`, and readings and
 * translations in text chunks. The pixels are filled rectangles, so a test can
 * say where the ink is without decoding the copy.
 */

import { crc32, deflateSync, inflateSync } from "node:zlib";

/** A rectangle of ink, in pixels, from its top left corner. */
export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface InkSpec {
  readonly width: number;
  readonly height?: number;
  /** Where the ink is; the rest of the image is transparent. */
  readonly rects: readonly Rect[];
  readonly reading?: string;
  readonly translation?: string;
  /** Chunks to add before `IEND`, as type and data. */
  readonly extra?: readonly (readonly [string, Uint8Array])[];
}

const signature = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

/** Builds one PNG chunk: length, type, data, and CRC. */
export function chunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = new TextEncoder().encode(type);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typeBytes, 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function header(width: number, height: number): Uint8Array {
  const data = new Uint8Array(13);
  const view = new DataView(data.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  data.set([8, 6, 0, 0, 0], 8);
  return data;
}

function pixels(spec: InkSpec, height: number): Uint8Array {
  const row = 1 + spec.width * 4;
  const raw = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < spec.width; x++) {
      const at = y * row + 1 + x * 4;
      const inside = spec.rects.some(
        (r) => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height,
      );
      raw.set([0x7e, 0x7e, 0x7e, inside ? 255 : 0], at);
    }
  }
  return deflateSync(raw);
}

function record(spec: InkSpec): Uint8Array {
  const strokes = spec.rects.map((r) => ({
    tool: "pen",
    kind: "polygon",
    size: 16,
    points: [r.x, r.y, r.x + r.width, r.y, r.x + r.width, r.y + r.height].map(
      (n) => n * 16,
    ),
  }));
  const text = deflateSync(Buffer.from(JSON.stringify({ strokes }), "utf8"));
  const data = new Uint8Array(4 + text.length);
  new DataView(data.buffer).setUint32(0, 1);
  data.set(text, 4);
  return data;
}

/** An international text chunk, uncompressed, with no language tag. */
export function itxt(keyword: string, text: string): Uint8Array {
  return concat([
    new TextEncoder().encode(keyword),
    Uint8Array.of(0, 0, 0, 0, 0),
    new TextEncoder().encode(text),
  ]);
}

/** Writes a synthetic ink as Inkline would. */
export function makeInk(spec: InkSpec): Uint8Array {
  const height = spec.height ?? 192;
  const parts = [
    signature,
    chunk("IHDR", header(spec.width, height)),
    chunk("inKL", record(spec)),
    chunk("IDAT", pixels(spec, height)),
  ];
  if (spec.reading !== undefined) {
    parts.push(chunk("iTXt", itxt("Inkline reading", spec.reading)));
  }
  if (spec.translation !== undefined) {
    parts.push(chunk("iTXt", itxt("Inkline translation", spec.translation)));
  }
  for (const [type, data] of spec.extra ?? []) {
    parts.push(chunk(type, data));
  }
  parts.push(chunk("IEND", new Uint8Array()));
  return concat(parts);
}

/** The types of a PNG's chunks, in order. */
export function chunkTypes(png: Uint8Array): string[] {
  const types: string[] = [];
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  for (let offset = 8; offset + 8 <= png.length;) {
    const length = view.getUint32(offset);
    types.push(new TextDecoder().decode(png.subarray(offset + 4, offset + 8)));
    offset += 12 + length;
  }
  return types;
}

/** A PNG's pixels, as the bytes of its decompressed image data. */
export function imageData(png: Uint8Array): Uint8Array {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const parts: Uint8Array[] = [];
  for (let offset = 8; offset + 8 <= png.length;) {
    const length = view.getUint32(offset);
    const type = new TextDecoder().decode(png.subarray(offset + 4, offset + 8));
    if (type === "IDAT") {
      parts.push(png.subarray(offset + 8, offset + 8 + length));
    }
    offset += 12 + length;
  }
  return inflateSync(concat(parts));
}
