import { formatDistance, mapUrl, nearestShops } from "./shops.js";
import { STORES } from "./stores.js";

const LIMIT_KM = 20;
const PAGE_SIZE = 10;
const LOADING = "近くの書店を探しています。位置情報の許可を求められたら、許可してください。";
const DENIED = "位置情報が許可されていません。ブラウザの設定で許可するか、「ほかの書店で調べる」を使ってください。";
const NO_POSITION = "現在地を取得できませんでした。もう一度押すか、「ほかの書店で調べる」を使ってください。";
const NO_SHOPS = "店の一覧を読み込めませんでした。電波のよい場所で、もう一度押してください。";
const NONE_NEARBY = `${LIMIT_KM}km以内に、登録のある大手書店が見つかりませんでした。`;
const GUIDE = "店を押すと、そのチェーンの在庫ページが開きます。その中から店名を探してください。";

const storeOf = (id) => STORES.find((store) => store.id === id);

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function externalLink(className, url) {
  const link = element("a", className);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer"; // 公開URLに含まれるユーザー名を書店に送らない
  return link;
}

let shopsPromise;
function loadShops() {
  shopsPromise ??= fetch("./data/shops.json")
    .then((response) => {
      if (!response.ok) throw new Error(`shops.json: ${response.status}`);
      return response.json();
    })
    .then((data) => data.shops)
    .catch((error) => {
      shopsPromise = undefined; // 次に押したときに読み直す
      throw error;
    });
  return shopsPromise;
}

// 現在地は距離の計算にだけ使い、保存も送信もしない
function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("位置情報を使えません"));
    navigator.geolocation.getCurrentPosition((position) => resolve(position.coords), reject, {
      maximumAge: 60000,
      timeout: 20000,
    });
  });
}

function shopRow(shop, isbn13) {
  const store = storeOf(shop.chain);
  const row = element("li", "shop");
  const main = store.url ? externalLink("shop-main", store.url(isbn13)) : element("div", "shop-main unavailable");
  main.append(element("span", "shop-name", shop.name), element("span", "hint", store.hint ?? store.unavailable));
  const map = externalLink("shop-map", mapUrl(shop));
  map.append(element("span", "", formatDistance(shop.km)), element("span", "hint", "地図"));
  map.setAttribute("aria-label", `${shop.name}の地図（${formatDistance(shop.km)}）`);
  row.append(main, map);
  return row;
}

function showShops(panel, shops, isbn13) {
  const list = element("ul", "shops");
  const more = element("button", "more", "もっと見る");
  more.type = "button";
  let shown = 0;
  const showNext = () => {
    const rows = shops.slice(shown, shown + PAGE_SIZE).map((shop) => shopRow(shop, isbn13));
    list.append(...rows);
    shown += rows.length;
    more.hidden = shown >= shops.length;
    return rows[0];
  };
  more.addEventListener("click", () => showNext().querySelector("a").focus({ preventScroll: true }));
  showNext();
  panel.replaceChildren(element("p", "panel-text", GUIDE), list, more);
}

async function search(panel, isbn13) {
  const say = (text) => panel.replaceChildren(element("p", "panel-text", text));
  say(LOADING);
  let position;
  try {
    position = await currentPosition();
  } catch (error) {
    return say(error.code === 1 ? DENIED : NO_POSITION);
  }
  let shops;
  try {
    shops = nearestShops(await loadShops(), position, LIMIT_KM);
  } catch {
    return say(NO_SHOPS);
  }
  if (shops.length) showShops(panel, shops, isbn13);
  else say(NONE_NEARBY);
}

export function createNearby(isbn13) {
  const button = element("button", "nearby", "近くの書店");
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  const panel = element("div", "nearby-panel");
  panel.setAttribute("aria-live", "polite");
  panel.hidden = true;

  let searching = false;
  button.addEventListener("click", async () => {
    if (searching) return;
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (!open) return;
    searching = true;
    await search(panel, isbn13); // 移動していることがあるので、開くたびに探し直す
    searching = false;
  });
  return [button, panel];
}
