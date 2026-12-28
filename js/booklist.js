export const STORAGE_KEY = "book-stock-links/v1";
const BROKEN_KEY = `${STORAGE_KEY}.broken`;

function parse(raw) {
  try {
    const books = JSON.parse(raw);
    const valid = Array.isArray(books) && books.every((book) => typeof book?.isbn13 === "string");
    return valid ? books : null;
  } catch {
    return null;
  }
}

export function createBookList(storage) {
  // 別のタブやホーム画面版が書き換えることがあるので、毎回読み直す
  function read() {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { books: [], broken: null };
    const books = parse(raw);
    return books ? { books, broken: null } : { books: [], broken: raw };
  }

  const keepBroken = (raw) => storage.setItem(BROKEN_KEY, raw);

  function change(edit) {
    const { books, broken } = read();
    // 控えが取れなければ例外になり、壊れたデータは上書きされずに残る
    if (broken !== null) keepBroken(broken);
    storage.setItem(STORAGE_KEY, JSON.stringify(edit(books)));
  }

  const has = (isbn13) => read().books.some((book) => book.isbn13 === isbn13);

  return {
    all() {
      const { books, broken } = read();
      if (broken !== null) {
        try {
          keepBroken(broken);
        } catch {
          // 表示は続ける。上書きの直前にもう一度控えを試みる
        }
      }
      return books;
    },
    add(book) {
      if (has(book.isbn13)) return false;
      change((books) => [book, ...books]);
      return true;
    },
    updateDetails(isbn13, details) {
      if (!has(isbn13)) return;
      change((books) => books.map((book) => (book.isbn13 === isbn13 ? { ...book, ...details, isbn13 } : book)));
    },
    remove(isbn13) {
      change((books) => books.filter((book) => book.isbn13 !== isbn13));
    },
  };
}
