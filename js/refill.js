// 書名が入らなかった本を、あとで調べ直すための判断

const LIMIT = 3;
const RECHECK_DAYS = 30;
const MIN_INTERVAL_MS = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;

// 端末の日付で数えるので toISOString（UTC）は使わない
function dateOf(now) {
  const pad = (number) => String(number).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function wasCheckedRecently({ checkedAt }, today) {
  if (!checkedAt) return false;
  const days = (Date.parse(today) - Date.parse(checkedAt)) / DAY_MS;
  return days >= 0 && days < RECHECK_DAYS;
}

export function booksToRefill(books, today) {
  return books.filter((book) => !book.title && !wasCheckedRecently(book, today)).slice(0, LIMIT);
}

// 書名が得られなかった本は調べた日を残し、次から別の本の枠を塞がないようにする
export function detailsToSave(found, now) {
  return found?.title ? found : { ...found, checkedAt: dateOf(now) };
}

export function createRefill({ getBooks, lookUp, now = () => new Date() }) {
  let running = false;
  let finishedAt = -Infinity;

  return async function refill() {
    if (running || now() - finishedAt <= MIN_INTERVAL_MS) return;
    running = true;
    try {
      for (const { isbn13 } of booksToRefill(getBooks(), dateOf(now()))) await lookUp(isbn13);
    } catch {
      // 提供元の混雑や圏外が考えられるので、残りは次の回に任せる
    } finally {
      running = false;
      finishedAt = now().getTime();
    }
  };
}
