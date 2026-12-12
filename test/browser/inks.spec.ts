/**
 * Inks in the built fixture site, as a browser shows them: where each sits in
 * the line, and the colour of its pixels on the screen, which only a
 * screenshot can give for an image drawn through a CSS mask.
 *
 * Each ink of the fixture is a filled rectangle that ends on row 144, its
 * baseline, and is transparent above row 48. So a pixel in the middle of the
 * rectangle shows the ink's colour, and one in the top corner shows what is
 * behind the ink.
 */

import { expect, type Locator, type Page, test } from "@playwright/test";

type Rgb = readonly [number, number, number];

interface Measured {
  /** The ink's box, in CSS pixels. */
  readonly box: { x: number; y: number; width: number; height: number };
  readonly fontSize: number;
  /** The colour of the text around the ink, composited on the background. */
  readonly text: Rgb;
  /** The colour inside the ink, and in its transparent corner. */
  readonly ink: Rgb;
  readonly corner: Rgb;
}

/** Reads pixels of the page as the screen shows them, through the browser's own PNG decoder. */
async function pixels(
  page: Page,
  points: readonly (readonly [number, number])[],
): Promise<Rgb[]> {
  const shot = await page.screenshot({ fullPage: false });
  return page.evaluate(
    async ({ png, points }) => {
      const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
      const bitmap = await createImageBitmap(
        new Blob([bytes], { type: "image/png" }),
      );
      // Not an OffscreenCanvas, which Playwright's WebKit on Windows lacks.
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (context === null) {
        throw new Error("no 2D context");
      }
      context.drawImage(bitmap, 0, 0);
      const scale = window.devicePixelRatio;
      return points.map(([x, y]) => {
        const data = context.getImageData(
          Math.floor(x * scale),
          Math.floor(y * scale),
          1,
          1,
        ).data;
        return [data[0] ?? 0, data[1] ?? 0, data[2] ?? 0] as const;
      });
    },
    { png: shot.toString("base64"), points },
  );
}

/** Measures an ink, given where its rectangle is in the image, in image pixels. */
async function measure(
  page: Page,
  ink: Locator,
  inside: readonly [number, number],
): Promise<Measured> {
  await ink.scrollIntoViewIfNeeded();
  await expect(ink).toBeVisible();
  // The image's own pixels and its mask load separately.
  await page.waitForLoadState("networkidle");
  const facts = await ink.evaluate((img: HTMLImageElement) => {
    const style = getComputedStyle(img);
    const rect = img.getBoundingClientRect();
    return {
      box: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      fontSize: parseFloat(style.fontSize),
      color: style.color,
      ratio: parseFloat(style.getPropertyValue("--inkline-ratio")),
      complete: img.complete && img.naturalWidth > 0,
    };
  });
  expect(facts.complete).toBe(true);
  const { box } = facts;
  // The mask is as wide as the box, or as the ink at the line's height if
  // the box is narrower, and three quarters of the way down what is left.
  const maskWidth = Math.min(box.width, box.height * facts.ratio);
  const maskHeight = maskWidth / facts.ratio;
  const scale = maskHeight / 192;
  const top = box.y + (box.height - maskHeight) * 0.75;
  const points = [
    [box.x + inside[0] * scale, top + inside[1] * scale],
    [box.x + 2, box.y + 2],
  ] as const;
  // WebKit paints a mask some frames after its file has loaded. Until it
  // does, the ink's box shows only what is behind it. Wait for the two
  // points to differ, for at most five seconds, then judge what they show.
  let [ink_, corner] = await pixels(page, points);
  for (let tries = 0; tries < 50 && same(ink_, corner); tries++) {
    await page.waitForTimeout(100);
    [ink_, corner] = await pixels(page, points);
  }
  const text = composite(parseColor(facts.color), corner ?? [0, 0, 0]);
  return {
    box,
    fontSize: facts.fontSize,
    text,
    ink: ink_ ?? [0, 0, 0],
    corner: corner ?? [0, 0, 0],
  };
}

function same(a: Rgb | undefined, b: Rgb | undefined): boolean {
  return a !== undefined && b !== undefined && a.every((c, i) => c === b[i]);
}

function parseColor(css: string): { rgb: Rgb; alpha: number } {
  const numbers = (css.match(/[\d.]+/g) ?? []).map(Number);
  const [r = 0, g = 0, b = 0, alpha = 1] = numbers;
  return { rgb: [r, g, b], alpha };
}

function composite(color: { rgb: Rgb; alpha: number }, background: Rgb): Rgb {
  return color.rgb.map((c, i) =>
    Math.round(c * color.alpha + (background[i] ?? 0) * (1 - color.alpha)),
  ) as unknown as Rgb;
}

function expectColor(actual: Rgb, expected: Rgb, what: string): void {
  for (let i = 0; i < 3; i++) {
    expect(
      Math.abs((actual[i] ?? 0) - (expected[i] ?? 0)),
      `${what}: ${actual.join()} against ${expected.join()}`,
    ).toBeLessThanOrEqual(3);
  }
}

function expectDifferent(a: Rgb, b: Rgb, what: string): void {
  const distance = Math.max(...a.map((c, i) => Math.abs(c - (b[i] ?? 0))));
  expect(distance, `${what}: ${a.join()} against ${b.join()}`).toBeGreaterThan(
    40,
  );
}

/** The bottom of a zero-sized inline block, which lies on the text's baseline. */
async function baseline(probe: Locator): Promise<number> {
  return probe.evaluate((element) => element.getBoundingClientRect().bottom);
}

const tower = [48, 96] as const;

test.describe("an ink in a page", () => {
  test("sits on the text's baseline, as tall as a line, with no space around it", async ({
    page,
  }) => {
    await page.goto("./");
    const ink = page.locator("main p img[alt=tower]").first();
    const measured = await measure(page, ink, tower);
    expect(measured.box.height).toBeCloseTo(1.5 * measured.fontSize, 0);
    expect(measured.box.width).toBeCloseTo(0.5 * measured.box.height, 0);
    const line = await baseline(page.locator("#tower-probe"));
    expect(measured.box.y + measured.box.height - line).toBeCloseTo(
      0.375 * measured.fontSize,
      0,
    );
    const margins = await ink.evaluate((img) => getComputedStyle(img).margin);
    expect(margins).toBe("0px");
  });

  test("shows only its ink, in the text's colour", async ({ page }) => {
    await page.goto("./");
    const measured = await measure(
      page,
      page.locator("main p img[alt=tower]").first(),
      tower,
    );
    expectColor(measured.ink, measured.text, "the ink");
    expectDifferent(measured.corner, measured.text, "the transparent corner");
  });

  for (const [where, selector] of [
    ["a heading", "main h2 img"],
    ["a quote", "main blockquote img"],
    ["a link", "main a img"],
    ["a table", "main table img"],
    ["a tip box", "main .custom-block.tip img"],
  ] as const) {
    test(`takes the text's colour in ${where}`, async ({ page }) => {
      await page.goto("./");
      const measured = await measure(
        page,
        page.locator(selector).first(),
        tower,
      );
      expectColor(measured.ink, measured.text, `the ink in ${where}`);
      expectDifferent(measured.corner, measured.text, `the corner in ${where}`);
    });
  }

  test("takes the text's colour in dark mode", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("./");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    const measured = await measure(
      page,
      page.locator("main p img[alt=tower]").first(),
      tower,
    );
    expectColor(measured.ink, measured.text, "the ink");
    expectDifferent(measured.corner, measured.text, "the transparent corner");
  });

  test("in a heading, is named in the outline by a hidden copy of its name", async ({
    page,
  }) => {
    await page.goto("./");
    await expect(page.locator(".VPDocAsideOutline .outline-link")).toHaveText([
      "A heading with tower in it",
    ]);
    await expect(page.locator("main h2 .inkline-alt")).toBeHidden();
    // Firefox puts the image's alternative text into a selection, and the
    // copy must not add it again; the other browsers leave images out.
    const selected = await page.locator("main h2").evaluate((heading) => {
      getSelection()?.selectAllChildren(heading);
      return getSelection()?.toString() ?? "";
    });
    expect(selected.match(/tower/g)?.length ?? 0).toBeLessThanOrEqual(1);
    await page.goto("./guide/second.html");
    await expect(page.locator(".VPDocAsideOutline .outline-link")).toHaveText([
      "Signs {{ka}} and {{unknown sign}}",
    ]);
  });

  test("grows with the text it is in", async ({ page }) => {
    await page.goto("./");
    const measured = await measure(page, page.locator("#large-tower"), tower);
    const paragraph = await page
      .locator("#large-tower")
      .evaluate((img) =>
        parseFloat(getComputedStyle(img.parentElement ?? img).fontSize),
      );
    expect(measured.fontSize).toBeCloseTo(2 * paragraph, 0);
    expect(measured.box.height).toBeCloseTo(1.5 * measured.fontSize, 0);
    const line = await baseline(page.locator("#large-probe"));
    expect(measured.box.y + measured.box.height - line).toBeCloseTo(
      0.375 * measured.fontSize,
      0,
    );
    expectColor(measured.ink, measured.text, "the larger ink");
  });

  test("shrinks evenly to fit a space narrower than it, keeping the baseline", async ({
    page,
  }) => {
    await page.goto("./");
    const wide = page.locator("#wide");
    const measured = await measure(page, wide, [2048, 96]);
    const space = await wide.evaluate(
      (img) => img.closest(".narrow")?.getBoundingClientRect().width ?? 0,
    );
    expect(measured.box.width).toBeLessThanOrEqual(space + 0.5);
    expect(measured.box.height).toBeCloseTo(1.5 * measured.fontSize, 0);
    const line = await baseline(page.locator("#wide-probe"));
    expect(measured.box.y + measured.box.height - line).toBeCloseTo(
      0.375 * measured.fontSize,
      0,
    );
    expectColor(measured.ink, measured.text, "the shrunken ink");
  });

  test("loads its published copy and no ink file", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    expect(requests.filter((url) => /\.ink\./i.test(url))).toEqual([]);
    expect(
      requests.some((url) => /\/assets\/tower\.[\w-]{8}\.png$/.test(url)),
    ).toBe(true);
  });

  test("shows on a page reached through the site's own navigation", async ({
    page,
  }) => {
    await page.goto("./");
    await page.locator("main a", { has: page.locator("img") }).click();
    await expect(page).toHaveURL(/guide\/second/);
    const measured = await measure(page, page.locator("#moon"), [96, 96]);
    expectColor(measured.ink, measured.text, "the moon");
    expectDifferent(measured.corner, measured.text, "the moon's corner");
  });
});

test.describe("in a forced colours mode", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "Only Chromium emulates forced colours.",
  );

  test("an ink keeps the text's colour", async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await page.goto("./");
    const measured = await measure(
      page,
      page.locator("main p img[alt=tower]").first(),
      tower,
    );
    expectColor(measured.ink, measured.text, "the ink");
    expectDifferent(measured.corner, measured.text, "the transparent corner");
  });
});
