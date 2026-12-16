import { defineConfig } from "vitest/config";

// `npm run coverage` (Phase 10.3): the pure modules must stay well covered.
// Lines/functions/statements >= 90 %; branches >= 80 % (v8 counts every `??`).
const pure = ["precip", "readout", "pressure-trend", "config", "layout"].map((n) => `src/${n}.ts`);
export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      include: pure,
      reporter: ["text-summary", "text"],
      thresholds: Object.fromEntries(pure.map((f) =>
        [f, { lines: 90, functions: 90, statements: 90, branches: 80 }])),
    },
  },
});
