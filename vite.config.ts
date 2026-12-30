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
  test: { include: ["tests/unit/**/*.test.ts"] },
}));
