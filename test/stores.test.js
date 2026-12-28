import { test } from "node:test";
import assert from "node:assert/strict";
import { STORES } from "../js/stores.js";

test("書店のリンク", () => {
  assert.deepEqual(STORES.map((s) => [s.label, s.url("9784101010014")]), [
    ["近くの書店", "https://demo.openbs.jp/9784101010014/"],
    ["丸善ジュンク堂", "https://www.maruzenjunkudo.co.jp/pages/shoplist?product=9784101010014"],
    ["紀伊國屋", "https://www.kinokuniya.co.jp/f/dsg-01-9784101010014"],
  ]);
});
