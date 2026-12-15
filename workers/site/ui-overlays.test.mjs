/* Overlay thông báo, bài viết, nút A cỡ chữ, Xuất bản trong khung busy (15/12/2026). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = (name) => readFileSync(new URL("../../js/" + name, import.meta.url), "utf8");

test("thông báo và bài viết: không còn nút Hủy ở foot form", () => {
  const admin = src("admin.js");
  const essays = src("admin-essays.js");
  assert.doesNotMatch(admin, /data-notices-admin-cancel/);
  assert.doesNotMatch(essays, /data-articles-admin-cancel/);
  assert.doesNotMatch(admin, />Hủy<\/button>\s*\n\s*<button[^>]*data-notices-admin-save/);
  assert.match(essays, /data-articles-admin-add-text>\+ Text</);
  assert.match(essays, /data-articles-admin-add-img>\+ Ảnh</);
  assert.match(essays, /data-articles-admin-save>Lưu</);
  assert.match(admin, /data-notices-admin-save>Lưu</);
});

test("thông báo và bài viết: câu hỏi native khi đóng lúc có thay đổi", async () => {
  globalThis.window = globalThis;
  await import("../../js/admin-edit-in-overlay.js");
  const api = globalThis.MintAdminEditInOverlay;
  assert.equal(api.DEFAULT_DISCARD_MSG, "Có thay đổi chưa lưu. Đóng và bỏ thay đổi?");
  const asked = [];
  let back = 0;
  const base = { isEditing: () => true, onBackToList: () => { back += 1; }, confirmMessage: api.DEFAULT_DISCARD_MSG };
  /* Không thay đổi: đóng ngay, không hỏi. */
  globalThis.confirm = (m) => { asked.push(m); return true; };
  assert.equal(api.leaveAdminSubform({ ...base, isDirty: () => false }), "left-edit");
  assert.deepEqual(asked, []);
  assert.equal(back, 1);
  /* Có thay đổi, Cancel: ở lại. */
  globalThis.confirm = (m) => { asked.push(m); return false; };
  assert.equal(api.leaveAdminSubform({ ...base, isDirty: () => true }), "stay");
  assert.deepEqual(asked, ["Có thay đổi chưa lưu. Đóng và bỏ thay đổi?"]);
  assert.equal(back, 1);
  /* Có thay đổi, OK: đóng và bỏ. */
  globalThis.confirm = (m) => { asked.push(m); return true; };
  assert.equal(api.leaveAdminSubform({ ...base, isDirty: () => true }), "left-edit");
  assert.equal(back, 2);
});

test("bài viết: dirty tính tiêu đề, ngày, chữ, thêm xóa đổi thứ tự khối, ảnh thêm", () => {
  const s = src("admin-essays.js");
  const body = s.slice(s.indexOf("function essayEditSnapshot"), s.indexOf("function essayIsDirty"));
  for (const key of ["title:", "date:", "parts:", "texts:", "pending:"]) assert.ok(body.includes(key), key);
});

test("nút A cỡ chữ: 5 bước từ nhỏ nhất, nhãn Cỡ chữ n/5, cạnh bằng nút X", () => {
  const m = src("main.js");
  assert.match(m, /const ESSAY_FONT_SCALES = \[1, 1\.1, 1\.25, 1\.4, 1\.6\];/);
  assert.match(m, /const ESSAY_FONT_DEFAULT_INDEX = 0;/);
  assert.match(m, /"Cỡ chữ " \+ \(i \+ 1\) \+ "\/" \+ ESSAY_FONT_SCALES\.length/);
  assert.match(m, /aria-label="Cỡ chữ 1\/5"/);
  assert.match(m, /article-overlay__font-btn-pm"><span>\+<\/span><span>−<\/span>/);
  /* Bước tiếp theo vòng về 1 sau bước 5. */
  assert.match(m, /\(cur \+ 1\) % ESSAY_FONT_SCALES\.length/);
  const css = readFileSync(new URL("../../css/styles.css", import.meta.url), "utf8");
  assert.match(css, /--essay-header-a: var\(--essay-header-btn\);/);
});

test("xuất bản: dùng khung busy, không còn overlay riêng, tóm tắt gạch đầu dòng", () => {
  const p = src("publish-ui.js");
  assert.doesNotMatch(p, /data-publish-overlay/);
  assert.doesNotMatch(p, /ensureOverlay/);
  assert.match(p, /showBusyPrompt/);
  assert.match(p, /bullets: todo\.map/);
  assert.match(p, /label: "Tiếp tục", primary: true/);
  assert.match(p, /label: "Hủy", danger: true/);
  assert.match(p, /ordered: false/);
  assert.doesNotMatch(p, /ordered: true/);
  assert.match(p, /beginBusySteps\(steps, "Đang xuất bản", \{ bullets: true \}\)/);
  assert.match(p, /Các mục có thay đổi sẽ được xuất bản lên trang Khách\./);
  assert.match(p, /Mint bot chỉ linhhvd xuất bản được/);
});

test("xuất bản: chữ hiện ra không có dấu ngoặc", () => {
  const pure = src("admin-pure.js");
  const pub = src("publish-ui.js");
  const strings = [...(pure.slice(pure.indexOf("function publishSummaryLines")).match(/"[^"\n]*"/g) || []), ...(pub.match(/"[^"\n]*[a-zà-ỹ][^"\n]*"/g) || [])];
  for (const text of strings) {
    if (/[\u00c0-\u1ef9]/i.test(text)) assert.doesNotMatch(text, /[()]/, text);
  }
});
