import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Assets bypass Next.js. Reuse its built header rules for both assets and redirects.
const { headers } = JSON.parse(readFileSync(".next/routes-manifest.json", "utf8"));
const common = Object.fromEntries(
  headers.find(rule => rule.source === "/(.*)").headers.map(({key, value}) => [key, value])
);
common["Strict-Transport-Security"] = "max-age=63072000";
writeFileSync(".open-next/common-headers.json", JSON.stringify(common));
const assets = ".open-next/assets";
const buildId = readFileSync(".next/BUILD_ID", "utf8").trim();
const texts = readdirSync(assets).filter(name => name.endsWith(".txt"));
const rules = [
  "/*",
  ...Object.entries(common).map(([key, value]) => "  " + key + ": " + value),
  "  Access-Control-Allow-Origin: *",
  "/_next/static/*",
  "  Cache-Control: public,max-age=31536000,immutable",
  "/_next/static/css/*",
  "  Content-Type: text/css; charset=utf-8",
  "/_next/static/chunks/*",
  "  Content-Type: application/javascript; charset=utf-8",
  "/_next/static/" + buildId + "/*",
  "  Content-Type: application/javascript; charset=utf-8",
  ...texts.flatMap(name => ["/" + name, "  Content-Type: text/plain; charset=utf-8"]),
  ""
];
writeFileSync(assets + "/_headers", rules.join("\n"));
// Match the Linux production checkout even when Git uses Windows line endings.
for (const file of texts) {
  const path = assets + "/" + file;
  writeFileSync(path, readFileSync(path, "utf8").replaceAll("\r\n", "\n"));
}
