import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chainOf, formatDistance, mapUrl, nearestShops, toShops } from "../js/shops.js";
import { STORES } from "../js/stores.js";

const node = (name, lat, lon, tags = {}) => ({ type: "node", lat, lon, tags: { name, ...tags } });

test("店名から大手書店のチェーンを見分ける", () => {
  const cases = {
    "MARUZEN&ジュンク堂書店": "maruzen-junkudo",
    丸善: "maruzen-junkudo",
    紀伊国屋書店: "kinokuniya",
    紀伊國屋書店: "kinokuniya",
    未来屋書店: "miraiya",
    アシーネ: "miraiya",
    有隣堂: "yurindo",
    三省堂書店: "sanseido",
    くまざわ書店: "kumazawa",
    "BOOK 1st. (ブックファースト)": "book1st",
    "高知蔦屋書店": "tsutaya",
    "Tsutaya Bookstore": "tsutaya",
  };
  for (const [name, chain] of Object.entries(cases)) assert.equal(chainOf(name), chain, name);
  for (const name of ["アニメイト新宿", "ゲオ", "早稲田大学生協", "ブックオフ＆TSUTAYA", "町の本屋"]) {
    assert.equal(chainOf(name), null, name);
  }
});

test("大学内の売店は除き、駅名などの「大学」は残す", () => {
  const shops = toShops([
    node("丸善", 35, 135, { branch: "京都産業大学店" }),
    node("三省堂書店杏林大学売店", 35.1, 135),
    node("くまざわ書店", 35.2, 135, { branch: "駒沢大学駅前店" }),
    node("くまざわ書店", 35.3, 135, { branch: "大泉学園店" }),
  ]);
  assert.deepEqual(shops.map((s) => s[1]), ["くまざわ書店 駒沢大学駅前店", "くまざわ書店 大泉学園店"]);
});

test("支店名を補い、同じ店の重複をまとめ、ブランド名だけでは拾わない", () => {
  const shops = toShops([
    node("紀伊國屋書店", 34.70001, 135),
    { type: "way", center: { lat: 34.7, lon: 135 }, tags: { name: "紀伊國屋書店", branch: "梅田本店" } },
    node("ブックファースト三国店", 34.75, 135, { branch: "三国店" }),
    node("スギ薬局", 34.8, 135, { brand: "TSUTAYA" }),
  ]);
  assert.deepEqual(shops, [
    ["kinokuniya", "紀伊國屋書店 梅田本店", 34.7, 135],
    ["book1st", "ブックファースト三国店", 34.75, 135],
  ]);
});

test("近い順に、範囲内の店だけを返す", () => {
  const shops = [
    ["yurindo", "遠い店", 36.5, 139.7],
    ["sanseido", "2番目", 35.71, 139.7],
    ["kumazawa", "1番目", 35.7, 139.7],
  ];
  const result = nearestShops(shops, { latitude: 35.69, longitude: 139.7 }, 20);
  assert.deepEqual(result.map((s) => [s.chain, s.name]), [["kumazawa", "1番目"], ["sanseido", "2番目"]]);
  assert.ok(Math.abs(result[0].km - 1.11) < 0.02);
});

test("距離の表示と地図のリンク", () => {
  assert.equal(formatDistance(0.234), "約230m");
  assert.equal(formatDistance(0.996), "約1.0km");
  assert.equal(formatDistance(2.94), "約2.9km");
  assert.equal(mapUrl({ lat: 34.7, lon: 135.5 }), "https://www.google.com/maps/search/?api=1&query=34.7,135.5");
});

test("収録した一覧は、登録済みのチェーンと日本の座標だけ", async () => {
  const { shops } = JSON.parse(await readFile(new URL("../data/shops.json", import.meta.url), "utf8"));
  const ids = new Set(STORES.map((s) => s.id));
  assert.ok(shops.length > 500);
  for (const [chain, name, lat, lon] of shops) {
    assert.ok(ids.has(chain) && name && lat > 20 && lat < 46 && lon > 122 && lon < 154, name);
  }
});
