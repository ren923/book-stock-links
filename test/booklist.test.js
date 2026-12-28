import { test } from "node:test";
import assert from "node:assert/strict";
import { createBookList } from "../js/booklist.js";

const KEY = "book-stock-links/v1";

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    failingKeys: new Set(),
    getItem: (key) => data.get(key) ?? null,
    setItem(key, value) {
      if (this.failingKeys.has(key)) throw new Error("QuotaExceededError");
      data.set(key, String(value));
    },
  };
}

const book = (isbn13, title = "") => ({ isbn13, title, volume: "", author: "", publisher: "", year: "" });
const A = book("9784101061412", "本A");
const B = book("9784101061429", "本B");

test("追加した本は、作り直しても新しい順に残る", () => {
  const storage = fakeStorage();
  const list = createBookList(storage);
  assert.equal(list.add(A), true);
  assert.equal(list.add(B), true);
  assert.deepEqual(createBookList(storage).all(), [B, A]);
  assert.deepEqual(JSON.parse(storage.data.get(KEY)), [B, A]);
});

test("同じisbn13のaddはfalseを返し、1冊のまま", () => {
  const list = createBookList(fakeStorage());
  list.add(A);
  assert.equal(list.add(book(A.isbn13, "別の書名")), false);
  assert.deepEqual(list.all(), [A]);
});

test("updateDetailsは該当する本の書名などを埋める。削除済みの本は復活させない", () => {
  const list = createBookList(fakeStorage());
  list.add(book(A.isbn13));
  list.add(B);
  list.updateDetails(A.isbn13, A);
  assert.deepEqual(list.all(), [B, A]);

  list.remove(A.isbn13);
  list.updateDetails(A.isbn13, A);
  assert.deepEqual(list.all(), [B]);
});

test("updateDetailsは渡した項目だけを書き換える", () => {
  const list = createBookList(fakeStorage());
  list.add(A);
  list.updateDetails(A.isbn13, { checkedAt: "2026-12-28" });
  assert.deepEqual(list.all(), [{ ...A, checkedAt: "2026-12-28" }]);
});

test("removeは該当する本だけを消す", () => {
  const storage = fakeStorage();
  const list = createBookList(storage);
  list.add(A);
  list.add(B);
  list.remove(A.isbn13);
  assert.deepEqual(createBookList(storage).all(), [B]);
});

test("保存データが壊れていたら空で始め、元の文字列を book-stock-links/v1.broken に残す", () => {
  for (const broken of ["{こわれた", '{"a":1}', "[null]", '[{"title":"番号なし"}]']) {
    const storage = fakeStorage({ [KEY]: broken });
    const list = createBookList(storage);
    assert.deepEqual(list.all(), []);
    assert.equal(storage.data.get(`${KEY}.broken`), broken);
    list.add(A);
    assert.deepEqual(list.all(), [A]);
    assert.equal(storage.data.get(`${KEY}.broken`), broken);
  }
});

test("壊れたデータの控えが取れないうちは、上書きしない", () => {
  const storage = fakeStorage({ [KEY]: "{こわれた" });
  storage.failingKeys.add(`${KEY}.broken`);
  const list = createBookList(storage);
  assert.deepEqual(list.all(), []);
  assert.throws(() => list.add(A));
  assert.equal(storage.data.get(KEY), "{こわれた");
});

test("保存に失敗したら例外を投げ、all()は変わらない", () => {
  const storage = fakeStorage();
  const list = createBookList(storage);
  list.add(A);
  storage.failingKeys.add(KEY);
  assert.throws(() => list.add(B));
  assert.throws(() => list.remove(A.isbn13));
  assert.throws(() => list.updateDetails(A.isbn13, B));
  assert.deepEqual(list.all(), [A]);
});
