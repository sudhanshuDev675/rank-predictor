import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

// Next.js inlines public variables at build time. Keep the preview's runtime
// and build values together without loading anything from the backend.
const { vars } = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
const cli = JSON.parse(readFileSync("node_modules/@opennextjs/cloudflare/package.json", "utf8"));
const proc = spawnSync(process.execPath, [
  "node_modules/@opennextjs/cloudflare/" + cli.bin["opennextjs-cloudflare"], "build",
], { stdio: "inherit", env: { ...process.env, ...vars } });
if (proc.error) throw proc.error;
if (proc.status !== 0) process.exit(proc.status ?? 1);
await import("./cloudflare-headers.mjs");
