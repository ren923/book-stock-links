import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeIsbn, looksLikeIsbn } from "../js/isbn.js";

const valid = [
  ["9784101010014", "9784101010014"],
  ["978-4-10-101001-4", "9784101010014"],
  ["4101010013", "9784101010014"],
  ["4-06-274869-X", "9784062748698"],
  ["4-06-274869-x", "9784062748698"],
  [" ISBN978-4-10-101001-4 ", "9784101010014"],
  ["９７８４１０１０１００１４", "9784101010014"],
  ["978‐4−10ー101001–4", "9784101010014"],
  ["979-10-323-0569-0", "9791032305690"],
  ["978\u20124\u201210\u2012101001\u20124", "9784101010014"],
  ["978\u20154\u201510\u2015101001\u20154", "9784101010014"],
];
for (const [input, isbn13] of valid)
  test(`正しい: ${input}`, () => assert.deepEqual(normalizeIsbn(input), { ok: true, isbn13 }));

const invalid = [
  ["1920193006300", "prefix"],
  ["9784101010015", "checksum"],
  ["4101010014", "checksum"],
  ["978410101001", "length"],
  ["", "length"],
];
for (const [input, reason] of invalid)
  test(`誤り: ${input}`, () => assert.deepEqual(normalizeIsbn(input), { ok: false, reason }));

test("ISBNらしい入力だけをISBNとして扱う", () => {
  for (const s of ["9784101010014", "4-06-274869-X", "978410101001", "1920193006300", "978\u20154\u201210\u2015101001\u20124"]) assert.equal(looksLikeIsbn(s), true);
  for (const s of ["1984", "吾輩は猫である", "2001年宇宙の旅", ""]) assert.equal(looksLikeIsbn(s), false);
});
