// 大手書店の場所の一覧（data/shops.json）を OpenStreetMap から作り直す。
// 開店・閉店を反映したいときに手で実行する: node tools/update-shops.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { toShops } from "../js/shops.js";

const QUERY = `[out:json][timeout:120];
area["ISO3166-1"="JP"][admin_level=2]->.jp;
nwr["shop"="books"]["name"](area.jp);
out center tags;`;

const response = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: { "User-Agent": "book-stock-links" },
  body: new URLSearchParams({ data: QUERY }),
});
if (!response.ok) throw new Error(`取得できませんでした（${response.status}）`);
const { elements, osm3s } = await response.json();
const shops = toShops(elements);
// 混雑で途中までしか返らなかったときに、今の一覧を壊さない
if (shops.length < 500) throw new Error(`店が${shops.length}件しかないため、更新をやめました`);

const lines = shops.map((shop) => JSON.stringify(shop)).join(",\n");
const file = new URL("../data/shops.json", import.meta.url);
await mkdir(new URL(".", file), { recursive: true });
await writeFile(file, `{"source":"© OpenStreetMap contributors (ODbL)","date":"${osm3s.timestamp_osm_base.slice(0, 10)}","shops":[\n${lines}\n]}\n`);
console.log(`${shops.length}件を書き出しました`);
