import { createBookList, STORAGE_KEY } from "./booklist.js";
import { looksLikeIsbn, normalizeIsbn } from "./isbn.js";
import { createNdlClient } from "./ndl.js";
import { createRefill, detailsToSave } from "./refill.js";
import { STORES } from "./stores.js";

const ISBN_ERRORS = {
  prefix: "これは本のISBNではないようです。978から始まる番号を入力してください。",
  length: "ISBNの桁数が合いません。10桁か13桁で入力してください。",
  checksum: "ISBNの数字がどこか違うようです。もう一度確認してください。",
};
const ALREADY_ADDED = "この本は登録済みです。";
const SEARCHING = "検索中です（20秒ほどかかることがあります）";
const NOT_FOUND = "見つかりませんでした。裏表紙のISBN（978から始まる番号）で登録してください。";
const SEARCH_FAILED = "検索できませんでした。時間をおいて試すか、ISBNで登録してください。";
const SAVE_FAILED = "この端末に保存できませんでした。";
const UNDO_MS = 5000;

const $ = (id) => document.getElementById(id);
const form = $("add-form");
const input = $("query");
const submitButton = $("submit");
const formMessage = $("form-message");
const searchStatus = $("search-status");
const candidates = $("candidates");
const candidateList = $("candidate-list");
const listHeading = $("list-heading");
const bookList = $("books");
const emptyNote = $("empty");
const notices = $("notices");

function openStorage() {
  try {
    return window.localStorage;
  } catch {
    // ブラウザの設定で保存領域に触れないときも画面は出し、登録時に保存失敗を知らせる
    return {
      getItem: () => null,
      setItem() {
        throw new Error("localStorage を使えません");
      },
    };
  }
}

const list = createBookList(openStorage());
const ndl = createNdlClient({ fetchFn: (url, options) => fetch(url, options) });
const cards = new Map(); // isbn13 → カードの要素
const deleted = new Map(); // 「元に戻す」を出している本
let searching = false;

function element(tag, className, text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

const headingOf = (book) => [book.title || book.isbn13, book.volume].filter(Boolean).join(" ");

// 画面より上に内容が増えても、見ている場所がずれないようにする（押し間違いを防ぐ）
function keepViewport(anchor, change) {
  if (!anchor) return change();
  const before = anchor.getBoundingClientRect().top;
  change();
  window.scrollBy(0, anchor.getBoundingClientRect().top - before);
}

// 伸び縮みするカードより下で、画面に見えている最初のカード
function firstVisibleCardBelow(card) {
  for (let next = card.nextElementSibling; next; next = next.nextElementSibling) {
    const { top, bottom } = next.getBoundingClientRect();
    if (bottom > 0) return top < window.innerHeight ? next : null;
  }
  return null;
}

function fillCard(card, book) {
  const heading = headingOf(book);
  card.querySelector(".book-title").textContent = heading;
  card.querySelector(".book-author").textContent = book.author;
  card.querySelector(".delete").setAttribute("aria-label", `${heading} を削除`);
  for (const link of card.querySelectorAll(".band a")) {
    link.setAttribute("aria-label", `${link.textContent}で ${heading} を開く`);
  }
}

function createCard(book) {
  const card = element("li", "card");

  const head = element("div", "card-head");
  const text = element("div", "card-text");
  text.append(element("h3", "book-title"), element("p", "book-author"));
  const deleteButton = element("button", "delete", "削除");
  deleteButton.type = "button";
  deleteButton.addEventListener("click", () => removeBook(book.isbn13));
  head.append(text, deleteButton);

  const band = element("div", "band");
  for (const store of STORES) {
    const link = element("a", "", store.label);
    link.href = store.url(book.isbn13);
    link.target = "_blank";
    link.rel = "noopener";
    band.append(link);
  }

  card.append(head, band);
  fillCard(card, book);
  cards.set(book.isbn13, card);
  return card;
}

function refreshViews() {
  emptyNote.hidden = cards.size > 0;
  for (const button of candidateList.querySelectorAll("button")) {
    button.querySelector(".added").textContent = cards.has(button.dataset.isbn13) ? "登録済み" : "";
  }
}

function showNotice(message, action) {
  const notice = element("div", action ? "notice" : "notice plain");
  notice.append(element("p", "", message));
  if (action) notice.append(action);
  // 続けて押すと積み重なって画面を覆うので、ボタンのない通知は最新の1件だけにする
  else notices.querySelector(".plain")?.remove();
  notices.append(notice);

  setTimeout(() => {
    // フォーカスごと消えると、キーボードで操作している位置が失われる
    if (notice.contains(document.activeElement)) listHeading.focus({ preventScroll: true });
    notice.remove();
  }, UNDO_MS);
  return notice;
}

function save(change, onFailure) {
  try {
    change();
    return true;
  } catch {
    onFailure();
    return false;
  }
}

const saveFailedInForm = () => (formMessage.textContent = SAVE_FAILED);
const saveFailedInNotice = () => showNotice(SAVE_FAILED);

function addBook(book, onFailure) {
  let added = false;
  const saved = save(() => (added = list.add(book)), onFailure);
  if (!saved) return "failed";
  if (!added) return "duplicate";
  cards.get(book.isbn13)?.remove(); // 別のタブで削除され、まだ反映していないカード
  bookList.prepend(createCard(book));
  refreshViews();
  return "added";
}

function removeBook(isbn13) {
  const book = list.all().find((item) => item.isbn13 === isbn13);
  if (!save(() => list.remove(isbn13), saveFailedInNotice)) return;
  cards.get(isbn13)?.remove(); // 別のタブの変更を反映して、もう消えていることがある
  cards.delete(isbn13);
  refreshViews();
  if (!book) return; // 別のタブで先に削除されていた

  deleted.set(isbn13, book);
  const undo = element("button", "undo", "元に戻す");
  undo.type = "button";
  const notice = showNotice(`「${headingOf(book)}」を削除しました`, undo);
  undo.addEventListener("click", () => {
    if (addBook(book, saveFailedInNotice) === "failed") return;
    deleted.delete(isbn13);
    notice.remove();
    listHeading.focus({ preventScroll: true });
  });
  setTimeout(() => {
    if (deleted.get(isbn13) === book) deleted.delete(isbn13);
  }, UNDO_MS);
  undo.focus({ preventScroll: true });
}

function applyDetails(isbn13, found) {
  const details = detailsToSave(found, new Date());
  // 調べている間に削除された本は戻さない。「元に戻す」が出ていれば、戻る内容にだけ反映する
  if (deleted.has(isbn13)) Object.assign(deleted.get(isbn13), details);
  list.updateDetails(isbn13, details);
  const card = cards.get(isbn13);
  if (card && found) keepViewport(firstVisibleCardBelow(card), () => fillCard(card, found));
}

async function fillNewBook(isbn13) {
  let found;
  try {
    found = await ndl.findByIsbn(isbn13);
  } catch {
    return; // ISBNを見出しにしたまま使える
  }
  save(() => applyDetails(isbn13, found), saveFailedInNotice);
}

function registerIsbn(text) {
  const result = normalizeIsbn(text);
  if (!result.ok) {
    formMessage.textContent = ISBN_ERRORS[result.reason];
    return;
  }
  const { isbn13 } = result;
  const book = { isbn13, title: "", volume: "", author: "", publisher: "", year: "" };
  const outcome = addBook(book, saveFailedInForm);
  if (outcome === "failed") return;
  input.value = "";
  updateSubmitButton();
  if (outcome === "duplicate") formMessage.textContent = ALREADY_ADDED;
  else fillNewBook(isbn13);
}

function chooseCandidate(book) {
  formMessage.textContent = "";
  const outcome = addBook(book, saveFailedInNotice);
  if (outcome === "duplicate") showNotice(ALREADY_ADDED);
  if (outcome === "added") showNotice(`「${headingOf(book)}」を登録しました`);
}

function createCandidate(book) {
  const button = element("button", "candidate");
  button.type = "button";
  button.dataset.isbn13 = book.isbn13;
  const publication = [book.publisher, book.year && `${book.year}年`].filter(Boolean).join("・");
  button.append(
    element("span", "book-title", headingOf(book)),
    element("span", "book-author", book.author),
    element("span", "publication", publication),
    element("span", "added"),
  );
  button.addEventListener("click", () => chooseCandidate(book));
  const item = element("li", "");
  item.append(button);
  return item;
}

function showCandidates(books) {
  candidateList.replaceChildren(...books.map(createCandidate));
  candidates.hidden = books.length === 0;
  refreshViews();
}

async function search(title) {
  searching = true;
  updateSubmitButton();
  showCandidates([]);
  searchStatus.textContent = SEARCHING;

  let books = [];
  let status;
  try {
    books = await ndl.searchByTitle(title);
    status = books.length ? `「${title}」の候補が${books.length}件あります。` : NOT_FOUND;
  } catch {
    status = SEARCH_FAILED;
  }

  searching = false;
  updateSubmitButton();
  // 候補は一覧より上に出るので、見出しが画面より上にあるときは一覧の位置を保つ
  const anchor = listHeading.getBoundingClientRect().top < 0 ? listHeading : null;
  keepViewport(anchor, () => {
    searchStatus.textContent = status;
    showCandidates(books);
  });
}

// 検索中でもISBNでの登録はできるようにする
function updateSubmitButton() {
  const isIsbn = looksLikeIsbn(input.value);
  submitButton.textContent = isIsbn ? "登録" : "検索";
  submitButton.disabled = searching && !isIsbn;
}

input.addEventListener("input", updateSubmitButton);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  formMessage.textContent = "";
  if (looksLikeIsbn(text)) registerIsbn(text);
  else if (!searching) search(text);
});

$("close-candidates").addEventListener("click", () => {
  showCandidates([]);
  searchStatus.textContent = "";
  listHeading.focus({ preventScroll: true });
});

// 保存されている一覧に画面を合わせる。残るカードは動かさず、入力欄には触れない
function renderList() {
  const books = list.all();
  const saved = new Set(books.map((book) => book.isbn13));
  for (const [isbn13, card] of cards) {
    if (saved.has(isbn13)) continue;
    card.remove();
    cards.delete(isbn13);
  }
  let position = bookList.firstElementChild;
  for (const book of books) {
    let card = cards.get(book.isbn13);
    if (card) fillCard(card, book);
    else card = createCard(book);
    if (card === position) position = card.nextElementSibling;
    else bookList.insertBefore(card, position);
  }
  refreshViews();
}

window.addEventListener("storage", (event) => {
  // key が null なのは、別のタブで保存領域が消されたとき
  if (event.key === STORAGE_KEY || event.key === null) renderList();
});

renderList();
updateSubmitButton();

// 提供元の混雑などで書名が入らなかった本は、次に開いたときや画面に戻ったときに調べ直す。失敗しても何も出さない
const refill = createRefill({
  getBooks: () => list.all(),
  lookUp: async (isbn13) => applyDetails(isbn13, await ndl.findByIsbn(isbn13)),
});
refill();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refill();
});
