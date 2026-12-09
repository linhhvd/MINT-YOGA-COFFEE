import assert from "node:assert/strict";
import test from "node:test";
import {
  essayDeleteKeys,
  keptEssayIds,
  orphanEssayStorageKeys,
} from "./essay-cleanup.mjs";

const indexEmpty = '{\n  "nextId": 38,\n  "ids": []\n}\n';

test("bài không còn trong index thì file và meta là sót", () => {
  const drop = orphanEssayStorageKeys(indexEmpty, [
    "essays/_index.json",
    "essays/index",
    "essays/repaired-orphans-v1",
    "essays/008/07 Thả lỏng vai gáy.jpg",
    "essays/008/07 Thả lỏng vai gáy.txt",
    "essays/008/meta",
    "essays/037/meta",
  ]);
  assert.deepEqual(drop, [
    "essays/008/07 Thả lỏng vai gáy.jpg",
    "essays/008/07 Thả lỏng vai gáy.txt",
    "essays/008/meta",
    "essays/037/meta",
  ]);
});

test("bài còn trong index thì giữ file của bài đó", () => {
  const drop = orphanEssayStorageKeys('{"nextId":38,"ids":["008"]}', [
    "essays/008/a.webp",
    "essays/008/meta",
    "essays/009/meta",
  ]);
  assert.deepEqual(drop, ["essays/009/meta"]);
});

test("index hỏng thì không chọn key để xóa", () => {
  assert.equal(keptEssayIds("not-json"), null);
  assert.equal(orphanEssayStorageKeys("{", ["essays/008/meta"]), null);
  assert.equal(orphanEssayStorageKeys("{}", ["essays/008/meta"]), null);
});

test("xóa bài gỡ mọi file trong thư mục kể cả khi parts trống", () => {
  const plan = essayDeleteKeys("008", [
    "essays/008/07 Thả lỏng vai gáy.jpg",
    "essays/008/_meta.json",
    "essays/009/a.txt",
    "essays/_index.json",
  ]);
  assert.deepEqual(plan, {
    r2: ["essays/008/07 Thả lỏng vai gáy.jpg", "essays/008/_meta.json"],
    kv: ["essays/008/meta"],
  });
});
