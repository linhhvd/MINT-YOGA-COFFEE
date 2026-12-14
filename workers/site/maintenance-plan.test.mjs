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
  return {
    yearsR2: "2025\n",
    yearsKv: "2025\n",
    r2Keys: ["activity/_years.txt", "activity/2025/_list.txt", "activity/2025/_meta.json", "activity/2025/0001.webp", "activity/2025/0002.webp"],
    lists: { 2025: { r2: "0001.webp\n0002.webp\n", kv: "0001.webp\n0002.webp\n" } },
    metas: { 2025: { r2: '{"nextId":3}', kv: '{"nextId":3}' } },
    ...over,
  };
}

test("ảnh: bản Khách sạch → không phát hiện gì", () => {
  const plan = planPhotoMaintenance(photoState());
  noLive(plan);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings, { restored: [], notFound: [], synced: [], metaFixed: [] });
});

test("ảnh: file không có trong list → thêm vào list Nháp; nextId năm sửa thẳng Khách", () => {
  const state = photoState();
  state.r2Keys.push("activity/2025/0009.mp4");
  const plan = planPhotoMaintenance(state);
  assert.equal(draftOf(plan, "activity/2025/_list.txt").body, "0001.webp\n0002.webp\n0009.mp4\n");
  assert.equal(draftOf(plan, "activity/2025/_list.txt").kvKey, "activity/2025/list");
  assert.equal(draftOf(plan, "activity/2025/_meta.json"), undefined);
  assert.deepEqual(plan.live.putR2, [{ key: "activity/2025/_meta.json", body: '{"nextId":10}', contentType: "application/json; charset=utf-8" }]);
  assert.deepEqual(plan.live.putKv, [{ key: "activity/2025/meta", body: '{"nextId":10}' }]);
  assert.equal(draftOf(plan, "activity/_years.txt"), undefined);
  assert.deepEqual(plan.findings.restored, [{ year: "2025", added: 1, yearAdded: false, dropped: [] }]);
  assert.deepEqual(plan.findings.metaFixed, [{ year: "2025", nextId: 10 }]);
});

test("ảnh: năm thiếu trong _years.txt và thiếu list → thêm năm + list + meta ở Nháp", () => {
  const state = photoState();
  state.r2Keys.push("activity/2023/0002.webp", "activity/2023/0001.webp");
  const plan = planPhotoMaintenance(state);
  assert.equal(draftOf(plan, "activity/_years.txt").body, "2025\n2023\n");
  assert.equal(draftOf(plan, "activity/2023/_list.txt").body, "0001.webp\n0002.webp\n");
  assert.equal(draftOf(plan, "activity/2023/_meta.json"), undefined);
  assert.equal(plan.live.putR2.find((row) => row.key === "activity/2023/_meta.json").body, '{"nextId":3}');
  assert.equal(plan.findings.restored[0].yearAdded, true);
});

test("ảnh: nextId giữ nguyên khi đã lớn hơn số ảnh; meta năm không còn ảnh không bị xoá", () => {
  const state = photoState({
    yearsR2: "2025\n2020\n",
    yearsKv: "2025\n2020\n",
    metas: { 2025: { r2: '{"nextId":40}', kv: '{"nextId":40}' }, 2020: { r2: '{"nextId":7}', kv: '{"nextId":7}' } },
    lists: { 2025: { r2: "0001.webp\n0002.webp\n", kv: "0001.webp\n0002.webp\n" }, 2020: { r2: "", kv: "" } },
  });
  state.r2Keys.push("activity/2020/_list.txt", "activity/2020/_meta.json", "activity/2025/0003.webp");
  const plan = planPhotoMaintenance(state);
  assert.equal(draftOf(plan, "activity/2025/_meta.json"), undefined);
  assert.deepEqual(plan.live.deleteR2, []);
  assert.deepEqual(plan.live.deleteKv, []);
  assert.equal(draftOf(plan, "activity/2025/_list.txt").body, "0001.webp\n0002.webp\n0003.webp\n");
});

test("ảnh: tên trong list mà file không có → not found; list không phục hồi thì không sửa", () => {
  const state = photoState({ lists: { 2025: { r2: "0001.webp\n0002.webp\n0005.webp\n", kv: "0001.webp\n0002.webp\n0005.webp\n" } }, metas: { 2025: { r2: '{"nextId":6}', kv: '{"nextId":6}' } } });
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.notFound, [{ year: "2025", missing: ["0005.webp"] }]);
});

test("ảnh: list phục hồi chỉ trỏ tới file có thật (bỏ tên thiếu file)", () => {
  const state = photoState({ lists: { 2025: { r2: "0001.webp\n0005.webp\n", kv: "0001.webp\n0005.webp\n" } }, metas: { 2025: { r2: '{"nextId":6}', kv: '{"nextId":6}' } } });
  const plan = planPhotoMaintenance(state);
  assert.equal(draftOf(plan, "activity/2025/_list.txt").body, "0001.webp\n0002.webp\n");
  assert.deepEqual(plan.findings.restored[0].dropped, ["0005.webp"]);
});

test("ảnh: thiếu meta năm có ảnh → tạo lại thẳng Khách (bộ đếm), không nháp", () => {
  const state = photoState({ metas: { 2025: { r2: null, kv: null } } });
  const plan = planPhotoMaintenance(state);
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.restored, []);
  assert.deepEqual(plan.findings.metaFixed, [{ year: "2025", nextId: 3 }]);
  assert.equal(plan.live.putKv[0].key, "activity/2025/meta");
});

test("ảnh: R2/KV lệch — KV list cũ → đồng bộ KV trên Khách; R2 list thiếu → chép KV sang R2", () => {
  const a = planPhotoMaintenance(photoState({ lists: { 2025: { r2: "0001.webp\n0002.webp\n", kv: "0001.webp\n" } } }));
  assert.deepEqual(a.draft, []);
  assert.deepEqual(a.live.putKv, [{ key: "activity/2025/list", body: "0001.webp\n0002.webp\n" }]);
  const b = planPhotoMaintenance(photoState({ yearsR2: null, lists: { 2025: { r2: null, kv: "0001.webp\n0002.webp\n" } } }));
  assert.deepEqual(b.draft, []);
  assert.deepEqual(b.live.putR2.map((row) => row.key).sort(), ["activity/2025/_list.txt", "activity/_years.txt"]);
});

test("ảnh: idempotent — áp kết quả phục hồi như sau xuất bản rồi chạy lại thì không còn gì", () => {
  const state = photoState();
  state.r2Keys.push("activity/2025/0004.webp", "activity/2022/0001.gif");
  const first = planPhotoMaintenance(state);
  const next = structuredClone(state);
  for (const row of first.live.putR2) {
    const m = row.key.match(/^activity\/(\d{4})\/_meta\.json$/);
    if (m) next.metas[m[1]] = { r2: row.body, kv: row.body };
  }
  for (const row of first.draft) {
    if (!next.r2Keys.includes(row.r2Key)) next.r2Keys.push(row.r2Key);
    if (row.r2Key === "activity/_years.txt") { next.yearsR2 = row.body; next.yearsKv = row.body; continue; }
    const m = row.r2Key.match(/^activity\/(\d{4})\/_(list|meta)/);
    const bucket = m[2] === "list" ? next.lists : next.metas;
    bucket[m[1]] = { r2: row.body, kv: row.body };
  }
  const second = planPhotoMaintenance(next);
  assert.deepEqual(second.draft, []);
  noLive(second);
  assert.deepEqual(second.findings, { restored: [], notFound: [], synced: [], metaFixed: [] });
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

/* —— Bộ đếm chung (14/12/2026) —— */
import { planCounterMaintenance } from "./maintenance-plan.mjs";

test("bộ đếm: thấp hơn số file lớn nhất (kể cả tên ảnh cũ 4 số) → sửa thẳng Khách", () => {
  const plan = planCounterMaintenance({
    counters: { "essay-image": '{"next":3}', "essay-text": '{"next":99}', photo: '{"next":5}' },
    r2Keys: ["essays/003/anh-00007.webp", "essays/003/003-anh.webp", "essays/004/van-ban-00012.txt", "activity/2019/0042.webp", "activity/2026/00030.mp4"],
  });
  assert.deepEqual(plan.draft, []);
  assert.deepEqual(plan.findings.counters, [
    { kind: "essay-image", from: 3, to: 8 },
    { kind: "photo", from: 5, to: 43 },
  ]);
  assert.deepEqual(plan.live.putR2.map((row) => [row.key, row.body]), [
    ["counters/essay-image.json", '{"next":8}'],
    ["counters/photo.json", '{"next":43}'],
  ]);
});

test("bộ đếm: chưa có khoá thì không báo (lần cấp đầu tự khởi tạo); hỏng thì sửa", () => {
  const a = planCounterMaintenance({ counters: {}, r2Keys: ["activity/2025/0001.webp"] });
  assert.deepEqual(a.findings.counters, []);
  const b = planCounterMaintenance({ counters: { photo: "{hỏng" }, r2Keys: ["activity/2025/0001.webp"] });
  assert.deepEqual(b.findings.counters, [{ kind: "photo", from: null, to: 2 }]);
});
