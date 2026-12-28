import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { parseBooks, rankBooks, createNdlClient } from "../js/ndl.js";

const item = ({ title = "ノルウェイの森", creators = ["村上, 春樹, 1949-"], volume, publisher = "講談社", issued = "2004.9", isbns = ["4-06-274869-X"] } = {}) =>
  `<item><title>${title}</title><dc:title>${title}</dc:title>` +
  creators.map((c) => `<dc:creator>${c}</dc:creator>`).join("") +
  (volume ? `<dcndl:volume>${volume}</dcndl:volume>` : "") +
  (publisher ? `<dc:publisher>${publisher}</dc:publisher>` : "") +
  (issued ? `<dcterms:issued>${issued}</dcterms:issued>` : "") +
  isbns.map((i) => `<dc:identifier xsi:type="dcndl:ISBN">${i}</dc:identifier>`).join("") +
  "</item>";
const rss = (...items) => `<rss><channel><title>検索 - 国立国会図書館サーチ</title>${items.join("\n")}</channel></rss>`;
const b = (title, year) => ({ isbn13: title + year, title, volume: "", author: "", publisher: "", year });

test("1冊分を読み取る", () => assert.deepEqual(parseBooks(rss(item({ volume: "下" }))), [
  { isbn13: "9784062748698", title: "ノルウェイの森", volume: "下", author: "村上春樹", publisher: "講談社", year: "2004" }]));

test("ない項目は空文字", () => assert.deepEqual(parseBooks(rss(item({ creators: [], publisher: "", issued: "" }))), [
  { isbn13: "9784062748698", title: "ノルウェイの森", volume: "", author: "", publisher: "", year: "" }]));

test("著者は最初の1人で、末尾の生没年を除く", () => {
  const author = (...creators) => parseBooks(rss(item({ creators })))[0].author;
  assert.equal(author("夏目, 漱石, 1867-1916", "近藤, 浩一路, 1884-1962"), "夏目漱石");
  assert.equal(author("主婦の友社"), "主婦の友社");
  assert.equal(author("渡辺, 澄子, 1930- 近代日本文学"), "渡辺澄子");
});

test("著者の姓と名は、両方が日本語の文字だけならつなげる", () => {
  const author = (creator) => parseBooks(rss(item({ creators: [creator] })))[0].author;
  assert.equal(author("宮島, 未奈"), "宮島未奈");
  assert.equal(author("佐々木, マキ, 1946-"), "佐々木マキ");
  assert.equal(author("さくら, ももこ"), "さくらももこ");
  assert.equal(author("ヤマザキ, マリー"), "ヤマザキマリー");
  assert.equal(author("Boswell, Dustin"), "Boswell, Dustin");
  assert.equal(author("ロバート, Smith"), "ロバート, Smith");
});

test("ISBN13の項目や説明文のCDATAがあっても読み取る", () => {
  const xml = rss(
    "<item><description><![CDATA[<p><ul><li>タイトル：本</li></ul>]]></description><dc:title>本</dc:title>" +
    '<dc:identifier xsi:type="dcndl:NDLBibID">032685762</dc:identifier>' +
    '<dc:identifier xsi:type="dcndl:ISBN13">9784101010014</dc:identifier></item>');
  assert.deepEqual(parseBooks(xml).map((x) => [x.title, x.isbn13]), [["本", "9784101010014"]]);
});

test("ISBNがない本、ISBNが誤りの本は除く", () =>
  assert.deepEqual(parseBooks(rss(item({ isbns: [] }), item({ isbns: ["9784101010015"] }))), []));

test("同じISBNは1件にまとめる", () =>
  assert.equal(parseBooks(rss(item({ isbns: ["4-06-274869-X", "978-4-06-274869-8"] }), item({ isbns: ["9784062748698"] }))).length, 1));

test("&amp; などの文字参照を戻す", () =>
  assert.equal(parseBooks(rss(item({ title: "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&#39; &#x41; &amp;lt;" })))[0].title,
    `A & B <C> "D" 'E' A &lt;`));

test("年: [2016] → 2016、c1985 → 1985、199705 → 1997、なし → 空", () => {
  for (const [issued, year] of [["[2016]", "2016"], ["c1985", "1985"], ["199705", "1997"], ["", ""]])
    assert.equal(parseBooks(rss(item({ issued })))[0].year, year);
});

test("完全一致、前方一致、部分一致、その他の順。同順位は新しい順", () => assert.deepEqual(
  rankBooks([b("赤い実", "2005"), b("贋作吾輩は猫である", "2003"), b("吾輩は猫であるが犬", "2022"),
             b("吾輩は猫である", "1990"), b("吾輩は猫である", "2016")], "吾輩は 猫である").map((x) => x.title + x.year),
  ["吾輩は猫である2016", "吾輩は猫である1990", "吾輩は猫であるが犬2022", "贋作吾輩は猫である2003", "赤い実2005"]));

test("全角と半角、大文字と小文字、記号の違いは無視して比べる", () => assert.deepEqual(
  rankBooks([b("別の本", "2020"), b("Ｗｅｂ・ＡＰＩ：", "2000")], "web api").map((x) => x.year), ["2000", "2020"]));

test("最大20件", () =>
  assert.equal(rankBooks(Array.from({ length: 25 }, (_, i) => b("本", String(2000 + i))), "本").length, 20));

const ok = (body) => ({ ok: true, status: 200, text: async () => body });
function clientReturning(body) {
  const urls = [];
  const client = createNdlClient({ fetchFn: async (url) => { urls.push(new URL(url)); return ok(body); } });
  return { client, urls };
}
const endpoint = "https://ndlsearch.ndl.go.jp/api/opensearch";

test("書名検索のURL", async () => {
  const { client, urls } = clientReturning(rss());
  await client.searchByTitle("A&B の本");
  assert.equal(urls[0].origin + urls[0].pathname, endpoint);
  assert.deepEqual(Object.fromEntries(urls[0].searchParams), { title: "A&B の本", dpid: "iss-ndl-opac", mediatype: "books", cnt: "50", app: "book-stock-links" });
});

test("書名検索の結果は並べ替えて返す", async () => {
  const { client } = clientReturning(rss(
    item({ title: "別の本", isbns: ["9784101010014"] }), item({ title: "森", isbns: ["9784062748698"] })));
  assert.deepEqual((await client.searchByTitle("森")).map((x) => x.title), ["森", "別の本"]);
});

test("ISBN検索のURL", async () => {
  const { client, urls } = clientReturning(rss());
  await client.findByIsbn("9784101010014");
  assert.equal(urls[0].origin + urls[0].pathname, endpoint);
  assert.deepEqual(Object.fromEntries(urls[0].searchParams), { isbn: "9784101010014", dpid: "iss-ndl-opac", cnt: "5", app: "book-stock-links" });
});

test("ISBN検索は指定したISBNの本を返す", async () => {
  // 複数のISBNを持つ本では、指定したものが先頭とは限らない
  const { client } = clientReturning(rss(item({ isbns: ["9784101010014", "9784062748698"] })));
  assert.equal((await client.findByIsbn("9784062748698")).isbn13, "9784062748698");
});

test("ISBN検索で見つからなければ null", async () =>
  assert.equal(await clientReturning(rss()).client.findByIsbn("9784101010014"), null));

test("同時に3回呼んでも、実行中の通信は常に1本", async () => {
  let running = 0, max = 0, calls = 0;
  const client = createNdlClient({ fetchFn: async () => {
    calls++;
    max = Math.max(max, ++running);
    await sleep(5);
    return { ok: true, text: async () => { await sleep(5); running--; return rss(); } };
  } });
  await Promise.all([client.searchByTitle("a"), client.findByIsbn("9784101010014"), client.searchByTitle("c")]);
  assert.deepEqual([calls, max], [3, 1]);
});

// 呼ばれた順に、検索語かISBNを order に残す
function clientRecordingOrder({ failOn } = {}) {
  const order = [];
  const state = { running: 0, max: 0 };
  const client = createNdlClient({ fetchFn: async (url) => {
    const { searchParams } = new URL(url);
    const wanted = searchParams.get("title") ?? searchParams.get("isbn");
    order.push(wanted);
    state.max = Math.max(state.max, ++state.running);
    await sleep(5);
    state.running--;
    if (wanted === failOn) throw new TypeError("圏外");
    return ok(rss(item()));
  } });
  return { client, order, state };
}

test("書名検索は、待っているISBN検索を追い越す。実行中の通信は中断せず、常に1本", async () => {
  const { client, order, state } = clientRecordingOrder();
  await Promise.all([
    client.findByIsbn("isbn1"), client.findByIsbn("isbn2"), client.findByIsbn("isbn3"),
    client.searchByTitle("書名1"), client.searchByTitle("書名2"),
  ]);
  assert.deepEqual(order, ["isbn1", "書名1", "書名2", "isbn2", "isbn3"]);
  assert.equal(state.max, 1);
});

test("追い越した書名検索が失敗しても、残りの列は進む", async () => {
  const { client, order, state } = clientRecordingOrder({ failOn: "書名1" });
  const lookups = [client.findByIsbn("isbn1"), client.findByIsbn("isbn2")];
  await assert.rejects(client.searchByTitle("書名1"), /圏外/);
  assert.equal((await Promise.all(lookups)).length, 2);
  assert.deepEqual(order, ["isbn1", "書名1", "isbn2"]);
  assert.equal(state.max, 1);
});

test("同じISBNを調べている間にもう一度呼んでも、通信は1回", async () => {
  const { client, order } = clientRecordingOrder();
  const [first, second] = await Promise.all([client.findByIsbn("isbn1"), client.findByIsbn("isbn1")]);
  assert.equal(first.title, "ノルウェイの森");
  assert.deepEqual(second, first);
  assert.deepEqual(order, ["isbn1"]);
  await client.findByIsbn("isbn1");
  assert.deepEqual(order, ["isbn1", "isbn1"]);
});

test("1本が失敗しても、次の呼び出しは成功する", async () => {
  let calls = 0;
  const client = createNdlClient({ fetchFn: async () => {
    if (++calls === 1) throw new TypeError("圏外");
    return ok(rss(item()));
  } });
  const first = client.searchByTitle("a"), second = client.searchByTitle("b");
  await assert.rejects(first, /圏外/);
  assert.equal((await second).length, 1);
});

// 本物の fetch と同じく、中断の合図が来たら失敗する
const slow = (ms) => (url, { signal }) => sleep(ms, ok(rss()), { signal });

test("HTTP 500 と時間切れは例外になる", async () => {
  const failing = createNdlClient({ fetchFn: async () => ({ ok: false, status: 500, text: async () => "" }) });
  await assert.rejects(failing.searchByTitle("a"), /500/);
  const late = createNdlClient({ fetchFn: slow(1000), timeoutMs: 20 });
  await assert.rejects(late.searchByTitle("a"), { name: "AbortError" });
});

test("時間切れは順番が来てから数える", async () => {
  const client = createNdlClient({ fetchFn: slow(100), timeoutMs: 250 });
  await Promise.all([client.searchByTitle("a"), client.searchByTitle("b"), client.searchByTitle("c")]);
});

test("RSSでない応答は、200でも例外になる", async () => {
  // 公衆Wi-Fiの接続画面などを「該当なし」と伝えないように
  const { client } = clientReturning("<!DOCTYPE html><html><body>ログインしてください</body></html>");
  await assert.rejects(client.searchByTitle("a"), /RSS/);
  await assert.rejects(client.findByIsbn("9784101010014"), /RSS/);
});

test("0件のRSSは、空の結果になる", async () => {
  const { client } = clientReturning(`<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel></channel></rss>`);
  assert.deepEqual(await client.searchByTitle("a"), []);
});
