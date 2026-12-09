import assert from "node:assert/strict";
import test from "node:test";
import { planEssayMaintenance, planPhotoMaintenance } from "./maintenance-plan.mjs";

test("ảnh: list trống nhưng còn file thì viết lại list, không xóa file", () => {
  const plan = planPhotoMaintenance("", { 2024: "" }, [
    "activity/_years.txt",
    "activity/2024/0002.webp",
    "activity/2024/0001.webp",
  ]);
  assert.deepEqual(plan.deleteR2, []);
  assert.deepEqual(plan.listWrites, [{ year: "2024", body: "0001.webp\n0002.webp\n" }]);
  assert.equal(plan.yearsText, "2024\n");
});

test("ảnh: file không có trong list thì xóa, tên thiếu file thì giữ", () => {
  const plan = planPhotoMaintenance("2024\n", { 2024: "0001.webp\n0003.webp\n" }, [
    "activity/2024/_list.txt",
    "activity/2024/0001.webp",
    "activity/2024/0009.webp",
  ]);
  assert.deepEqual(plan.deleteR2, ["activity/2024/0009.webp"]);
  assert.deepEqual(plan.listWrites, []);
  assert.equal(plan.yearsText, null);
});

test("ảnh: năm không còn tên và không còn file thì gỡ", () => {
  const plan = planPhotoMaintenance("2024\n2020\n", { 2024: "0001.webp\n", 2020: "" }, [
    "activity/2024/0001.webp",
    "activity/2020/_list.txt",
    "activity/2020/_meta.json",
  ]);
  assert.deepEqual(plan.deleteR2, ["activity/2020/_list.txt", "activity/2020/_meta.json"]);
  assert.deepEqual(plan.deleteKv, ["activity/2020/list", "activity/2020/meta"]);
  assert.equal(plan.yearsText, "2024\n");
});

test("ảnh: không có list năm và không có file thì không xóa", () => {
  const plan = planPhotoMaintenance(null, {}, ["activity/_years.txt"]);
  assert.equal(plan.skipped, true);
  assert.deepEqual(plan.deleteR2, []);
});

test("bài: index rỗng mà còn file thì giữ", () => {
  const plan = planEssayMaintenance('{"nextId":38,"ids":[]}', {}, [
    "essays/_index.json",
    "essays/008/a.jpg",
  ], ["essays/008/meta", "essays/index"]);
  assert.equal(plan.skipped, true);
  assert.deepEqual(plan.deleteR2, []);
  assert.deepEqual(plan.deleteKv, []);
});

test("bài: không có trong index thì xóa, parts thiếu file thì giữ tên", () => {
  const plan = planEssayMaintenance(
    '{"nextId":38,"ids":["009"]}',
    { "009": '{"title":"A","date":"1/1/2026","parts":["009-van-ban.txt","009-anh.webp"]}' },
    [
      "essays/008/a.jpg",
      "essays/008/_meta.json",
      "essays/009/_meta.json",
      "essays/009/009-van-ban.txt",
      "essays/009/lac.webp",
    ],
    ["essays/008/meta", "essays/009/meta", "essays/index"]
  );
  assert.equal(plan.skipped, false);
  assert.deepEqual(plan.deleteR2, ["essays/008/a.jpg", "essays/008/_meta.json", "essays/009/lac.webp"]);
  assert.deepEqual(plan.deleteKv, ["essays/008/meta"]);
});

test("bài: có trong index mà mất meta thì không xóa file", () => {
  const plan = planEssayMaintenance('{"nextId":2,"ids":["001"]}', { "001": null }, [
    "essays/001/a.webp",
  ], ["essays/001/meta"]);
  assert.deepEqual(plan.deleteR2, []);
  assert.deepEqual(plan.deleteKv, []);
});

test("bài: index hỏng thì không xóa", () => {
  const plan = planEssayMaintenance("{", {}, ["essays/001/a.webp"], ["essays/001/meta"]);
  assert.equal(plan.skipped, true);
  assert.deepEqual(plan.deleteR2, []);
});
