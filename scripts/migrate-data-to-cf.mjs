/**
 * Đẩy thư mục `data/` local lên KV + R2 (máy bạn, đã wrangler login).
 * `data/` không còn trong git — cần bản local/backup khi chạy lại migrate.
 *
 *   node scripts/migrate-data-to-cf.mjs
 *
 * Windows: copy sang thư mục tạm tên ASCII (tránh lỗi cắt path `thông báo`).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const WORKER = path.join(ROOT, "workers", "github-oauth-exchange");
const DATA = path.join(ROOT, "data");
const BUCKET = "mint-yoga-media";
const NS = "f30415a090b34bba8c61112e0af6171e";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "mint-cf-migrate-"));
let tmpN = 0;

function nextTmp(ext) {
  tmpN += 1;
  return path.join(TMP, `f${tmpN}${ext}`);
}

function copyToAsciiTemp(filePath) {
  const ext = path.extname(filePath) || ".bin";
  const dest = nextTmp(ext);
  fs.copyFileSync(filePath, dest);
  return dest;
}

function runWrangler(args) {
  const isWin = process.platform === "win32";
  const cmd = isWin ? "npx.cmd" : "npx";
  /* shell:false — key R2 có khoảng trắng (essays/001/01 Cân bằng….txt); shell Win tách argv. */
  const r = spawnSync(cmd, ["wrangler", ...args], {
    cwd: WORKER,
    encoding: "utf8",
    shell: false,
    windowsHide: true,
  });
  if (r.status !== 0) {
    const err = (r.stderr || r.stdout || "").trim() || `exit ${r.status}`;
    throw new Error(`wrangler ${args.join(" ")}\n${err}`);
  }
  if (r.stdout && r.stdout.trim()) process.stdout.write(r.stdout);
  if (r.stderr && r.stderr.trim()) process.stderr.write(r.stderr);
}

function kvPutFile(key, filePath) {
  const safe = copyToAsciiTemp(filePath);
  console.log(`KV  ${key} ← ${path.relative(ROOT, filePath)}`);
  runWrangler([
    "kv",
    "key",
    "put",
    key,
    "--namespace-id",
    NS,
    "--path",
    safe,
    "--remote",
  ]);
}

function r2PutFile(key, filePath) {
  const safe = copyToAsciiTemp(filePath);
  console.log(`R2  ${key} ← ${path.relative(ROOT, filePath)}`);
  runWrangler([
    "r2",
    "object",
    "put",
    `${BUCKET}/${key}`,
    "--file",
    safe,
    "--remote",
  ]);
}

function read(p) {
  return fs.readFileSync(p, "utf8");
}

function main() {
  if (!fs.existsSync(WORKER)) throw new Error(`Missing ${WORKER}`);
  console.log(`Temp: ${TMP}`);

  kvPutFile("news/json", path.join(DATA, "thông báo", "thông báo.json"));
  kvPutFile("schedule/csv", path.join(DATA, "lịch học", "lịch học.csv"));
  kvPutFile("intro/active", path.join(DATA, "giới thiệu", "_active.txt"));
  kvPutFile("intro/about", path.join(DATA, "giới thiệu", "về chúng tôi.txt"));
  kvPutFile("intro/message", path.join(DATA, "giới thiệu", "thông điệp.txt"));
  kvPutFile("bot/prompt", path.join(DATA, "prompt min bot.txt"));

  const yearsFile = path.join(DATA, "ảnh hoạt động", "_list.txt");
  kvPutFile("activity/years", yearsFile);
  const years = read(yearsFile)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((y) => /^\d{4}$/.test(y));

  for (const year of years) {
    const ydir = path.join(DATA, "ảnh hoạt động", year);
    const listPath = path.join(ydir, "_list.txt");
    const metaPath = path.join(ydir, "_meta.json");
    if (fs.existsSync(listPath)) kvPutFile(`activity/${year}/list`, listPath);
    if (fs.existsSync(metaPath)) kvPutFile(`activity/${year}/meta`, metaPath);
    if (!fs.existsSync(listPath)) continue;
    const names = read(listPath)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const name of names) {
      const fp = path.join(ydir, name);
      if (fs.existsSync(fp)) r2PutFile(`activity/${year}/${name}`, fp);
    }
  }

  /* R2 key ASCII — CLI Win cắt khoảng trắng trong `Cô Thủy Tiên.jpg`. */
  const portrait = path.join(DATA, "giới thiệu", "Cô Thủy Tiên.jpg");
  if (fs.existsSync(portrait)) r2PutFile("intro/portrait.jpg", portrait);

  const essayDir = path.join(DATA, "bài viết");
  const csvPath = path.join(essayDir, "_list.csv");
  if (fs.existsSync(csvPath)) {
    function isEssayAssetName(name) {
      return /\.(txt|jpe?g|png|gif|webp|mp4)$/i.test(String(name || "").trim());
    }
  const lines = read(csvPath)
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = lines
    .map((line) => {
      const parts = line.split(";").map((p) => p.trim());
      if (parts.length < 3) return null;
      const files = [];
      while (parts.length && isEssayAssetName(parts[parts.length - 1])) {
        files.unshift(parts.pop());
      }
      if (!files.length || parts.length < 2) return null;
      const dateRaw = parts.pop();
      const title = parts.join(";").trim();
      return { title, date: dateRaw, files };
    })
    .filter(Boolean);
  const n = rows.length;
  const ids = [];
  for (let i = 0; i < n; i += 1) {
    const id = String(i + 1).padStart(3, "0");
    ids.unshift(id);
    const row = rows[i];
    const meta = JSON.stringify({ title: row.title, date: row.date, parts: row.files }, null, 2);
    const metaTmp = nextTmp(".json");
    fs.writeFileSync(metaTmp, `${meta}\n`, "utf8");
    runWrangler([
      "r2",
      "object",
      "put",
      `${BUCKET}/essays/${id}/_meta.json`,
      "--file",
      metaTmp,
      "--content-type",
      "application/json",
      "--remote",
    ]);
    for (const name of row.files) {
      const fp = path.join(essayDir, name);
      if (fs.existsSync(fp)) r2PutFile(`essays/${id}/${name}`, fp);
    }
    console.log(`ESSAY ${id} ← ${row.title}`);
  }
  const index = JSON.stringify({ nextId: n + 1, ids }, null, 2);
  const indexTmp = nextTmp(".json");
  fs.writeFileSync(indexTmp, `${index}\n`, "utf8");
  runWrangler([
    "r2",
    "object",
    "put",
    `${BUCKET}/essays/_index.json`,
    "--file",
    indexTmp,
    "--content-type",
    "application/json",
    "--remote",
  ]);
  kvPutFile("essays/index", indexTmp);
  }

  console.log("\nXong migrate. Kiểm tra:");
  console.log("  curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/activity/years");
  console.log("  curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/news");
  console.log(
    "  curl -sI https://mint-oauth-exchange.linh-hvd.workers.dev/api/media/intro/portrait.jpg"
  );
  console.log("  curl -s https://mint-oauth-exchange.linh-hvd.workers.dev/api/essays/index");
}

try {
  main();
} catch (error) {
  console.error(error.message || error);
  process.exit(1);
} finally {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch (error) {
    /* ignore */
  }
}
