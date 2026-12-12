/**
 * Reading an ink's size and making the copy a site publishes.
 *
 * An ink is a PNG. Besides the picture, it holds the strokes it was drawn
 * with, in an `inKL` chunk, and text such as readings and translations, in
 * text chunks; see Inkline's file format specification. A published copy keeps
 * only the chunks that make up the picture and how it shows, so it holds none
 * of that, and copies every chunk it keeps byte for byte, with its CRC.
 */

const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * The chunks a copy keeps: the critical chunks of a still image, transparency,
 * and the chunks that say how to show its colours. A program other than
 * Inkline may have stored the same picture with a palette or with colour
 * information, and the copy must still show it as the original does. Every
 * other ancillary chunk is dropped, among them `inKL`, `tEXt`, `zTXt`,
 * `iTXt`, `eXIf`, `tIME`, and an animation's chunks, which leave the copy the
 * still image a program shows that does not know animation.
 */
const keptChunks = new Set([
  "IHDR",
  "PLTE",
  "IDAT",
  "IEND",
  "tRNS",
  "cHRM",
  "gAMA",
  "iCCP",
  "sBIT",
  "sRGB",
  "cICP",
  "mDCV",
  "cLLI",
]);

/** A file that is not a PNG this module can read. */
export class PngError extends Error {
  override name = "PngError";
}

/** A copy of an ink that holds only its picture, and the picture's size. */
export interface Picture {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
}

interface Chunk {
  readonly type: string;
  /** The whole chunk: length, type, data, and CRC. */
  readonly bytes: Uint8Array;
  readonly data: Uint8Array;
}

function* chunks(file: Uint8Array): Generator<Chunk> {
  if (
    file.length < signature.length ||
    signature.some((byte, i) => file[i] !== byte)
  ) {
    throw new PngError("it is not a PNG file");
  }
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let offset = signature.length;
  while (offset < file.length) {
    if (offset + 12 > file.length) {
      throw new PngError("it ends in the middle of a chunk");
    }
    const length = view.getUint32(offset);
    const typeBytes = file.subarray(offset + 4, offset + 8);
    if (!typeBytes.every(isAsciiLetter)) {
      throw new PngError(
        `it has a chunk with an invalid type at byte ${String(offset)}`,
      );
    }
    const end = offset + 12 + length;
    if (end > file.length) {
      throw new PngError("it ends in the middle of a chunk");
    }
    yield {
      type: String.fromCharCode(...typeBytes),
      bytes: file.subarray(offset, end),
      data: file.subarray(offset + 8, offset + 8 + length),
    };
    offset = end;
  }
}

/**
 * Whether a file is a PNG that holds an ink's record, an `inKL` chunk, before
 * any fault in it.
 */
export function holdsRecord(file: Uint8Array): boolean {
  try {
    for (const chunk of chunks(file)) {
      if (chunk.type === "inKL") {
        return true;
      }
    }
  } catch (error) {
    if (!(error instanceof PngError)) {
      throw error;
    }
  }
  return false;
}

function isAsciiLetter(byte: number): boolean {
  return (byte >= 0x41 && byte <= 0x5a) || (byte >= 0x61 && byte <= 0x7a);
}

/** Whether a chunk type is critical, by PNG's rule for its first letter. */
function isCritical(type: string): boolean {
  return type.charCodeAt(0) < 0x61;
}

/**
 * Makes a copy of a PNG that holds only its picture.
 *
 * @throws {PngError} If the file is not a PNG, is cut short, or has a critical
 *   chunk this module does not know, which it could neither keep knowingly nor
 *   drop without changing the picture.
 */
export function stripInk(file: Uint8Array): Picture {
  const kept: Uint8Array[] = [Uint8Array.from(signature)];
  let size: { width: number; height: number } | undefined;
  let ended = false;
  for (const chunk of chunks(file)) {
    if (size === undefined) {
      if (chunk.type !== "IHDR" || chunk.data.length !== 13) {
        throw new PngError("it does not start with an image header");
      }
      const header = new DataView(
        chunk.data.buffer,
        chunk.data.byteOffset,
        chunk.data.byteLength,
      );
      size = { width: header.getUint32(0), height: header.getUint32(4) };
      if (size.width === 0 || size.height === 0) {
        throw new PngError("its image has no area");
      }
    }
    if (keptChunks.has(chunk.type)) {
      kept.push(chunk.bytes);
    } else if (isCritical(chunk.type)) {
      throw new PngError(
        `it has a critical chunk this plugin does not know, ${chunk.type}`,
      );
    }
    if (chunk.type === "IEND") {
      // Anything after the end is not part of the PNG, and is dropped.
      ended = true;
      break;
    }
  }
  if (size === undefined || !ended) {
    throw new PngError("it has no end chunk");
  }
  const png = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    png.set(part, offset);
    offset += part.length;
  }
  return { png, ...size };
}
