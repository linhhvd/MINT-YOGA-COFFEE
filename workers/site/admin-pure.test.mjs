import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

/* Hàm thuần phía client (js/admin-pure.js) — sửa lỗi loại 1, 14/12/2026. */
const require = createRequire(import.meta.url);
const pure = require("../../js/admin-pure.js");

test("lỗi 4: nạp rồi Lưu khối chữ bài viết không thêm dòng trống", () => {
  const save = (text) => text + "\n"; /* như admin-essays saveEssay */
  for (const stored of ["Xin chào\n", "Dòng 1\nDòng 2\n", "Có dòng trống cuối\n\n", "\n", "Không xuống dòng"]) {
    const once = save(pure.stripOneTrailingNewline(stored));
    const twice = save(pure.stripOneTrailingNewline(once));
    assert.equal(twice, once);
    if (stored.endsWith("\n")) assert.equal(once, stored);
  }
  assert.equal(pure.stripOneTrailingNewline("a\r\n"), "a");
  assert.equal(pure.stripOneTrailingNewline(null), "");
});
