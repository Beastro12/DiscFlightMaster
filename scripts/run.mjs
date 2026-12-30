// Runs a TypeScript script that uses the engine: node scripts/run.mjs scripts/sweep.ts
import { resolve } from "node:path";
import { runnerImport } from "vite";
await runnerImport(resolve(process.argv[2]), { configFile: false, logLevel: "error" });
