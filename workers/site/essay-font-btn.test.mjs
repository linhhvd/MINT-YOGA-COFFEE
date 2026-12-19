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

test("title overlay bài: cùng họ chữ và cỡ title popup thông báo, cố định rem", () => {
  const css = readFileSync(new URL("../../css/styles.css", import.meta.url), "utf8");
  const essay = css.slice(css.indexOf("\n.article-overlay__title {"));
  const notice = css.slice(css.indexOf("\n.event-overlay__title {"));
  assert.match(essay.slice(0, 500), /font-family: var\(--serif\);/);
  assert.match(notice.slice(0, 400), /font-family: var\(--serif\);/);
  assert.match(essay.slice(0, 500), /font-size: 1\.6rem;/);
  assert.match(notice.slice(0, 400), /font-size: 1\.6rem;/);
  assert.doesNotMatch(essay.slice(0, 600), /clamp\(/);
  assert.doesNotMatch(notice.slice(0, 500), /clamp\(/);
  assert.doesNotMatch(css, /@media \(min-width: 500px\) \{\s*\.article-overlay__title \{/);
  assert.doesNotMatch(css, /@media \(min-width: 500px\) \{\s*\.event-overlay__kicker \{/);
});

test("tin/bài: body overlay thông báo 1rem cố định; overlay bài nhân --essay-font-scale", () => {
  const css = readFileSync(new URL("../../css/styles.css", import.meta.url), "utf8");
  const eventBody = css.slice(css.indexOf("\n.event-overlay__body {"));
  assert.match(eventBody.slice(0, 300), /font-size: 1rem;/);
  assert.doesNotMatch(eventBody.slice(0, 400), /1\.4rem/);
  const essayBody = css.slice(css.indexOf("\n.article-overlay__body,"));
  assert.match(essayBody.slice(0, 300), /calc\(1rem \* var\(--essay-font-scale, 1\)\)/);
  const noticeCard = css.slice(css.indexOf("\n.notices .card__body {"));
  assert.match(noticeCard.slice(0, 400), /font-size: 1rem;/);
});