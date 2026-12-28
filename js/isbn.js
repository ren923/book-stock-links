// 見分けにくい文字が多いのでコードポイントで書く: - ‐ ‑ ‒ – — ― − ー
// \p{Cf} は、書店のページから貼り付けたときに混ざる、文字の向きの指定など見えない文字
const SEPARATORS = /[\s\p{Cf}\-\u2010-\u2015\u2212\u30FC]/gu;

// 区切りを消した後の形に合わせる（"ISBN-13: " は "ISBN13:"）。
// コロンがないと 10 と 13 は番号の先頭かもしれないので、残りの桁数が合うときだけ見出しとみなす
const LABEL = /^ISBN(?:1[03]:|:|13(?=\d{13}$)|10(?=\d{9}[\dX]$))?/i;

// NFKC で全角の英数字とコロンは半角になる
function clean(input) {
  return input.normalize("NFKC").replace(SEPARATORS, "").replace(LABEL, "").toUpperCase();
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
