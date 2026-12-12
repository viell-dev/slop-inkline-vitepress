import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/unit/**/*.test.ts", "test/build/**/*.test.ts"],
    globalSetup: ["test/support/global-setup.ts"],
    // A build of the fixture site takes a few seconds, longer on a busy
    // machine; a hang is reported after two minutes.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
