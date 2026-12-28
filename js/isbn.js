// 見分けにくい文字が多いのでコードポイントで書く: - ‐ ‑ – — − ー
const SEPARATORS = /[\s\-\u2010\u2011\u2013\u2014\u2212\u30FC]/g;

// NFKC で全角の英数字は半角になる
function clean(input) {
  return input.normalize("NFKC").replace(SEPARATORS, "").replace(/^ISBN/i, "").toUpperCase();
}

function isbn13CheckDigit(first12) {
  const sum = [...first12].reduce((total, digit, i) => total + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

function hasValidIsbn10CheckDigit(isbn10) {
  const sum = [...isbn10].reduce((total, char, i) => total + (char === "X" ? 10 : Number(char)) * (10 - i), 0);
  return sum % 11 === 0;
}

export function normalizeIsbn(input) {
  const code = clean(input);

  if (/^\d{13}$/.test(code)) {
    if (!/^97[89]/.test(code)) return { ok: false, reason: "prefix" };
    if (isbn13CheckDigit(code.slice(0, 12)) !== code[12]) return { ok: false, reason: "checksum" };
    return { ok: true, isbn13: code };
  }

  if (/^\d{9}[\dX]$/.test(code)) {
    if (!hasValidIsbn10CheckDigit(code)) return { ok: false, reason: "checksum" };
    const first12 = "978" + code.slice(0, 9);
    return { ok: true, isbn13: first12 + isbn13CheckDigit(first12) };
  }

  return { ok: false, reason: "length" };
}

// 打ち間違いも書名検索に回さず誤りを知らせたいので、桁数が少し違っていても true にする
export function looksLikeIsbn(input) {
  return /^\d{8,}[\dX]$/.test(clean(input));
}
