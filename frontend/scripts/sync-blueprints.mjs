import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configsDir = path.resolve(__dirname, "../../configs");
const outPath = path.resolve(__dirname, "../src/data/blueprints.json");

if (!fs.existsSync(configsDir)) {
  // Outside full-repo checkout (e.g., Vercel single-root build); keep committed snapshot.
  process.exit(0);
}

const files = fs
  .readdirSync(configsDir)
  .filter((name) => name.endsWith(".json") && name !== "schema.json")
  .sort();

const blueprints = [];
for (const file of files) {
  const fullPath = path.join(configsDir, file);
  const raw = fs.readFileSync(fullPath, "utf8");
  const parsed = JSON.parse(raw);
  if (parsed && parsed.is_active !== false) {
    blueprints.push(parsed);
  }
}

blueprints.sort((a, b) => String(a.exam_id).localeCompare(String(b.exam_id)));

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(blueprints, null, 2) + "\n", "utf8");
console.log(`Synced ${blueprints.length} active exam blueprints to ${outPath}`);
