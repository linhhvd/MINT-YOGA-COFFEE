import assert from "node:assert/strict";
import test from "node:test";
import { planEssayMaintenance, planPhotoMaintenance, UNTITLED } from "./maintenance-plan.mjs";

/* Thiết kế bảo trì mới (14/12/2026): đối chiếu bản Khách, phục hồi vào Nháp. */

const meta = (title, parts, date = "01/01/2026") => JSON.stringify({ title, date, parts });
const idx = (ids, nextId = 10) => JSON.stringify({ nextId, ids });
const draftOf = (plan, key) => plan.draft.find((row) => row.r2Key === key);
const noLive = (plan) =>
  assert.deepEqual(plan.live, { deleteR2: [], deleteKv: [], putR2: [], putKv: [] });

/* —— Bài viết —— */

test("bài: meta sót (không có trong index, không còn file) → xoá meta R2 + KV trên Khách, không ghi nháp", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["001"]),
    indexKv: idx(["001"]),
    r2Keys: ["essays/_index.json", "essays/001/_meta.json", "essays/001/001-van-ban.txt", "essays/002/_meta.json"],
    kvKeys: ["essays/index", "essays/001/meta", "essays/002/meta", "essays/003/meta"],
    metaR2: { "001": meta("Một", ["001-van-ban.txt"]), "002": meta("Ma", ["002-van-ban.txt"]) },
    metaKv: { "001": meta("Một", ["001-van-ban.txt"]), "002": meta("Ma", ["002-van-ban.txt"]), "003": meta("Ba", []) },
  });
  assert.deepEqual(plan.live.deleteR2, ["essays/002/_meta.json"]);
  assert.deepEqual(plan.live.deleteKv, ["essays/002/meta", "essays/003/meta"]);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.leftoverMeta.map((row) => row.id), ["002", "003"]);
  assert.equal(plan.findings.leftoverMeta[0].title, "Ma");
});

test("bài: có trong index + meta mà thiếu file → chỉ not found, không sửa gì", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["001", "002"]),
    indexKv: idx(["001", "002"]),
    r2Keys: ["essays/001/_meta.json", "essays/001/001-van-ban.txt", "essays/002/_meta.json"],
    kvKeys: ["essays/001/meta", "essays/002/meta"],
    metaR2: { "001": meta("Một", ["001-van-ban.txt", "001-anh.webp"]), "002": meta("Hai", ["002-van-ban.txt"]) },
    metaKv: { "001": meta("Một", ["001-van-ban.txt", "001-anh.webp"]), "002": meta("Hai", ["002-van-ban.txt"]) },
  });
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.notFound, [
    { id: "001", title: "Một", missing: ["001-anh.webp"] },
    { id: "002", title: "Hai", missing: ["002-van-ban.txt"] },
  ]);
});

test("bài: bài rỗng hợp lệ trong index (parts rỗng, không file) → giữ, không báo", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["005"]),
    indexKv: idx(["005"]),
    r2Keys: ["essays/005/_meta.json"],
    kvKeys: ["essays/005/meta"],
    metaR2: { "005": meta("Rỗng", []) },
    metaKv: { "005": meta("Rỗng", []) },
  });
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.notFound, []);
  assert.deepEqual(plan.findings.leftoverMeta, []);
});

test("bài: lạc mẹ còn meta → phục hồi vào Nháp với title + thứ tự parts thật, bỏ part không có file", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["001"], 5),
    indexKv: idx(["001"], 5),
    r2Keys: ["essays/001/_meta.json", "essays/001/001-van-ban.txt", "essays/007/_meta.json", "essays/007/007-anh.webp", "essays/007/007-van-ban.txt"],
    kvKeys: ["essays/001/meta", "essays/007/meta"],
    metaR2: { "001": meta("Một", ["001-van-ban.txt"]), "007": meta("Bảy", ["007-van-ban.txt", "007-mat.txt", "007-anh.webp"], "02/02/2025") },
    metaKv: { "001": meta("Một", ["001-van-ban.txt"]), "007": meta("Bảy", ["007-van-ban.txt", "007-mat.txt", "007-anh.webp"], "02/02/2025") },
    today: "14/12/2026",
  });
  noLive(plan);
  const m = JSON.parse(draftOf(plan, "essays/007/_meta.json").body);
  assert.deepEqual(m, { title: "Bảy", date: "02/02/2025", parts: ["007-van-ban.txt", "007-anh.webp"] });
  assert.equal(draftOf(plan, "essays/007/_meta.json").kvKey, "essays/007/meta");
  const index = JSON.parse(draftOf(plan, "essays/_index.json").body);
  assert.deepEqual(index.ids, ["001", "007"]);
  assert.equal(index.nextId, 8);
  assert.equal(plan.findings.restored[0].kind, "orphan");
  assert.equal(plan.findings.restored[0].blocks, 2);
  assert.deepEqual(plan.findings.restored[0].dropped, ["007-mat.txt"]);
});

test("bài: lạc mẹ không còn meta → 'Chưa có tiêu đề', ngày hôm nay, khối theo tên file", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["001"], 12),
    r2Keys: ["essays/001/001-van-ban.txt", "essays/001/_meta.json", "essays/009/009-z.txt", "essays/009/009-a.webp"],
    kvKeys: [],
    metaR2: { "001": meta("Một", ["001-van-ban.txt"]) },
    today: "14/12/2026",
  });
  const m = JSON.parse(draftOf(plan, "essays/009/_meta.json").body);
  assert.deepEqual(m, { title: UNTITLED, date: "14/12/2026", parts: ["009-a.webp", "009-z.txt"] });
  assert.deepEqual(JSON.parse(draftOf(plan, "essays/_index.json").body), { nextId: 12, ids: ["001", "009"] });
  assert.equal(plan.findings.restored[0].hadMeta, false);
});

test("bài: có trong index, có file, thiếu meta → tạo lại meta ở Nháp (index không đổi)", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["004"]),
    indexKv: idx(["004"]),
    r2Keys: ["essays/004/004-van-ban.txt"],
    kvKeys: [],
    today: "14/12/2026",
  });
  assert.equal(plan.draft.length, 1);
  assert.deepEqual(JSON.parse(plan.draft[0].body), { title: UNTITLED, date: "14/12/2026", parts: ["004-van-ban.txt"] });
  assert.equal(plan.findings.restored[0].kind, "missingMeta");
});

test("bài: meta R2 hỏng, KV còn tốt → phục hồi vào Nháp bằng meta KV", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["004"]),
    indexKv: idx(["004"]),
    r2Keys: ["essays/004/_meta.json", "essays/004/004-van-ban.txt"],
    kvKeys: ["essays/004/meta"],
    metaR2: { "004": "{hỏng" },
    metaKv: { "004": meta("Bốn", ["004-van-ban.txt"]) },
  });
  assert.deepEqual(JSON.parse(draftOf(plan, "essays/004/_meta.json").body).title, "Bốn");
  noLive(plan);
});

test("bài: file lạc trong bài có trong index → thêm vào parts ở Nháp", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["003"]),
    indexKv: idx(["003"]),
    r2Keys: ["essays/003/_meta.json", "essays/003/003-van-ban.txt", "essays/003/003-anh.webp"],
    kvKeys: ["essays/003/meta"],
    metaR2: { "003": meta("Ba", ["003-van-ban.txt"]) },
    metaKv: { "003": meta("Ba", ["003-van-ban.txt"]) },
  });
  assert.deepEqual(JSON.parse(draftOf(plan, "essays/003/_meta.json").body).parts, ["003-van-ban.txt", "003-anh.webp"]);
  assert.equal(plan.findings.restored[0].kind, "extraFiles");
  assert.equal(plan.findings.restored[0].added, 1);
});

test("bài: R2/KV lệch — R2 tốt, KV cũ → ghi KV = R2 trên Khách, không nháp", () => {
  const good = meta("Một", ["001-van-ban.txt"]);
  const plan = planEssayMaintenance({
    indexR2: idx(["001"]),
    indexKv: idx([]),
    r2Keys: ["essays/001/_meta.json", "essays/001/001-van-ban.txt"],
    kvKeys: ["essays/001/meta"],
    metaR2: { "001": good },
    metaKv: { "001": meta("Cũ", []) },
  });
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.live.putKv, [
    { key: "essays/001/meta", body: good },
    { key: "essays/index", body: idx(["001"]) },
  ]);
  assert.deepEqual(plan.live.putR2, []);
});

test("bài: R2/KV lệch — R2 thiếu meta, KV tốt → chép KV sang R2 trên Khách", () => {
  const good = meta("Một", ["001-van-ban.txt"]);
  const plan = planEssayMaintenance({
    indexR2: idx(["001"]),
    indexKv: idx(["001"]),
    r2Keys: ["essays/001/001-van-ban.txt"],
    kvKeys: ["essays/001/meta"],
    metaKv: { "001": good },
  });
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.live.putR2.map((row) => [row.key, row.body]), [["essays/001/_meta.json", good]]);
});

test("bài: nextId nhỏ hơn id đang có → sửa index thẳng trên Khách, không nháp", () => {
  const plan = planEssayMaintenance({
    indexR2: idx(["001", "006"], 3),
    indexKv: idx(["001", "006"], 3),
    r2Keys: ["essays/001/_meta.json", "essays/001/001-a.txt", "essays/006/_meta.json", "essays/006/006-a.txt"],
    kvKeys: ["essays/001/meta", "essays/006/meta"],
    metaR2: { "001": meta("A", ["001-a.txt"]), "006": meta("B", ["006-a.txt"]) },
    metaKv: { "001": meta("A", ["001-a.txt"]), "006": meta("B", ["006-a.txt"]) },
  });
  assert.deepEqual(plan.draft, []);
  assert.equal(JSON.parse(plan.live.putR2.find((row) => row.key === "essays/_index.json").body).nextId, 7);
  assert.equal(JSON.parse(plan.live.putKv.find((row) => row.key === "essays/index").body).nextId, 7);
  assert.deepEqual(plan.findings.indexFixed, { nextId: 7 });
});

test("bài: index hỏng → bỏ qua bài viết, không xoá, không ghi", () => {
  const plan = planEssayMaintenance({ indexR2: "{hỏng", r2Keys: ["essays/008/a.txt"], kvKeys: ["essays/008/meta"] });
  assert.equal(plan.skipped, true);
  assert.equal(plan.findings.indexBroken, true);
  noLive(plan);
  assert.deepEqual(plan.draft, []);
});

test("bài: bản Khách sạch → không phát hiện gì", () => {
  const m1 = meta("Một", ["001-van-ban.txt"]);
  const plan = planEssayMaintenance({
    indexR2: idx(["001"]),
    indexKv: idx(["001"]),
    r2Keys: ["essays/_index.json", "essays/001/_meta.json", "essays/001/001-van-ban.txt"],
    kvKeys: ["essays/index", "essays/001/meta"],
    metaR2: { "001": m1 },
    metaKv: { "001": m1 },
  });
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.restored, []);
  assert.deepEqual(plan.findings.notFound, []);
  assert.deepEqual(plan.findings.synced, []);
});

/* —— Ảnh hoạt động —— */

function photoState(over = {}) {
  const list = "photo_0000001.webp\nphoto_0000002.webp\n";
  return {
    yearsR2: "2025\n",
    yearsKv: "2025\n",
    r2Keys: ["activity/_years.txt", "activity/2025/_list.txt", "activity/2025/photo_0000001.webp", "activity/2025/photo_0000002.webp"],
    lists: { 2025: { r2: list, kv: list } },
    ...over,
  };
}

test("ảnh: bản Khách sạch → không phát hiện gì", () => {
  const plan = planPhotoMaintenance(photoState());
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings, { restored: [], notFound: [], synced: [], invalidFiles: [], deleted: [], keptNoList: [], keptDraft: [] });
});

test("ảnh: file photo_ không có trong list → XÓA trên Khách, không ghi Nháp (16/12/2026)", () => {
  const state = photoState();
  state.r2Keys.push("activity/2025/photo_0000009.mp4");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.live.deleteR2, ["activity/2025/photo_0000009.mp4"]);
  assert.deepEqual(plan.findings.deleted, [{ year: "2025", names: ["photo_0000009.mp4"] }]);
  assert.deepEqual(plan.findings.restored, []);
});

test("ảnh: năm thiếu trong _years.txt và thiếu list → giữ file, chỉ báo keptNoList, không xóa", () => {
  const state = photoState();
  state.r2Keys.push("activity/2023/photo_0000004.webp", "activity/2023/photo_0000003.webp");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  noLive(plan);
  assert.deepEqual(plan.findings.keptNoList, [{ year: "2023", names: ["photo_0000003.webp", "photo_0000004.webp"] }]);
});

test("ảnh: năm thiếu trong _years.txt nhưng có list nhắc ảnh → thêm năm vào Nháp; ảnh ngoài list vẫn xóa", () => {
  const state = photoState();
  state.r2Keys.push("activity/2023/_list.txt", "activity/2023/photo_0000003.webp", "activity/2023/photo_0000008.webp");
  state.lists[2023] = { r2: "photo_0000003.webp\n", kv: "photo_0000003.webp\n" };
  const plan = planPhotoMaintenance(state);
  assert.equal(draftOf(plan, "activity/_years.txt").body, "2025\n2023\n");
  assert.equal(plan.draft.length, 1);
  assert.deepEqual(plan.live.deleteR2, ["activity/2023/photo_0000008.webp"]);
  assert.equal(plan.findings.restored[0].yearAdded, true);
});

test("ảnh: ảnh ngoài list Khách mà list Nháp còn nhắc → giữ, báo keptDraft", () => {
  const state = photoState({ draftLists: { 2025: "photo_0000001.webp\nphoto_0000009.webp\n" } });
  state.r2Keys.push("activity/2025/photo_0000009.webp", "activity/2025/photo_0000010.webp");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.live.deleteR2, ["activity/2025/photo_0000010.webp"]);
  assert.deepEqual(plan.findings.keptDraft, [{ year: "2025", names: ["photo_0000009.webp"] }]);
});

test("ảnh: năm có list rỗng, không còn ảnh → không xoá gì", () => {
  const state = photoState({
    yearsR2: "2025\n2020\n",
    yearsKv: "2025\n2020\n",
    lists: { 2025: { r2: "photo_0000001.webp\nphoto_0000002.webp\n", kv: "photo_0000001.webp\nphoto_0000002.webp\n" }, 2020: { r2: "", kv: "" } },
  });
  state.r2Keys.push("activity/2020/_list.txt");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.live.deleteR2, []);
  assert.deepEqual(plan.live.deleteKv, []);
  assert.deepEqual(plan.draft, []);
});

test("ảnh: tên trong list mà file không có → not found; list không phục hồi thì không sửa", () => {
  const list = "photo_0000001.webp\nphoto_0000002.webp\nphoto_0000005.webp\n";
  const plan = planPhotoMaintenance(photoState({ lists: { 2025: { r2: list, kv: list } } }));
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.notFound, [{ year: "2025", missing: ["photo_0000005.webp"] }]);
});

test("ảnh: list thiếu file và có ảnh lạc → báo notFound, xóa ảnh lạc, list giữ nguyên", () => {
  const list = "photo_0000001.webp\nphoto_0000005.webp\n";
  const state = photoState({ lists: { 2025: { r2: list, kv: list } } });
  state.r2Keys.push("activity/2025/photo_0000006.png");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.live.deleteR2, ["activity/2025/photo_0000002.webp", "activity/2025/photo_0000006.png"]);
  assert.deepEqual(plan.findings.notFound, [{ year: "2025", missing: ["photo_0000005.webp"] }]);
});

test("ảnh: R2/KV lệch — KV list cũ → đồng bộ KV trên Khách; R2 list thiếu → chép KV sang R2", () => {
  const full = "photo_0000001.webp\nphoto_0000002.webp\n";
  const a = planPhotoMaintenance(photoState({ lists: { 2025: { r2: full, kv: "photo_0000001.webp\n" } } }));
  assert.deepEqual(a.draft, []);
  assert.deepEqual(a.live.putKv, [{ key: "activity/2025/list", body: full }]);
  const b = planPhotoMaintenance(photoState({ yearsR2: null, lists: { 2025: { r2: null, kv: full } } }));
  assert.deepEqual(b.draft, []);
  assert.deepEqual(b.live.putR2.map((row) => row.key).sort(), ["activity/2025/_list.txt", "activity/_years.txt"]);
});

test("ảnh: idempotent — áp kết quả xóa rồi chạy lại thì không còn gì", () => {
  const state = photoState();
  state.r2Keys.push("activity/2025/photo_0000004.webp");
  const first = planPhotoMaintenance(state);
  const next = structuredClone(state);
  next.r2Keys = next.r2Keys.filter((key) => !first.live.deleteR2.includes(key));
  const second = planPhotoMaintenance(next);
  assert.deepEqual(second.draft, []);
  noLive(second);
  assert.deepEqual(second.findings, { restored: [], notFound: [], synced: [], invalidFiles: [], deleted: [], keptNoList: [], keptDraft: [] });
});

test("bài: idempotent — áp kết quả phục hồi như sau xuất bản rồi chạy lại thì không còn gì", () => {
  const state = {
    indexR2: idx(["001"], 2),
    indexKv: idx(["001"], 2),
    r2Keys: ["essays/001/_meta.json", "essays/001/001-a.txt", "essays/001/001-b.webp", "essays/004/004-a.txt", "essays/006/_meta.json", "essays/006/006-a.txt"],
    kvKeys: ["essays/001/meta", "essays/006/meta"],
    metaR2: { "001": meta("A", ["001-a.txt"]), "006": meta("Sáu", ["006-a.txt", "006-x.txt"]) },
    metaKv: { "001": meta("A", ["001-a.txt"]), "006": meta("Sáu", ["006-a.txt", "006-x.txt"]) },
    today: "14/12/2026",
  };
  const first = planEssayMaintenance(state);
  assert.equal(first.findings.restored.length, 3);
  const next = structuredClone(state);
  for (const row of first.draft) {
    if (!next.r2Keys.includes(row.r2Key)) next.r2Keys.push(row.r2Key);
    if (!next.kvKeys.includes(row.kvKey)) next.kvKeys.push(row.kvKey);
    if (row.r2Key === "essays/_index.json") { next.indexR2 = row.body; next.indexKv = row.body; continue; }
    const id = row.r2Key.split("/")[1];
    next.metaR2[id] = row.body;
    next.metaKv[id] = row.body;
  }
  const second = planEssayMaintenance(next);
  assert.deepEqual(second.draft, []);
  noLive(second);
  assert.deepEqual(second.findings.restored, []);
  assert.deepEqual(second.findings.notFound, []);
});

/* —— Bộ đếm chung (15/12/2026): tên 7 chữ số, kiểm tra ở Bảo trì —— */
import { planCounterMaintenance } from "./maintenance-plan.mjs";

test("bộ đếm: thấp hơn số lớn nhất theo danh sách → sửa thẳng Khách, không nháp, không bao giờ hạ", () => {
  const plan = planCounterMaintenance({
    counters: { essay: '{"next":9}', "essay-image": '{"next":3}', "essay-text": '{"next":99}', photo: '{"next":5}' },
    needs: { essay: 4, "essay-image": 7, "essay-text": 12, photo: 50 },
  });
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.counters, [
    { kind: "essay-image", from: 3, to: 8, created: false },
    { kind: "photo", from: 5, to: 51, created: false },
  ]);
  assert.deepEqual(plan.live.putR2.map((row) => [row.key, row.body]), [
    ["counters/essay-image.json", '{"next":8}'],
    ["counters/photo.json", '{"next":51}'],
  ]);
});

test("bộ đếm: thiếu → tạo lại (kể cả kho trống, từ 1); hỏng hoặc bằng số lớn nhất → sửa", () => {
  const ok = { essay: '{"next":1}', "essay-image": '{"next":1}', "essay-text": '{"next":1}' };
  const at = (counters, needs) => planCounterMaintenance({ counters: { ...ok, ...counters }, needs }).findings.counters;
  assert.deepEqual(at({ photo: null }, { photo: 1 }), [{ kind: "photo", from: null, to: 2, created: true }]);
  assert.deepEqual(at({ photo: "{hỏng" }, { photo: 1 }), [{ kind: "photo", from: null, to: 2, created: false }]);
  assert.deepEqual(at({ photo: '{"next":1}' }, { photo: 1 }), [{ kind: "photo", from: 1, to: 2, created: false }]);
  assert.deepEqual(at({ photo: '{"next":2}' }, { photo: 1 }), []);
  const empty = planCounterMaintenance({ counters: {}, needs: {} });
  assert.deepEqual(empty.findings.counters.map((row) => [row.kind, row.to, row.created]), [
    ["essay", 1, true],
    ["essay-image", 1, true],
    ["essay-text", 1, true],
    ["photo", 1, true],
  ]);
});

/* File lạ trong activity/{năm}/ (15/12/2026): chỉ báo, không phục hồi, không xoá, không đổi tên. */
test("ảnh: file tên lạ, kể cả ảnh thật, chỉ báo invalidFiles; không đưa vào Nháp, không xoá", () => {
  const state = photoState();
  state.r2Keys.push(
    "activity/2025/IMG_1234.jpg",
    "activity/2025/notes.txt",
    "activity/2025/photo_123.webp",
    "activity/2025/_meta.json",
    "activity/2024/abc.png",
    "activity/2024/sub/x.webp"
  );
  const plan = planPhotoMaintenance(state);
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.restored, []);
  assert.deepEqual(plan.findings.invalidFiles, [
    { year: "2024", names: ["abc.png", "sub/x.webp"] },
    { year: "2025", names: ["IMG_1234.jpg", "notes.txt", "photo_123.webp"] },
  ]);
});

test("ảnh: ảnh lạc đúng tên photo_ bị xóa; ảnh tên lạ cùng năm chỉ báo, không xóa", () => {
  const state = photoState();
  state.r2Keys.push("activity/2025/photo_0000007.webp", "activity/2025/IMG_9.jpg");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.live.deleteR2, ["activity/2025/photo_0000007.webp"]);
  assert.deepEqual(plan.findings.invalidFiles, [{ year: "2025", names: ["IMG_9.jpg"] }]);
});

test("ảnh: năm chỉ có file tên lạ → không thêm năm vào danh sách năm", () => {
  const state = photoState();
  state.r2Keys.push("activity/2023/DSC_1.jpg");
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.invalidFiles, [{ year: "2023", names: ["DSC_1.jpg"] }]);
});
