import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
    setupFiles: ["./tests/setupEnv.js"],
    globalSetup: ["./tests/globalSetup.js"],
  },
});
