import { test } from "node:test";
import assert from "node:assert/strict";

import { pluralRu, formatNumberWithWord, applySmartSpaces, findSmartSpaces } from "../src/russian.ts";
import { NON_BREAKING_SPACE } from "../src/settings.ts";

const NB = NON_BREAKING_SPACE;

test("pluralRu: обычные числа", () => {
  const f: [string, string, string] = ["раз", "раза", "раз"];
  assert.equal(pluralRu(1, f), "раз");
  assert.equal(pluralRu(2, f), "раза");
  assert.equal(pluralRu(3, f), "раза");
  assert.equal(pluralRu(4, f), "раза");
  assert.equal(pluralRu(5, f), "раз");
  assert.equal(pluralRu(6, f), "раз");
  assert.equal(pluralRu(10, f), "раз");
  assert.equal(pluralRu(0, f), "раз");
});

test("pluralRu: исключения 11–14", () => {
  const f: [string, string, string] = ["раз", "раза", "раз"];
  assert.equal(pluralRu(11, f), "раз");
  assert.equal(pluralRu(12, f), "раз");
  assert.equal(pluralRu(13, f), "раз");
  assert.equal(pluralRu(14, f), "раз");
  assert.equal(pluralRu(111, f), "раз"); // 111 -> ...11
  assert.equal(pluralRu(112, f), "раз");
  assert.equal(pluralRu(114, f), "раз");
});

test("pluralRu: сотни с остатком 1–4", () => {
  const f: [string, string, string] = ["раз", "раза", "раз"];
  assert.equal(pluralRu(21, f), "раз");   // ...1
  assert.equal(pluralRu(22, f), "раза");  // ...2
  assert.equal(pluralRu(121, f), "раз");
  assert.equal(pluralRu(122, f), "раза");
});

test("pluralRu: отрицательные числа (по модулю)", () => {
  const f: [string, string, string] = ["раз", "раза", "раз"];
  assert.equal(pluralRu(-1, f), "раз");
  assert.equal(pluralRu(-2, f), "раза");
  assert.equal(pluralRu(-5, f), "раз");
});

test("formatNumberWithWord: подставляет число и форму", () => {
  const f: [string, string, string] = ["попугай", "попугая", "попугаев"];
  assert.equal(formatNumberWithWord(1, f), "1 попугай");
  assert.equal(formatNumberWithWord(2, f), "2 попугая");
  assert.equal(formatNumberWithWord(5, f), "5 попугаев");
  assert.equal(formatNumberWithWord(21, f), "21 попугай");
});

test("applySmartSpaces: короткие предлоги -> неразрывные пробелы", () => {
  const out = applySmartSpaces("в 2025 году на карте");
  assert.ok(out.startsWith(`в${NB}2025${NB}году`), `получено: ${JSON.stringify(out)}`);
});

test("applySmartSpaces: годы", () => {
  assert.equal(applySmartSpaces("к 2025 году"), `к${NB}2025${NB}году`);
  assert.equal(applySmartSpaces("за 1990 год"), `за${NB}1990${NB}год`);
});

test("applySmartSpaces: не трогает слова с предлогом внутри", () => {
  // «на» внутри слова (например, «наводите») не заменяется
  const out = applySmartSpaces("Наводите на регионы");
  assert.ok(out.includes(`на${NB}регионы`), out); // отдельное «на» перед «регионы»
  // «наводите» должно остаться нетронутым (нет пробела после «на»)
  assert.ok(out.startsWith("Наводите"), out);
});

test("applySmartSpaces: уже стоящие неразрывные пробелы сохраняются", () => {
  const out = applySmartSpaces(`в${NB}2025`);
  assert.ok(out.includes(`в${NB}2025`));
});

test("findSmartSpaces: находит позиции неразрывных пробелов", () => {
  const pos = findSmartSpaces(`а${NB}б`);
  assert.deepEqual(pos, [1]);
  assert.deepEqual(findSmartSpaces("обычный текст"), []);
});