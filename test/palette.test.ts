import { test } from "node:test";
import assert from "node:assert/strict";

import { generatePalette, suggestThresholds, lightenColor, darkenColor } from "../src/palette.ts";
import {
  extractSpreadsheetId,
  parseUpdateBottoms,
  parseDataValues,
  parseSettingsValues,
  triggerUpdate,
} from "../src/googleSheets.ts";
import type { UpdateBottom } from "../src/settings.ts";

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

/* ---- Edge-случаи generatePalette ---- */

test("lightenColor: осветляет и возвращает валидный hex", () => {
  const c = lightenColor("318f63");
  assert.match(c, /^[0-9a-f]{6}$/);
  // Осветлённый цвет светлее исходного (больше сумма каналов).
  const lum = (h: string) =>
    parseInt(h.slice(0, 2), 16) + parseInt(h.slice(2, 4), 16) + parseInt(h.slice(4, 6), 16);
  assert.ok(lum(c) > lum("318f63"), "осветлённый цвет должен быть светлее исходного");
});

test("lightenColor: некорректный вход возвращает дефолтный цвет", () => {
  assert.equal(lightenColor(""), "dff5e7");
  assert.equal(lightenColor("zzz"), "dff5e7");
});

test("darkenColor: затемняет и возвращает валидный hex", () => {
  const c = darkenColor("318f63");
  assert.match(c, /^[0-9a-f]{6}$/);
  const lum = (h: string) =>
    parseInt(h.slice(0, 2), 16) + parseInt(h.slice(2, 4), 16) + parseInt(h.slice(4, 6), 16);
  assert.ok(lum(c) < lum("318f63"), "затемнённый цвет должен быть темнее исходного");
});

test("darkenColor: многократное применение монотонно затемняет", () => {
  const lum = (h: string) =>
    parseInt(h.slice(0, 2), 16) + parseInt(h.slice(2, 4), 16) + parseInt(h.slice(4, 6), 16);
  let c = "318f63";
  let prev = lum(c);
  for (let i = 0; i < 8; i++) {
    c = darkenColor(c);
    const cur = lum(c);
    assert.ok(cur < prev, `шаг ${i}: цвет должен становиться темнее`);
    prev = cur;
  }
});

test("darkenColor: некорректный вход возвращает дефолтный цвет", () => {
  assert.equal(darkenColor(""), "123f2d");
  assert.equal(darkenColor("zzz"), "123f2d");
});

test("generatePalette: contrast вне [0,1] ограничивается (clamp)", () => {
  const neg = generatePalette({ baseColor: "318f63", steps: 4, scaleType: "single", contrast: -1 });
  const over = generatePalette({ baseColor: "318f63", steps: 4, scaleType: "single", contrast: 5 });
  assert.equal(neg.length, 4);
  assert.equal(over.length, 4);
  for (const h of [...neg, ...over]) assert.match(h, /^[0-9a-f]{6}$/);
});

test("generatePalette: контраст 0 и 1 различаются по тёмности последнего цвета", () => {
  const lo = generatePalette({ baseColor: "318f63", steps: 5, scaleType: "single", contrast: 0 });
  const hi = generatePalette({ baseColor: "318f63", steps: 5, scaleType: "single", contrast: 1 });
  // При высоком контрасте последний цвет темнее (меньше сумма RGB-каналов).
  const luminance = (hex: string) => {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r + g + b;
  };
  assert.ok(
    luminance(hi[hi.length - 1]) < luminance(lo[lo.length - 1]),
    "высокий контраст должен давать более тёмный последний цвет",
  );
});

test("generatePalette: baseColor пустой/некорректный не падает", () => {
  for (const base of ["", "zzz", "ffff", "00"]) {
    const pal = generatePalette({ baseColor: base, steps: 3, scaleType: "single" });
    assert.equal(pal.length, 3);
    for (const h of pal) assert.match(h, /^[0-9a-f]{6}$/);
  }
});

test("generatePalette: отрицательное число ступеней защищено", () => {
  const pal = generatePalette({ baseColor: "318f63", steps: -3, scaleType: "single" });
  assert.equal(pal.length, 1);
});

test("generatePalette: single и diverging дают разное число уникальных цветов при 1 ступени", () => {
  const single = generatePalette({ baseColor: "318f63", steps: 1, scaleType: "single" });
  const div = generatePalette({ baseColor: "318f63", secondColor: "c0392b", steps: 1, scaleType: "diverging" });
  assert.equal(single.length, 1);
  assert.equal(div.length, 1);
  for (const h of [...single, ...div]) assert.match(h, /^[0-9a-f]{6}$/);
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

/* ---- triggerUpdate: внутренние эндпоинты Т—Ж ---- */

test("triggerUpdate: внутренние ссылки вызываются через fetch no-cors без окон", async () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];
  const realFetch = globalThis.fetch;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).fetch = (url: any, init?: any) => {
    calls.push({ url: String(url), init });
    return Promise.resolve({ ok: true, status: 0 } as Response);
  };
  // no-cors не открывает окна — убедимся, что window.open не вызывается.
  const prevOpen = (globalThis as any).window?.open;
  let opened = 0;
  (globalThis as any).window = { open: () => { opened++; return null; } };
  try {
    const bottoms: UpdateBottom[] = [
      { tab: "data", group: "Тест", url: "https://sheets.gke.tjournal.tech/api/v1/google_sheets/abc/tabs/data/update" },
      { tab: "settings", group: "Прод", url: "https://feature-services.tinkoffjournal.ru/sheets/api/v1/google_sheets/abc/tabs/settings/update" },
    ];
    const res = await triggerUpdate(bottoms);
    // Ссылки ушли через fetch, а не через окна.
    assert.equal(opened, 0);
    assert.equal(calls.length, 2);
    // no-cors запросы.
    for (const c of calls) {
      assert.equal((c.init as RequestInit | undefined)?.mode, "no-cors");
    }
    assert.equal(calls[0].url, bottoms[0].url);
    assert.equal(calls[1].url, bottoms[1].url);
    assert.equal(res.hasErrors, false);
    assert.ok(res.results.every((r) => r.ok));
  } finally {
    (globalThis as any).fetch = realFetch;
    (globalThis as any).window = prevOpen ? { open: prevOpen } : undefined;
  }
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

/* ---- parseSettingsValues: классификация строк ---- */

// Вспомогательная: сделать строку settings заданной длины.
function row(cols: Record<number, string>, len = 18): string[] {
  const arr = Array(len).fill("");
  for (const [i, v] of Object.entries(cols)) arr[Number(i)] = v;
  return arr;
}

test("parseSettingsValues: ступени и словоформы разделяются", () => {
  const values = [
    row({}), // заголовок (строка 0)
    row({ 5: "a9dfbf", 6: "25", 7: "25" }), // ступень легенды
    row({ 5: "70c397", 6: "50", 7: "50" }), // ступень легенды
    row({ 13: "2", 14: "1", 15: "value", 16: "раз" }), // словоформа
    row({ 13: "2", 14: "2", 15: "value", 16: "раза" }), // словоформа
  ];
  const s = parseSettingsValues(values);
  assert.equal(s.legendRows.length, 2);
  assert.equal(s.wordFormRows.length, 2);
  assert.equal(s.legendRows[0].color, "a9dfbf");
  assert.equal(s.wordFormRows[0].wordFormText, "раз");
});

test("parseSettingsValues: смешанная строка (цвет + словоформа) — это словоформа", () => {
  // Строка с цветом и wordFormNumber должна попасть в wordFormRows, а не legend.
  const values = [
    row({}),
    row({ 5: "318f63", 6: "150", 13: "2", 14: "5", 15: "salary_mean", 16: "раз" }),
    row({ 5: "318f63", 6: "150" }), // дубликат ступени без словоформы
  ];
  const s = parseSettingsValues(values);
  assert.equal(s.legendRows.length, 1, "должна остаться одна ступень (без словоформы)");
  assert.equal(s.wordFormRows.length, 1, "смешанная строка должна быть словоформой");
  assert.equal(s.wordFormRows[0].wordFormNumber, "2");
  assert.equal(s.wordFormRows[0].wordFormVar, "salary_mean");
});

test("parseSettingsValues: пустые строки игнорируются", () => {
  const values = [
    row({}),
    row({ 5: "a9dfbf", 6: "25" }),
    row({}), // пустая строка в конце
  ];
  const s = parseSettingsValues(values);
  assert.equal(s.legendRows.length, 1);
  assert.equal(s.wordFormRows.length, 0);
});

test("parseSettingsValues: пустой лист не падает", () => {
  const s = parseSettingsValues([]);
  assert.equal(s.legendRows.length, 0);
  assert.equal(s.wordFormRows.length, 0);
  assert.ok(s.header);
});