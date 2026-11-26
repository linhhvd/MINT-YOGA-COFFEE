/**
 * Đẩy data/ hiện tại lên KV + R2 (máy bạn, đã wrangler login).
 *
 *   node scripts/migrate-data-to-cf.mjs
 *
 * Chạy từ root repo. Cần wrangler.toml trong workers/github-oauth-exchange.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WORKER = path.join(ROOT, "workers", "github-oauth-exchange");
const DATA = path.join(ROOT, "data");
const BUCKET = "mint-yoga-media";
const NS = "f30415a090b34bba8c61112e0af6171e";

function run(args) {
  const npx = process.platform === "win32" ? "npx.cmd" : "npx";
  const r = spawnSync(npx, ["wrangler", ...args], {
    cwd: WORKER,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: "inherit",
  });
  if (r.status !== 0) {
    throw new Error(`wrangler failed (${args.join(" ")}) exit ${r.status}`);
  }
}

function kvPut(key, filePath) {
  console.log(`KV  ${key} ← ${path.relative(ROOT, filePath)}`);
  run([
    "kv",
    "key",
    "put",
    key,
    "--namespace-id",
    NS,
    "--path",
    filePath,
  ]);
}

function kvPutText(key, text) {
  const tmp = path.join(WORKER, `.migrate-tmp-${key.replace(/\W+/g, "_")}.txt`);
  fs.writeFileSync(tmp, text, "utf8");
  try {
    kvPut(key, tmp);
  } finally {
    fs.unlinkSync(tmp);
  }
}

function r2Put(key, filePath) {
  console.log(`R2  ${key} ← ${path.relative(ROOT, filePath)}`);
  run(["r2", "object", "put", `${BUCKET}/${key}`, "--file", filePath]);
}

function read(p) {
  return fs.readFileSync(p, "utf8");
}

function main() {
  if (!fs.existsSync(WORKER)) {
    throw new Error(`Missing ${WORKER}`);
  }

  kvPut("news/json", path.join(DATA, "thông báo", "thông báo.json"));
  kvPut("schedule/csv", path.join(DATA, "lịch học", "lịch học.csv"));
  kvPut("intro/active", path.join(DATA, "giới thiệu", "_active.txt"));
  kvPut("intro/about", path.join(DATA, "giới thiệu", "về chúng tôi.txt"));
  kvPut("intro/message", path.join(DATA, "giới thiệu", "thông điệp.txt"));
  kvPut("bot/prompt", path.join(DATA, "prompt min bot.txt"));

  const yearsFile = path.join(DATA, "ảnh hoạt động", "_list.txt");
  kvPut("activity/years", yearsFile);
  const years = read(yearsFile)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((y) => /^\d{4}$/.test(y));

  for (const year of years) {
    const ydir = path.join(DATA, "ảnh hoạt động", year);
    const listPath = path.join(ydir, "_list.txt");
    const metaPath = path.join(ydir, "_meta.json");
    if (fs.existsSync(listPath)) kvPut(`activity/${year}/list`, listPath);
    if (fs.existsSync(metaPath)) kvPut(`activity/${year}/meta`, metaPath);
    if (!fs.existsSync(listPath)) continue;
    const names = read(listPath)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const name of names) {
      const fp = path.join(ydir, name);
      if (fs.existsSync(fp)) r2Put(`activity/${year}/${name}`, fp);
    }
  }

  const portrait = path.join(DATA, "giới thiệu", "Cô Thủy Tiên.jpg");
  if (fs.existsSync(portrait)) {
    r2Put("intro/Cô Thủy Tiên.jpg", portrait);
  }

  console.log("\nXong migrate. Kiểm tra:");
  console.log("  curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/news | head");
  console.log("  curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/activity/years");
}

try {
  main();
} catch (error) {
  console.error(error.message || error);
  process.exit(1);
}
