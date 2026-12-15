/* Nút A cỡ chữ bài viết: cạnh bằng đường kính nút X (15/12/2026). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("nút A bài viết: cạnh lấy cùng biến với nút X", () => {
  const css = readFileSync(new URL("../../css/styles.css", import.meta.url), "utf8");
  assert.match(css, /--essay-header-btn: var\(--btn-round\);/);
  assert.match(css, /--essay-header-a: var\(--essay-header-btn\);/);
  assert.doesNotMatch(css, /--essay-header-a: max\(/);
  const close = css.slice(css.indexOf("\n.photo-overlay__close {"));
  assert.match(close.slice(0, 400), /width: var\(--btn-round\);/);
});
