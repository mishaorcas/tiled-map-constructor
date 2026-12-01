import { test } from "node:test";
import assert from "node:assert/strict";

import { generatePalette, suggestThresholds } from "../src/palette.ts";
import {
  extractSpreadsheetId,
  parseUpdateBottoms,
  parseDataValues,
} from "../src/googleSheets.ts";

test("generatePalette: single, 5 ступеней, валидные hex", () => {
  const pal = generatePalette({ baseColor: "41b47e", steps: 5, scaleType: "single", contrast: 0.5 });
  assert.equal(pal.length, 5);
  for (const h of pal) assert.match(h, /^[0-9a-f]{6}$/);
});

test("generatePalette: diverging, 6 ступеней", () => {
  const pal = generatePalette({ baseColor: "c0392b", secondColor: "2ecc71", steps: 6, scaleType: "diverging" });
  assert.equal(pal.length, 6);
  for (const h of pal) assert.match(h, /^[0-9a-f]{6}$/);
});

test("generatePalette: контраст 0 и 1 работают (границы)", () => {
  const lo = generatePalette({ baseColor: "318f63", steps: 4, scaleType: "single", contrast: 0 });
  const hi = generatePalette({ baseColor: "318f63", steps: 4, scaleType: "single", contrast: 1 });
  assert.equal(lo.length, 4);
  assert.equal(hi.length, 4);
  for (const h of [...lo, ...hi]) assert.match(h, /^[0-9a-f]{6}$/);
});

test("generatePalette: steps=1 даёт один цвет", () => {
  const pal = generatePalette({ baseColor: "000000", steps: 1, scaleType: "single" });
  assert.equal(pal.length, 1);
});

test("generatePalette: steps=0 защищён от деления (min 1)", () => {
  const pal = generatePalette({ baseColor: "ff0000", steps: 0, scaleType: "single" });
  assert.equal(pal.length, 1);
});

test("generatePalette: baseColor с # нормализуется", () => {
  const pal = generatePalette({ baseColor: "#41b47e", steps: 3, scaleType: "single" });
  for (const h of pal) assert.match(h, /^[0-9a-f]{6}$/);
});

test("suggestThresholds: 0.9..4.3 -> не больше заданного числа ступеней", () => {
  const t = suggestThresholds(0.9, 4.3, 5);
  assert.ok(t.length <= 5);
  assert.ok(t.length >= 1);
  assert.ok(t[0] <= 0.9);
  assert.ok(t[t.length - 1] <= 4.3);
});

test("suggestThresholds: min==max не падает", () => {
  const t = suggestThresholds(5, 5, 4);
  assert.ok(t.length >= 1);
});

test("suggestThresholds: отрицательный диапазон работает", () => {
  const t = suggestThresholds(-10, 10, 5);
  assert.ok(t.length >= 1);
});

test("extractSpreadsheetId: из полного URL", () => {
  const id = extractSpreadsheetId(
    "https://docs.google.com/spreadsheets/d/1mJpY3J3sQxttCYJU1Ox_thbE1-bYgDUIlaDd32xdEyA/edit?gid=0",
  );
  assert.equal(id, "1mJpY3J3sQxttCYJU1Ox_thbE1-bYgDUIlaDd32xdEyA");
});

test("extractSpreadsheetId: некорректная ссылка => null", () => {
  assert.equal(extractSpreadsheetId("https://example.com"), null);
  assert.equal(extractSpreadsheetId(""), null);
});

test("parseUpdateBottoms: фильтрует пустые и заголовок", () => {
  const rows = [
    ["id", "1mJpY3J3sQxttCYJU1Ox_thbE1-bYgDUIlaDd32xdEyA", ""],
    ["", "Тест", "Прод"],
    ["Данные", "https://a.example/update", "https://b.example/update"],
    ["Настройки", "https://a.example/settings", ""],
  ];
  const res = parseUpdateBottoms(rows);
  assert.equal(res.length, 3);
  assert.equal(res[0].tab, "данные");
  assert.equal(res[0].group, "Тест");
  assert.equal(res[0].url, "https://a.example/update");
  assert.equal(res[1].url, "https://b.example/update");
  assert.equal(res[2].tab, "настройки");
  assert.equal(res[2].url, "https://a.example/settings");
});

/* ---- parseDataValues: фильтрация пустых колонок ---- */

test("parseDataValues: отбрасывает пустые и пробельные имена колонок", () => {
  const data = parseDataValues([
    ["fullName", "name", "x", "y", "value", "salary_mean", "", "   "],
    ["Республика Карелия", "Кар", "5", "2", "62,5", "40", "", ""],
    ["Алтайский край", "Ал.к", "12", "5", "30", "55", "", ""],
  ]);
  assert.deepEqual(data.columns, ["fullName", "name", "x", "y", "value", "salary_mean"]);
  assert.equal(data.rows.length, 2);
});

test("parseDataValues: значения мапятся по реальной колонке с десятичной запятой", () => {
  const data = parseDataValues([
    ["fullName", "name", "x", "y", "value", "salary_mean"],
    ["Республика Карелия", "Кар", "5", "2", "62,5", "40"],
  ]);
  const row = data.rows[0];
  assert.equal(row.values["value"], 62.5);
  assert.equal(row.values["salary_mean"], 40);
  assert.equal(row.x, 5);
  assert.equal(row.y, 2);
});

test("parseDataValues: статистика считается только по непустым колонкам", () => {
  const data = parseDataValues([
    ["fullName", "name", "x", "y", "value", ""],
    ["Республика Карелия", "Кар", "5", "2", "10", ""],
    ["Алтайский край", "Ал.к", "12", "5", "30", ""],
  ]);
  assert.ok(data.statsByColumn["value"]);
  assert.equal(data.statsByColumn["value"].min, 10);
  assert.equal(data.statsByColumn["value"].max, 30);
  // Пустая колонка не должна появляться в статистике.
  assert.equal(Object.keys(data.statsByColumn).includes(""), false);
});

test("parseDataValues: пустой лист не падает", () => {
  const data = parseDataValues([]);
  assert.deepEqual(data, { columns: [], rows: [], statsByColumn: {} });
});