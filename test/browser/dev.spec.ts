/**
 * Inks in VitePress's development server, which serves pages as Vite
 * transforms them rather than as built, and renders a page again when a file
 * it uses changes.
 */

import { type ChildProcess, spawn } from "node:child_process";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { prepareSite, repository, writeInk } from "../support/site.ts";

const port = 5174;
const url = `http://localhost:${String(port)}/`;

test.describe("in the development server", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "The server is the subject, not the browser.",
  );

  let root: string;
  let server: ChildProcess | undefined;

  test.beforeAll(async () => {
    root = prepareSite("dev-site");
    const child = spawn(
      process.execPath,
      [
        path.join(repository, "node_modules/vitepress/bin/vitepress.js"),
        "dev",
        root,
        "--port",
        String(port),
        "--strictPort",
      ],
      { cwd: repository, env: { ...process.env, NO_COLOR: "1" } },
    );
    server = child;
    await new Promise<void>((resolve, reject) => {
      let output = "";
      const timer = setTimeout(() => {
        reject(new Error(`The development server did not start:\n${output}`));
      }, 60_000);
      const listen = (data: Buffer) => {
        output += data.toString();
        if (output.includes(url)) {
          clearTimeout(timer);
          resolve();
        }
      };
      child.stdout.on("data", listen);
      child.stderr.on("data", listen);
      child.on("exit", (code) => {
        clearTimeout(timer);
        reject(
          new Error(
            `The development server exited with ${String(code)}:\n${output}`,
          ),
        );
      });
    });
  });

  test.afterAll(() => {
    // Skipped browsers never start it.
    server?.removeAllListeners("exit");
    server?.kill();
  });

  test("shows an ink, and shows it again as it is redrawn", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.goto(url);
    const tower = page.locator("main p img[alt=tower]").first();
    await expect(tower).toHaveAttribute("style", /--inkline-ratio:\s*0\.5/);
    await expect
      .poll(() => tower.evaluate((img) => getComputedStyle(img).maskImage))
      .toMatch(/^url\(.*\/tower\.png"?\)$/);

    // Redrawn twice as wide, as Inkline saves it over the old file.
    writeInk(root, "inks/tower.ink.png", {
      width: 192,
      rects: [{ x: 16, y: 48, width: 160, height: 96 }],
    });
    await expect(tower).toHaveAttribute("style", /--inkline-ratio:\s*1\b/, {
      timeout: 30_000,
    });
    const box = await tower.boundingBox();
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(1, 1);
    expect(requests.filter((request) => /\.ink\./i.test(request))).toEqual([]);
  });
});
