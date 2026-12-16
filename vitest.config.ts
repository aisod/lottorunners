import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

const unitRun = process.argv.some((arg) => /tests[/\\]unit(?:[/\\]|$)/.test(arg));

export default defineConfig({
  // Integration fixtures must be supplied explicitly through the process environment.
  envDir: false,
  plugins: [tsconfigPaths()],
  test: {
    environment: "happy-dom",
    setupFiles: unitRun ? ["./tests/no-network.ts", "./tests/setup.ts"] : ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 30_000,
    pool: "forks",
  },
});
