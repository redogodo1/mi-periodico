import assert from "node:assert/strict";
import { test } from "node:test";
import { extractReadableExcerpt } from "./article-text";

const SENTENCE = "La placa nueva llega en enero con dos ranuras de memoria y un zócalo distinto. ";
const paragraphs = (n: number) => `<p>${SENTENCE}</p>`.repeat(n);
const SIDEBAR = "Una filtración de otra marca enseña sus tarjetas gráficas";

test("leaves out the headlines around the article", () => {
  const text = extractReadableExcerpt(
    `<ul><li>${SIDEBAR}</li></ul><article>${paragraphs(8)}</article><p>${SIDEBAR}</p>`
  );
  assert.ok(text.startsWith("La placa nueva"));
  assert.ok(!text.includes(SIDEBAR));
});

test("reads an article written with <br> instead of <p>", () => {
  const html = `<p>${SIDEBAR}</p><article><div>${`${SENTENCE}<br><br>`.repeat(8)}</div></article>`;
  const text = extractReadableExcerpt(html);
  assert.ok(text.startsWith("La placa nueva"));
  assert.ok(!text.includes(SIDEBAR));
});

test("skips blocks that are only links, and menus inside the article", () => {
  const text = extractReadableExcerpt(
    `<article><nav><p>${SIDEBAR}</p></nav><p><a href="/x">${SIDEBAR}</a></p>${paragraphs(8)}</article>`
  );
  assert.ok(!text.includes(SIDEBAR));
});

test("reads the whole page when nothing marks the article", () => {
  assert.ok(extractReadableExcerpt(`<div>${paragraphs(2)}</div>`).startsWith("La placa nueva"));
});

test("stays fast with 1 MB of unclosed tags", () => {
  for (const tag of ["<p>a", "<li><a>x", "<article>", "<header>", "<!--", "<p "]) {
    const start = Date.now();
    extractReadableExcerpt(tag.repeat(Math.floor(1e6 / tag.length)));
    assert.ok(Date.now() - start < 3000, tag);
  }
});
