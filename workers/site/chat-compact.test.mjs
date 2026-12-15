/* Chat: header gọn theo chiều cao my-safe (15/12/2026). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bot = readFileSync(new URL("../../js/bot.js", import.meta.url), "utf8");

test("chat: my-safe cao 399 thì gọn, 400 thì header thường, không trễ", () => {
  const m = bot.match(/const CHAT_COMPACT_MYSAFE_H = (\d+);/);
  assert.ok(m);
  const limit = Number(m[1]);
  assert.equal(limit, 400);
  assert.match(bot, /const safeH = Math\.round\(Number\(safeBox\(\)\.height\) \|\| 0\);/);
  assert.match(bot, /const wantCompact = safeH < CHAT_COMPACT_MYSAFE_H;/);
  const want = (h) => Math.round(h) < limit;
  assert.equal(want(399), true);
  assert.equal(want(400), false);
  assert.equal(want(399.4), true);
  assert.equal(want(399.6), false);
  assert.doesNotMatch(bot, /CHAT_COMPACT_HYST|CHAT_COMPACT_MIN_LOG/);
});

test("chat: dùng my-safe của trang, giống dòng đỏ admin", () => {
  assert.match(bot, /window\.mySafeViewportBox/);
  const admin = readFileSync(new URL("../../js/admin.js", import.meta.url), "utf8");
  assert.match(admin, /window\.mySafeViewportBox/);
});
