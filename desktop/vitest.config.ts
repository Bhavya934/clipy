import { defineConfig } from "vitest/config";

/**
 * Unit tests for the window's pure logic (`src/lib`). A config of its own so
 * the tests do not load vite.config.ts (React, Tailwind, the edition stubs):
 * they need no Tauri, no DOM and no build, and run the same on any OS.
 */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
  },
});
