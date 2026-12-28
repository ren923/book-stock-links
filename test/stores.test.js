import { test } from "node:test";
import assert from "node:assert/strict";
import { STORES } from "../js/stores.js";

test("書店のリンク", () => {
  assert.deepEqual(STORES.map((s) => [s.label, s.url("9784101010014")]), [
    ["近くの書店", "https://demo.openbs.jp/9784101010014/?viewName=instock"],
    ["ほんらぶ", "https://honlove-web.jp/shop/goods/search.aspx?product=9&keyword=9784101010014&search=x"],
    ["丸善ジュンク堂", "https://www.maruzenjunkudo.co.jp/pages/shoplist?product=9784101010014"],
    ["紀伊國屋", "https://www.kinokuniya.co.jp/f/dsg-01-9784101010014"],
    ["未来屋", "https://search.miraiyashoten.co.jp/neighborhood/9784101010014/"],
    ["有隣堂", "https://search.yurindo.bscentral.jp/item?ic=9784101010014"],
    ["三省堂", "https://www.books-sanseido.jp/booksearch/BookStockList.action?shopCode=&areaCode=&shoshiKubun=1&isbn=9784101010014"],
    ["くまざわ", "https://www.search.kumabook.com/kumazawa/html/products/list?name=9784101010014"],
  ]);
});

test("どの書店にも、開いた先での在庫の見方がある", () => {
  for (const store of STORES) assert.ok(store.hint, store.label);
});
