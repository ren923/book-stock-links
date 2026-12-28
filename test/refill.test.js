import { test } from "node:test";
import assert from "node:assert/strict";
import { booksToRefill, detailsToSave, createRefill } from "../js/refill.js";

const TODAY = "2026-12-28";
const empty = (isbn13, checkedAt) => ({ isbn13, title: "", ...(checkedAt && { checkedAt }) });
const isbnsOf = (books) => books.map((book) => book.isbn13);

test("調べ直すのは書名が空の本だけで、一覧の順（新しい順）に最大3冊", () => {
  const books = [empty("1"), { isbn13: "2", title: "本" }, empty("3"), empty("4"), empty("5")];
  assert.deepEqual(isbnsOf(booksToRefill(books, TODAY)), ["1", "3", "4"]);
});

test("見つからなかった本は30日間外し、その分は別の本を調べる", () => {
  const books = [
    empty("今日", "2026-12-28"),
    empty("29日前", "2026-11-29"),
    empty("30日前", "2026-11-28"),
    empty("未確認1"),
    empty("未確認2"),
  ];
  assert.deepEqual(isbnsOf(booksToRefill(books, TODAY)), ["30日前", "未確認1", "未確認2"]);
});

test("端末の時計が狂って未来の日付が残っていても、調べ直しの対象に戻る", () =>
  assert.deepEqual(isbnsOf(booksToRefill([empty("1", "2030-01-01")], TODAY)), ["1"]));

test("見つかった本はそのまま、見つからない本や書名のない本は調べた日を保存する", () => {
  const now = new Date(2026, 11, 28, 0, 30); // 日本時間では UTC の日付とずれる時刻
  const found = { isbn13: "1", title: "本", author: "著者" };
  assert.deepEqual(detailsToSave(found, now), found);
  assert.deepEqual(detailsToSave(null, now), { checkedAt: "2026-12-28" });
  assert.deepEqual(detailsToSave({ isbn13: "1", title: "", author: "著者" }, now),
    { isbn13: "1", title: "", author: "著者", checkedAt: "2026-12-28" });
});

function refillWith({ books = [empty("1"), empty("2"), empty("3")], fail = () => false } = {}) {
  const clock = { ms: new Date(2026, 11, 28, 12).getTime() };
  const started = [];
  const state = { running: 0, max: 0 };
  const refill = createRefill({
    getBooks: () => books,
    now: () => new Date(clock.ms),
    async lookUp(isbn13) {
      started.push(isbn13);
      state.max = Math.max(state.max, ++state.running);
      await null;
      state.running--;
      if (fail(isbn13)) throw new Error("HTTP 429");
    },
  });
  return { refill, clock, started, state };
}

test("1冊ずつ順に調べる", async () => {
  const { refill, started, state } = refillWith();
  await refill();
  assert.deepEqual(started, ["1", "2", "3"]);
  assert.equal(state.max, 1);
});

test("最初の失敗でその回は終える。例外は外に出さない", async () => {
  const { refill, started } = refillWith({ fail: (isbn13) => isbn13 === "2" });
  await refill();
  assert.deepEqual(started, ["1", "2"]);
});

test("実行中と、終わってから1分以内は走らせない", async () => {
  const { refill, clock, started } = refillWith({ books: [empty("1")] });
  await Promise.all([refill(), refill()]);
  assert.equal(started.length, 1);
  clock.ms += 60_000;
  await refill();
  assert.equal(started.length, 1);
  clock.ms += 1;
  await refill();
  assert.equal(started.length, 2);
});

test("失敗した回のあとも、1分を過ぎれば走る", async () => {
  const { refill, clock, started } = refillWith({ fail: () => true });
  await refill();
  clock.ms += 60_001;
  await refill();
  assert.deepEqual(started, ["1", "1"]);
});
