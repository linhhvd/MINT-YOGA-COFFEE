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
/* Tóm tắt bảo trì theo loại (15/12/2026): mỗi loại một dòng ngắn, không chi tiết từng mục. */
test("bảo trì: không có gì → 'Không có lỗi'", () => {
  const lines = pure.maintenanceSummaryLines({ ok: true, restored: false, essays: { leftoverMeta: [], restored: [], notFound: [], synced: [] }, photos: { restored: [], notFound: [], synced: [] } });
  assert.deepEqual(lines.map((l) => l.text), ["Không có lỗi"]);
});

test("bảo trì: tóm tắt theo loại, đúng thứ tự xoá → phục hồi → sửa/đồng bộ → cảnh báo, không nhắc Xuất bản", () => {
  const lines = pure.maintenanceSummaryLines(
    {
      restored: true,
      essays: {
        leftoverMeta: [{ id: "002", title: "Ma" }, { id: "003", title: "Ma 2" }],
        restored: [{ id: "004", title: "Bốn", kind: "orphan", blocks: 2, dropped: [], hadMeta: true }],
        notFound: [{ id: "001", title: "Một", missing: ["pic_0000009.webp"] }],
        invalidFiles: [{ id: "005", names: ["x.bin"] }],
        synced: ["essays/index"],
      },
      photos: { restored: [{ year: "2023", added: 3, yearAdded: true, dropped: [] }], notFound: [{ year: "2024", missing: ["photo_0000003.webp"] }], synced: [] },
      counters: [{ kind: "photo", from: 3, to: 43 }],
    },
    { discarded: true }
  );
  assert.deepEqual(lines.map((l) => l.text), [
    "Đã bỏ bản nháp",
    "Đã xóa file bài viết thừa",
    "Đã phục hồi ảnh hoạt động vào Nháp",
    "Đã phục hồi bài viết vào Nháp",
    "Đã sửa bộ đếm tên file",
    "Đã đồng bộ R2/KV",
    "Có file bài viết bị mất",
    "Có ảnh hoạt động bị mất",
    "Phát hiện file lạ trong essays/005/: x.bin",
  ]);
  assert.deepEqual(lines.filter((l) => l.tone === "warn").map((l) => l.text), [
    "Có file bài viết bị mất",
    "Có ảnh hoạt động bị mất",
    "Phát hiện file lạ trong essays/005/: x.bin",
  ]);
  const all = lines.map((l) => l.text).join("\n");
  assert.doesNotMatch(all, /002|004|pic_|photo_|2023|2024|Ma|Bốn|Xuất bản|\d+ khối/);
});

test("bảo trì: sửa số bài kế tiếp / danh sách bài viết hỏng; ảnh not found đã xử lý khi phục hồi thì không báo lại", () => {
  const lines = pure
    .maintenanceSummaryLines({
      restored: false,
      essays: { indexFixed: { nextId: 9 }, indexBroken: true },
      photos: { restored: [{ year: "2026", added: 1, dropped: ["photo_0000002.webp"] }], notFound: [{ year: "2026", missing: ["photo_0000002.webp"] }] },
    })
    .map((line) => line.text);
  assert.deepEqual(lines, [
    "Đã phục hồi ảnh hoạt động vào Nháp",
    "Đã sửa số bài kế tiếp",
    "Danh sách bài viết hỏng, chưa phục hồi",
  ]);
});

test("bảo trì: ngày giờ VN của lần bảo trì gần nhất", () => {
  assert.equal(pure.formatVnDate("2026-12-14T17:30:00.000Z"), "15/12/2026");
  assert.equal(pure.formatVnDate("2026-12-14T08:00:00.000Z"), "14/12/2026");
  assert.equal(pure.formatVnDate(""), "");
  assert.equal(pure.formatVnDate(null), "");
});

test("tóm tắt bảo trì: sửa bộ đếm / số kế tiếp → mỗi loại một dòng, không chi tiết", () => {
  const lines = pure
    .maintenanceSummaryLines({
      restored: false,
      essays: { indexFixed: { nextId: 9 } },
      counters: [{ kind: "photo", from: 3, to: 43 }, { kind: "essay-image", from: null, to: 8 }],
    })
    .map((line) => line.text);
  assert.deepEqual(lines, ["Đã sửa số bài kế tiếp", "Đã sửa bộ đếm tên file"]);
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
    "Thay đổi ở Bài viết chưa xuất bản được, có lỗi.",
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

test("bảo trì: chữ tóm tắt ngắn, không có dấu ngoặc", () => {
  const lines = pure.maintenanceSummaryLines(
    { essays: { leftoverMeta: [{}], restored: [{}], notFound: [{}], invalidFiles: [{ id: "005", names: ["x.bin"] }], indexFixed: { nextId: 3 }, indexBroken: true, synced: [1] }, photos: { restored: [{}], notFound: [{ year: "2025" }] }, counters: [{}] },
    { discarded: true }
  ).map((l) => l.text);
  assert.equal(lines.length, 11);
  for (const t of lines) assert.doesNotMatch(t, /[()]/, t);
  assert.deepEqual(pure.maintenanceSummaryLines({}).map((l) => l.text), ["Không có lỗi"]);
});

test("bảo trì: các hộp thoại Bảo trì không hiện chữ trong ngoặc", () => {
  const src = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  for (const m of src.matchAll(/(?:text|note|label):\s*"([^"]*)"|text:\s*\n\s*"([^"]*)"|lines\.push\(\{ text: "([^"]*)"/g)) {
    const t = m[1] ?? m[2] ?? m[3];
    assert.doesNotMatch(t, /[()]/, t);
  }
  assert.doesNotMatch(src, /" \(" \+ names/);
  assert.doesNotMatch(src, /Bảo trì lỗi \("/);
});

/* Bảo trì một overlay busy (15/12/2026). */
test("bảo trì: không còn hộp thoại maint-overlay riêng; câu hỏi và lỗi nằm trong khung busy", () => {
  const ui = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../../js/admin.js", import.meta.url), "utf8");
  assert.doesNotMatch(ui, /data-maint-overlay|maint-overlay/);
  assert.match(ui, /showBusyPrompt/);
  assert.match(ui, /"Kiểm tra bản nháp"/);
  assert.match(ui, /beginBusySteps\(steps, "Đang bảo trì", \{ bullets: true \}\)/);
  assert.match(ui, /showBusyStepsResult/);
  assert.match(admin, /showBusyPrompt,/);
  assert.match(admin, /closeBusy,/);
});

test("bảo trì: chữ trong luồng Bảo trì không có dấu ngoặc", () => {
  const ui = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  for (const m of ui.matchAll(/(?:text|note|label|title):\s*"([^"]*)"|text:\s*\n\s*"([^"]*)"|lines\.push\(\{ text: "([^"]*)"/g)) {
    const t = m[1] ?? m[2] ?? m[3];
    assert.doesNotMatch(t, /[()]/, t);
  }
});

/* Câu hỏi bỏ nháp một bước + danh sách bài viết hỏng (15/12/2026). */
test("bảo trì: còn nháp → một câu hỏi «Bảo trì trang web», Tiếp tục xanh, Hủy đỏ; bỏ xác nhận lần 2 và tên mục", () => {
  const ui = readFileSync(new URL("../../js/maintenance-ui.js", import.meta.url), "utf8");
  assert.match(ui, /title: "Bảo trì trang web"/);
  for (const t of ["Trang có nội dung nháp chưa xuất bản.", "Bảo trì sẽ hủy bỏ các nội dung này.", "Bạn có muốn tiếp tục bảo trì?"]) assert.ok(ui.includes(t), t);
  assert.match(ui, /label: "Tiếp tục", primary: true/);
  assert.match(ui, /label: "Hủy", danger: true/);
  assert.doesNotMatch(ui, /Xác nhận bỏ bản nháp|Bỏ bản nháp và tiến hành bảo trì|Hủy, không bảo trì|SECTION_LABELS/);
});

test("bảo trì: danh sách bài viết hỏng → ghi rõ chưa phục hồi, màu cảnh báo", () => {
  const lines = pure.maintenanceSummaryLines({ essays: { indexBroken: true, skipped: true } });
  assert.deepEqual(lines, [{ text: "Danh sách bài viết hỏng, chưa phục hồi", tone: "warn" }]);
});

/* File lạ trong thư mục bài (15/12/2026). */
test("bảo trì: file lạ → mỗi thư mục essays/id/ một dòng rose, liệt kê tên file", () => {
  const lines = pure.maintenanceSummaryLines({
    essays: {
      notFound: [{ id: "001" }],
      invalidFiles: [
        { id: "010", names: ["b.txt", "a.jpg"] },
        { id: "002", names: Array.from({ length: 12 }, (_, i) => "f" + i + ".bin") },
      ],
      indexBroken: true,
    },
  });
  assert.deepEqual(lines.map((l) => l.text), [
    "Có file bài viết bị mất",
    "Phát hiện file lạ trong essays/002/: f0.bin, f1.bin, f2.bin, f3.bin, f4.bin, f5.bin, f6.bin, f7.bin, f8.bin, f9.bin, … tổng 12 file",
    "Phát hiện file lạ trong essays/010/: b.txt, a.jpg",
    "Danh sách bài viết hỏng, chưa phục hồi",
  ]);
  assert.ok(lines.every((l) => l.tone === "warn"));
  assert.ok(!lines.some((l) => l.text.includes("sai tên")));
});

test("bảo trì: file lạ ảnh hoạt động → mỗi năm một dòng rose, sau dòng file lạ bài viết", () => {
  const lines = pure.maintenanceSummaryLines({
    essays: { invalidFiles: [{ id: "001", names: ["x.bin"] }], indexBroken: true },
    photos: { invalidFiles: [{ year: "2026", names: ["a.jpg", "b.txt"] }, { year: "2024", names: Array.from({ length: 11 }, (_, i) => "p" + i + ".png") }] },
  });
  assert.deepEqual(lines.map((l) => l.text), [
    "Phát hiện file lạ trong essays/001/: x.bin",
    "Phát hiện file lạ trong activity/2024/: p0.png, p1.png, p2.png, p3.png, p4.png, p5.png, p6.png, p7.png, p8.png, p9.png, … tổng 11 file",
    "Phát hiện file lạ trong activity/2026/: a.jpg, b.txt",
    "Danh sách bài viết hỏng, chưa phục hồi",
  ]);
  assert.ok(lines.every((l) => l.tone === "warn"));
});

/* Dòng kích thước viewport cho admin (15/12/2026). */
test("viewport: chữ dòng đỏ dưới logo theo chế độ Hẹp, TB, Rộng", () => {
  assert.equal(pure.viewportBadgeText(1280, 800), "1280 \u00d7 800 (Rộng)");
  assert.equal(pure.viewportBadgeText(360, 740), "360 \u00d7 740 (Hẹp)");
  assert.equal(pure.viewportBadgeText(499, 900), "499 \u00d7 900 (Hẹp)");
  assert.equal(pure.viewportBadgeText(500, 900), "500 \u00d7 900 (TB)");
  assert.equal(pure.viewportBadgeText(900, 600), "900 \u00d7 600 (TB)");
  assert.equal(pure.viewportBadgeText(901, 600), "901 \u00d7 600 (Rộng)");
  /* Chỉ bề ngang quyết định chế độ. */
  assert.equal(pure.viewportBadgeText(360, 300), "360 \u00d7 300 (Hẹp)");
});

test("viewport: ngưỡng khớp hằng số trong main.js", () => {
  const m = readFileSync(new URL("../../js/main.js", import.meta.url), "utf8");
  assert.match(m, /const BP_NARROW_MAX_PX = 499;/);
  assert.match(m, /const BP_TB_MIN_PX = 500;/);
  assert.match(m, /const BP_TB_MAX_PX = 900;/);
  assert.match(m, /const BP_WIDE_MIN_PX = 901;/);
});
