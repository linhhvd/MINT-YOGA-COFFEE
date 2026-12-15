import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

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

/** JPEG nhỏ có APP1 EXIF: IFD0 → ExifIFD → DateTimeOriginal. */
function jpegWithExif(dateText, little = true) {
  const parts = [];
  const u16 = (v) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v) => (little ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, v >>> 24] : [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]);
  const tiff = [];
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  /* IFD0 tại 8: 1 entry 0x8769 → ExifIFD tại 26 */
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
  /* ExifIFD tại 26: 1 entry 0x9003 ASCII 20 → chuỗi tại 44 */
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0));
  for (const ch of dateText + "\0") tiff.push(ch.charCodeAt(0));
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  parts.push(0xff, 0xd8, 0xff, 0xe1, (app1.length + 2) >> 8, (app1.length + 2) & 255, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9);
  return new Uint8Array(parts);
}

test("lỗi 5: đọc năm EXIF của JPEG (cả hai thứ tự byte), không cần đuôi .jpg", () => {
  assert.deepEqual(pure.exifDateFromJpeg(jpegWithExif("2019:05:06 10:00:00")), { year: 2019, month: 5, day: 6 });
  assert.deepEqual(pure.exifDateFromJpeg(jpegWithExif("2018:12:31 23:59:00", false)), { year: 2018, month: 12, day: 31 });
  assert.equal(pure.photoYearFor({ bytes: jpegWithExif("2019:05:06 10:00:00"), lastModified: Date.UTC(2024, 0, 1), nowYear: 2026 }), "2019");
});

test("lỗi 5: EXIF hỏng / cụt / không phải JPEG thì không ném lỗi, rơi về năm sửa file rồi năm nay", () => {
  const good = jpegWithExif("2019:05:06 10:00:00");
  for (let cut = 0; cut < good.length; cut += 1) {
    assert.doesNotThrow(() => pure.exifDateFromJpeg(good.subarray(0, cut)));
  }
  const broken = good.slice();
  broken[30] = 0xff; broken[31] = 0xff; broken[32] = 0xff; broken[33] = 0xff;
  assert.doesNotThrow(() => pure.photoYearFor({ bytes: broken, lastModified: 0, nowYear: 2026 }));
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
  assert.equal(pure.photoYearFor({ bytes: png, lastModified: Date.UTC(2021, 5, 1), nowYear: 2026 }), "2021");
  /* 31/12/2021 18:00 UTC = 01/01/2022 01:00 giờ VN */
  assert.equal(pure.photoYearFor({ bytes: png, lastModified: Date.UTC(2021, 11, 31, 18), nowYear: 2026 }), "2022");
  assert.equal(pure.photoYearFor({ bytes: png, lastModified: Date.UTC(1980, 0, 1), nowYear: 2026 }), "2026");
  assert.equal(pure.photoYearFor({ bytes: png, lastModified: Date.UTC(2030, 0, 1), nowYear: 2026 }), "2026");
  assert.equal(pure.photoYearFor({ bytes: null, lastModified: undefined, nowYear: 2026 }), "2026");
  /* Đồng hồ máy ảnh sai (năm tương lai) → bỏ EXIF, dùng năm sửa file. */
  assert.equal(pure.photoYearFor({ bytes: jpegWithExif("2099:01:01 00:00:00"), lastModified: Date.UTC(2025, 3, 1), nowYear: 2026 }), "2025");
  assert.equal(pure.isJpegBytes(png), false);
});

/* Bảo trì chạy tay (14/12/2026): tóm tắt kết quả trong busy bảo trì. */
test("bảo trì: không có gì → 'Không phát hiện lỗi.', không có dòng Xuất bản", () => {
  const lines = pure.maintenanceSummaryLines({ ok: true, restored: false, essays: { leftoverMeta: [], restored: [], notFound: [], synced: [] }, photos: { restored: [], notFound: [], synced: [] } });
  assert.deepEqual(lines.map((l) => l.text), ["Không phát hiện lỗi."]);
});

test("bảo trì: liệt kê meta sót, phục hồi (số khối/ảnh), not found và nhắc Xuất bản", () => {
  const lines = pure.maintenanceSummaryLines(
    {
      restored: true,
      essays: {
        leftoverMeta: [{ id: "002", title: "Ma" }],
        restored: [{ id: "004", title: "Bốn", kind: "orphan", blocks: 2, dropped: [], hadMeta: true }],
        notFound: [{ id: "001", title: "Một", missing: ["001-anh.webp"] }],
        synced: [],
      },
      photos: { restored: [{ year: "2023", added: 3, yearAdded: true, nextIdFixed: true, dropped: [] }], notFound: [], synced: [] },
    },
    { discarded: true }
  ).map((l) => l.text);
  assert.equal(lines[0], "Đã bỏ toàn bộ bản nháp trước khi bảo trì.");
  assert.ok(lines.some((t) => t.includes("Bài viết 002 \u201cMa\u201d: xoá meta sót")));
  assert.ok(lines.some((t) => t.includes("Bài viết 004 \u201cBốn\u201d: phục hồi vào Nháp") && t.includes("2 khối")));
  assert.ok(lines.some((t) => t.startsWith("Ảnh hoạt động 2023: phục hồi 3 ảnh lạc vào Nháp; thêm năm")));
  assert.ok(lines.some((t) => t.includes("không tìm thấy file 001-anh.webp")));
  assert.ok(!lines.includes("Không phát hiện lỗi."));
  assert.equal(lines[lines.length - 1], "Có mục đã phục hồi vào Nháp: anh xem lại rồi bấm Xuất bản.");
});

test("bảo trì: ngày giờ VN của lần bảo trì gần nhất", () => {
  assert.equal(pure.formatVnDate("2026-12-14T17:30:00.000Z"), "15/12/2026");
  assert.equal(pure.formatVnDate("2026-12-14T08:00:00.000Z"), "14/12/2026");
  assert.equal(pure.formatVnDate(""), "");
  assert.equal(pure.formatVnDate(null), "");
});

test("tóm tắt bảo trì: sửa bộ đếm / số kế tiếp ghi rõ là trên bản Khách", () => {
  const lines = pure
    .maintenanceSummaryLines({
      restored: false,
      essays: { indexFixed: { nextId: 9 } },
      counters: [{ kind: "photo", from: 3, to: 43 }, { kind: "essay-image", from: null, to: 8 }],
    })
    .map((line) => line.text);
  assert.ok(lines.includes("Danh sách bài viết: sửa số bài kế tiếp thành 9 (trên bản Khách, không cần Xuất bản)."));
  assert.ok(lines.includes("Bộ đếm ảnh hoạt động: đang 3 → sửa thành 43 (trên bản Khách, không cần Xuất bản)."));
  assert.ok(lines.includes("Bộ đếm ảnh bài viết: thiếu hoặc hỏng → sửa thành 8 (trên bản Khách, không cần Xuất bản)."));
  assert.ok(!lines.includes("Không phát hiện lỗi."));
  assert.ok(!lines.some((text) => text.includes("Xuất bản.") && text.startsWith("Có mục")));
});

/* Tóm tắt sau Xuất bản (15/12/2026). */
test("xuất bản: tóm tắt liệt kê các mục đã xuất bản theo tên hiển thị", () => {
  const lines = pure.publishSummaryLines([
    { id: "photos", label: "Ảnh hoạt động", state: "ok" },
    { id: "essays", label: "Bài viết", state: "ok" },
  ]);
  assert.deepEqual(lines.map((l) => l.text), [
    "Thay đổi ở Ảnh hoạt động đã được xuất bản",
    "Thay đổi ở Bài viết đã được xuất bản",
  ]);
});

test("xuất bản: mục lỗi ghi rõ là lỗi, mục chưa tới lượt ghi chưa được xuất bản", () => {
  const lines = pure.publishSummaryLines([
    { id: "photos", label: "Ảnh hoạt động", state: "ok" },
    { id: "essays", label: "Bài viết", state: "failed" },
    { id: "news", label: "Thông báo", state: "pending" },
  ]);
  assert.deepEqual(lines.map((l) => l.text), [
    "Thay đổi ở Ảnh hoạt động đã được xuất bản",
    "Thay đổi ở Bài viết chưa xuất bản được (lỗi).",
    "Thay đổi ở Thông báo chưa được xuất bản.",
  ]);
  assert.equal(lines[1].tone, "warn");
});

test("xuất bản: giao diện sau xuất bản không còn gợi ý Bảo trì và «Lần bảo trì gần nhất»", () => {
  const src = readFileSync(new URL("../../js/publish-ui.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /Anh có thể chạy Bảo trì/);
  assert.doesNotMatch(src, /Lần bảo trì gần nhất/);
  assert.doesNotMatch(src, /lastMaintenance/);
});
