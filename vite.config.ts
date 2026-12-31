import { viteSingleFile } from "vite-plugin-singlefile";
import { defineConfig } from "vitest/config";

// `base: "./"` keeps asset links relative, so the build works on GitHub Pages under any repo name.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [viteSingleFile()] : [],
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  build: {
    outDir: mode === "single" ? "dist-single" : "dist",
    chunkSizeWarningLimit: 900,
  },
  // Some tests fit a disc with hundreds of flights. They check that the answer is right, not how
  // fast it comes: the same test took 4.1 s and 6.0 s on two GitHub machines, and the default is 5 s.
  test: { include: ["tests/unit/**/*.test.ts"], testTimeout: 30_000 },
}));
