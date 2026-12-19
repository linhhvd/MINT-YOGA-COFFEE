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
  const fontBtn = css.slice(css.indexOf("\n.article-overlay__font-btn {"));
  assert.match(fontBtn.slice(0, 500), /border-radius: 999px;/);
  assert.match(fontBtn.slice(0, 500), /width: var\(--essay-header-a, var\(--btn-round\)\);/);
});

test("title overlay bài: cùng họ chữ và cỡ title popup thông báo", () => {
  const css = readFileSync(new URL("../../css/styles.css", import.meta.url), "utf8");
  const essay = css.slice(css.indexOf("\n.article-overlay__title {"));
  const notice = css.slice(css.indexOf("\n.event-overlay__title {"));
  assert.match(essay.slice(0, 500), /font-family: var\(--serif\);/);
  assert.match(notice.slice(0, 400), /font-family: var\(--serif\);/);
  assert.match(essay.slice(0, 500), /font-size: clamp\(1\.6rem, 4vw, 2\.2rem\);/);
  assert.match(notice.slice(0, 400), /font-size: clamp\(1\.6rem, 4vw, 2\.2rem\);/);
  assert.match(css, /@media \(min-width: 500px\) \{\s*\.article-overlay__title \{\s*font-size: clamp\(2\.24rem, 5\.6vw, 3\.08rem\);/);
  assert.match(css, /\.event-overlay__title \{\s*font-size: clamp\(2\.24rem, 5\.6vw, 3\.08rem\);/);
});
