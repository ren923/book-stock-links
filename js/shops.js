// 店の一覧は [チェーンのid, 店名, 緯度, 経度] の配列。id は stores.js の STORES と同じ

const CHAINS = [
  ["maruzen-junkudo", /ジュンク堂|^(ブックストア)?丸善|MARUZEN/i],
  ["kinokuniya", /紀伊[國国]屋/],
  ["miraiya", /未来屋書店|アシーネ/],
  ["yurindo", /有隣堂/],
  ["sanseido", /三省堂/],
  ["kumazawa", /くまざわ|^ACADEMIA$/],
  ["book1st", /ブックファースト|BOOK ?1st/i],
  ["tsutaya", /TSUTAYA|ツタヤ|蔦屋/i],
];
const EXCLUDED = /ブックオフ/;
const CAMPUS_SHOP = /大学(?!駅|前|通)/;
const SAME_SHOP_KM = 0.05;

export function chainOf(name) {
  if (EXCLUDED.test(name)) return null;
  return CHAINS.find(([, pattern]) => pattern.test(name))?.[0] ?? null;
}

export function distanceKm(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

// OpenStreetMap の要素を店の一覧にする（tools/update-shops.mjs から使う）
export function toShops(elements) {
  const shops = [];
  for (const { lat, lon, center, tags } of elements) {
    const chain = chainOf(tags.name);
    const name = tags.branch && !tags.name.includes(tags.branch) ? `${tags.name} ${tags.branch}` : tags.name;
    if (!chain || CAMPUS_SHOP.test(name)) continue;
    const round = (value) => Number(value.toFixed(5));
    const shop = [chain, name, round(lat ?? center.lat), round(lon ?? center.lon)];

    // 点と建物の両方で登録されている店は、名前の詳しいほうを残す
    const same = shops.findIndex((s) => s[0] === chain && distanceKm(s[2], s[3], shop[2], shop[3]) < SAME_SHOP_KM);
    if (same < 0) shops.push(shop);
    else if (name.length > shops[same][1].length) shops[same] = shop;
  }
  return shops;
}

export function nearestShops(shops, { latitude, longitude }, limitKm) {
  return shops
    .map(([chain, name, lat, lon]) => ({ chain, name, lat, lon, km: distanceKm(latitude, longitude, lat, lon) }))
    .filter((shop) => shop.km <= limitKm)
    .sort((a, b) => a.km - b.km);
}

export function formatDistance(km) {
  const meters = Math.round(km * 100) * 10;
  return meters < 1000 ? `約${meters}m` : `約${km.toFixed(1)}km`;
}

export const mapUrl = ({ lat, lon }) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
