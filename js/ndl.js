import { normalizeIsbn } from "./isbn.js";

const ENDPOINT = "https://ndlsearch.ndl.go.jp/api/opensearch";
const DATASET = "iss-ndl-opac"; // 国立国会図書館蔵書
const MAX_RESULTS = 20;
// 中継サーバーは Origin なしの要求への応答（CORSヘッダーなし）を同じURLに使い回すので、
// ブラウザ以外からの呼び出しとURLが重ならないようにする。この引数付きのURLはブラウザ以外から呼ばない
const APP = "book-stock-links";

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeEntities(text) {
  return text.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|(amp|lt|gt|quot|apos));/g, (_, hex, decimal, name) =>
    name ? NAMED_ENTITIES[name] : String.fromCodePoint(parseInt(hex ?? decimal, hex ? 16 : 10)));
}

// DOMParser は Node にないので正規表現で読む
function textsOf(item, tag) {
  const element = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "g");
  return [...item.matchAll(element)].map((match) => decodeEntities(match[1]).trim());
}

const firstTextOf = (item, tag) => textsOf(item, tag)[0] ?? "";

function isbn13Of(item) {
  // xsi:type が dcndl:ISBN と dcndl:ISBN13 のどちらでも読む。他の番号は検査数字の確認で落ちる
  const identifiers = item.matchAll(/<dc:identifier xsi:type="dcndl:ISBN(?:13)?">([^<]*)</g);
  for (const [, value] of identifiers) {
    const result = normalizeIsbn(value);
    if (result.ok) return result.isbn13;
  }
  return "";
}

// 「宮島, 未奈」は日本語では読みにくいのでつなげる。「Boswell, Dustin」は姓と名の区切りが要るので残す
const JAPANESE_NAME = /^([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+),\s*([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]+)$/u;

function authorOf(item) {
  const withoutYears = firstTextOf(item, "dc:creator").replace(/,\s*\d{4}-(\d{4})?(\s.*)?$/, "");
  return withoutYears.replace(JAPANESE_NAME, "$1$2");
}

function parseBook(item) {
  return {
    isbn13: isbn13Of(item),
    title: firstTextOf(item, "dc:title"),
    volume: firstTextOf(item, "dcndl:volume"),
    author: authorOf(item),
    publisher: firstTextOf(item, "dc:publisher"),
    year: firstTextOf(item, "dcterms:issued").match(/\d{4}/)?.[0] ?? "",
  };
}

export function parseBooks(xml) {
  const books = new Map();
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const book = parseBook(item);
    if (book.isbn13 && !books.has(book.isbn13)) books.set(book.isbn13, book);
  }
  return [...books.values()];
}

const comparable = (text) => text.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");

function matchRank(title, query) {
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (title.includes(query)) return 2;
  return 3;
}

export function rankBooks(books, query) {
  const wanted = comparable(query);
  const rank = (book) => matchRank(comparable(book.title), wanted);
  return [...books]
    .sort((a, b) => rank(a) - rank(b) || b.year.localeCompare(a.year))
    .slice(0, MAX_RESULTS);
}

export function createNdlClient({ fetchFn = fetch, timeoutMs = 30000 } = {}) {
  const waitingSearches = [];
  const waitingLookups = [];
  const lookups = new Map(); // isbn13 → 終わっていないISBN検索
  let busy = false;

  async function request(params) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${ENDPOINT}?${new URLSearchParams({ ...params, app: APP })}`;
      const response = await fetchFn(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`国立国会図書館サーチの応答が異常です (HTTP ${response.status})`);
      const body = await response.text();
      if (!/<rss[\s>]/.test(body)) throw new Error("国立国会図書館サーチの応答が RSS ではありません");
      return parseBooks(body);
    } finally {
      clearTimeout(timer);
    }
  }

  // API が同時接続を控えるよう求めているので、前の通信が終わってから次を始める。
  // 書名検索は本人が結果を待っているので、待っているISBN検索より先にする
  async function runNext() {
    if (busy) return;
    const run = waitingSearches.shift() ?? waitingLookups.shift();
    if (!run) return;
    busy = true;
    await run();
    busy = false;
    runNext();
  }

  function enqueue(waiting, params) {
    return new Promise((resolve, reject) => {
      waiting.push(() => request(params).then(resolve, reject));
      runNext();
    });
  }

  async function lookUp(isbn13) {
    const [book] = await enqueue(waitingLookups, { isbn: isbn13, dpid: DATASET, cnt: "5" });
    // 複数のISBNを持つ本でも、登録するのは指定された番号にする
    return book ? { ...book, isbn13 } : null;
  }

  return {
    async searchByTitle(title) {
      const books = await enqueue(waitingSearches, { title, dpid: DATASET, mediatype: "books", cnt: "50" });
      return rankBooks(books, title);
    },
    // 登録直後の検索と調べ直しが重なっても、同じ本の通信は1回にする
    findByIsbn(isbn13) {
      if (!lookups.has(isbn13)) {
        lookups.set(isbn13, lookUp(isbn13).finally(() => lookups.delete(isbn13)));
      }
      return lookups.get(isbn13);
    },
  };
}
