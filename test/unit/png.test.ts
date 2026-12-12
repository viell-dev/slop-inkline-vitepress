import { describe, expect, test } from "vitest";
import { PngError, stripInk } from "../../src/png.ts";
import {
  chunk,
  chunkTypes,
  imageData,
  itxt,
  makeInk,
} from "../support/inks.ts";

const ink = makeInk({
  width: 288,
  rects: [{ x: 16, y: 32, width: 64, height: 112 }],
  reading: "TA",
  translation: "tower\ngate",
  extra: [
    ["tEXt", new TextEncoder().encode("Comment\0a private remark")],
    ["zTXt", new TextEncoder().encode("Author\0\0x")],
    ["tIME", new Uint8Array(7)],
    ["eXIf", new Uint8Array(8)],
    ["pHYs", new Uint8Array(9)],
  ],
});

describe("stripInk", () => {
  test("keeps the picture and drops the record and every text chunk", () => {
    const copy = stripInk(ink);
    expect(chunkTypes(copy.png)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(imageData(copy.png)).toEqual(imageData(ink));
    const text = new TextDecoder("latin1").decode(copy.png);
    for (const leak of ["inKL", "Inkline", "tower", "private remark"]) {
      expect(text).not.toContain(leak);
    }
  });

  test("reads the picture's size from its header", () => {
    expect(stripInk(ink)).toMatchObject({ width: 288, height: 192 });
  });

  test("keeps the chunks that say how the picture shows", () => {
    const kept = ["PLTE", "tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB"];
    const file = makeInk({
      width: 8,
      rects: [],
      extra: [
        ...kept.map((type) => [type, Uint8Array.of(1)] as const),
        ["cICP", Uint8Array.of(1, 13, 0, 1)],
        ["mDCV", new Uint8Array(24)],
        ["cLLI", new Uint8Array(8)],
      ],
    });
    expect(chunkTypes(stripInk(file).png)).toEqual([
      "IHDR",
      "IDAT",
      ...kept,
      "cICP",
      "mDCV",
      "cLLI",
      "IEND",
    ]);
  });

  test("drops an animation's chunks, leaving its still image", () => {
    const file = makeInk({
      width: 8,
      rects: [],
      extra: [
        ["acTL", new Uint8Array(8)],
        ["fcTL", new Uint8Array(26)],
        ["fdAT", new Uint8Array(8)],
      ],
    });
    expect(chunkTypes(stripInk(file).png)).toEqual(["IHDR", "IDAT", "IEND"]);
  });

  test("copies each kept chunk byte for byte", () => {
    const copy = stripInk(ink).png;
    const header = ink.subarray(8, 8 + 25);
    expect(copy.subarray(8, 8 + 25)).toEqual(header);
    expect(copy.subarray(-12)).toEqual(ink.subarray(-12));
  });

  test("drops anything after the end chunk", () => {
    const file = new Uint8Array([...ink, ...itxt("Inkline reading", "TA")]);
    expect(stripInk(file).png).toEqual(stripInk(ink).png);
  });

  test.each([
    ["is not a PNG", new TextEncoder().encode("GIF89a, not a PNG at all")],
    ["is cut short", ink.subarray(0, ink.length - 20)],
    ["has no end", ink.subarray(0, ink.length - 12)],
    [
      "does not start with a header",
      new Uint8Array([
        ...ink.subarray(0, 8),
        ...chunk("IEND", new Uint8Array()),
      ]),
    ],
    [
      "has a critical chunk of another kind",
      new Uint8Array([
        ...ink.subarray(0, 33),
        ...chunk("ABCD", new Uint8Array(4)),
        ...ink.subarray(33),
      ]),
    ],
    [
      "has an invalid chunk type",
      new Uint8Array([
        ...ink.subarray(0, 33),
        ...chunk("a1c!", new Uint8Array(4)),
        ...ink.subarray(33),
      ]),
    ],
  ])("refuses a file that %s", (_, file) => {
    expect(() => stripInk(file)).toThrow(PngError);
  });
});
