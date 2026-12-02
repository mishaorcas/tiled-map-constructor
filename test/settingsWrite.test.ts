import { test } from "node:test";
import assert from "node:assert/strict";

import { parseSettingsValues } from "../src/googleSheets.ts";
import { buildGrid, diffGrid, groupIntoRanges } from "../src/googleSheetsWrite.ts";
import { SETTINGS_COLUMNS } from "../src/settings.ts";

/** Пустая строка сетки (массив по колонкам A..R). */
function blank(): string[] {
  return SETTINGS_COLUMNS.map(() => "");
}

/**
 * Построить "старый" формат листа settings — ровно так, как в реальных
 * готовых таблицах: строка 1 — имена колонок, строка 2 — смешанная строка
 * настроек (заголовок + стили + тултип + аннотация + первая ступень +
 * первая словоформа), ниже — остальные ступени и словоформы.
 */
function oldFormatGrid(): string[][] {
  const header = [...SETTINGS_COLUMNS]; // строка 1
  const mixed = blank(); // строка 2
  mixed[0] = '<font color="#808080">Сколько раз в год ходят в библиотеку</font>'; // heading
  mixed[4] = "numeric"; // colorPalete
  mixed[5] = "#92dab7"; // color (первая ступень)
  mixed[6] = "0"; // colorValue
  mixed[7] = "0"; // colorLegend
  mixed[8] = "#FFF"; // textColor
  mixed[9] = "#EEEEEE"; // noDataColor
  mixed[10] = "#999"; // noDataTextColor
  mixed[11] = "Нет данных"; // noDataTooltip
  mixed[12] = '<font color="#808080">{value} ^1^</font>'; // tooltip
  mixed[13] = "1"; // wordFormNumber (первая словоформа)
  mixed[14] = "1"; // wordFormValue
  mixed[15] = "value"; // wordFormVar
  mixed[16] = "раз в год"; // wordFormText
  mixed[17] = "Аннотация источника"; // annotation

  // В старом формате ступени и словоформы ДЕЛЯТ одни и те же физические строки:
  // строка 3 содержит и вторую ступень (F/G/H), и вторую словоформу (N/O/P/Q).
  const row3 = blank();
  row3[5] = "#6cc79b"; row3[6] = "1"; row3[7] = "1";        // вторая ступень
  row3[13] = "1"; row3[14] = "2"; row3[15] = "value"; row3[16] = "раза"; // словоформа "2"
  const row4 = blank();
  row4[5] = "#41b47e"; row4[6] = "2"; row4[7] = "2";        // третья ступень
  row4[13] = "1"; row4[14] = "5"; row4[15] = "value"; row4[16] = "раз"; // словоформа "5"
  const row5 = blank(); row5[5] = "#38865a"; row5[6] = "3"; row5[7] = "3"; // четвёртая ступень
  const row6 = blank(); row6[5] = "#2b5a3b"; row6[6] = "4"; row6[7] = "4"; // пятая ступень

  return [header, mixed, row3, row4, row5, row6];
}

/* ---- parseSettingsValues: старый формат ---- */

test("parseSettingsValues: распознаёт старый формат (layout=old)", () => {
  const sheet = parseSettingsValues(oldFormatGrid());
  assert.equal(sheet.layout, "old");
  assert.equal(sheet.header.heading, '<font color="#808080">Сколько раз в год ходят в библиотеку</font>');
  assert.equal(sheet.header.textColor, "#FFF");
  assert.equal(sheet.header.tooltip, '<font color="#808080">{value} ^1^</font>');
  assert.equal(sheet.header.annotation, "Аннотация источника");
});

test("parseSettingsValues: старый формат — ступени и словоформы из общих строк", () => {
  const sheet = parseSettingsValues(oldFormatGrid());
  // Первая ступень (colorValue 0) извлечена из строки 2.
  assert.equal(sheet.legendRows[0].color, "#92dab7");
  assert.equal(sheet.legendRows[0].colorValue, "0");
  // Все 5 ступеней (0..4) сохранены, включая те, что делят строки со словоформами.
  assert.equal(sheet.legendRows.length, 5);
  assert.deepEqual(sheet.legendRows.map((r) => r.colorValue), ["0", "1", "2", "3", "4"]);
  // Словоформы: первая из строки 2 + словоформы строк 3-4.
  assert.equal(sheet.wordFormRows.length, 3);
  assert.equal(sheet.wordFormRows[0].wordFormValue, "1");
  assert.equal(sheet.wordFormRows[0].wordFormText, "раз в год");
  assert.deepEqual(sheet.wordFormRows.map((r) => r.wordFormValue), ["1", "2", "5"]);
});

test("parseSettingsValues: в старом формате настройки не затираются именами колонок", () => {
  const sheet = parseSettingsValues(oldFormatGrid());
  // Строка 1 — имена колонок — не должна попасть в настройки.
  assert.notEqual(sheet.header.heading, "heading");
  assert.notEqual(sheet.header.subheading, "subheading");
  assert.equal(sheet.header.colorPalete, "numeric");
});

/* ---- buildGrid: старый формат ---- */

test("buildGrid: старый формат — ступень и словоформа на общей строке", () => {
  const sheet = parseSettingsValues(oldFormatGrid());
  const grid = buildGrid(sheet);
  assert.equal(grid.length, 6);
  // Строка 1 — имена колонок.
  assert.deepEqual(grid[0], [...SETTINGS_COLUMNS]);
  // Строка 2 — смешанная: настройки + первая ступень + первая словоформа.
  assert.equal(grid[1][0], sheet.header.heading);
  assert.equal(grid[1][5], "#92dab7"); // первая ступень
  assert.equal(grid[1][13], "1"); // первая словоформа
  assert.equal(grid[1][16], "раз в год");
  // Строка 3 — общая: вторая ступень (colorValue 1) И словоформа "2".
  assert.equal(grid[2][6], "1");
  assert.equal(grid[2][14], "2");
  assert.equal(grid[2][16], "раза");
  // Строка 4 — общая: третья ступень (colorValue 2) И словоформа "5".
  assert.equal(grid[3][6], "2");
  assert.equal(grid[3][14], "5");
  // Строки 5-6 — только ступени (словоформ нет).
  assert.equal(grid[4][6], "3");
  assert.equal(grid[4][14], "");
  assert.equal(grid[5][6], "4");
});

/* ---- diffGrid / groupIntoRanges: точечная запись ---- */

test("diffGrid: не трогает совпадающие ячейки", () => {
  const current = oldFormatGrid();
  const next = current.map((r) => [...r]);
  const updates = diffGrid(current, next);
  assert.equal(updates.length, 0);
});

test("buildGrid: старый формат совпадает с rawValues (идемпотентность)", () => {
  const raw = oldFormatGrid();
  const sheet = parseSettingsValues(raw);
  const grid = buildGrid(sheet);
  assert.deepEqual(grid, raw);
});

test("diffGrid: фиксирует только изменённую ячейку", () => {
  const current = oldFormatGrid();
  const next = current.map((r) => [...r]);
  // Поменяли палитру (первая ступень) и заголовок.
  next[1][5] = "#245a83";
  next[1][0] = "Новый заголовок";
  const updates = diffGrid(current, next);
  const byKey = new Map(updates.map((u) => [`${u.row}:${u.col}`, u.value]));
  assert.equal(byKey.get("1:5"), "#245a83");
  assert.equal(byKey.get("1:0"), "Новый заголовок");
  // Все прочие ячейки (включая словоформы, остальные ступени) не изменены.
  assert.equal(updates.length, 2);
  assert.ok(!byKey.has("1:13")); // словоформа не тронута
  assert.ok(!byKey.has("2:5")); // вторая ступень не тронута
  assert.ok(!byKey.has("3:14")); // общая строка 4: словоформа "5" не тронута
});

test("groupIntoRanges: объединяет смежные колонки в один диапазон", () => {
  const ranges = groupIntoRanges([
    { row: 1, col: 5, value: "#245a83" },
    { row: 1, col: 6, value: "3" },
    { row: 1, col: 7, value: "3" },
  ]);
  assert.equal(ranges.length, 1);
  assert.equal(ranges[0].range, "settings!F2:H2");
  assert.deepEqual(ranges[0].values, [["#245a83", "3", "3"]]);
});

test("buildGrid: новый формат — головная строка + блоки", () => {
  const header = blank();
  header[0] = "Заголовок";
  const legend = blank(); legend[5] = "#123456"; legend[6] = "0";
  const wf = blank(); wf[13] = "1"; wf[16] = "раз";
  const sheet = { header: Object.assign({}, ...SETTINGS_COLUMNS.map((c, i) => ({ [c]: header[i] }))),
    legendRows: [Object.assign({}, ...SETTINGS_COLUMNS.map((c, i) => ({ [c]: legend[i] })))],
    wordFormRows: [Object.assign({}, ...SETTINGS_COLUMNS.map((c, i) => ({ [c]: wf[i] })))],
    layout: "new" as const };
  const grid = buildGrid(sheet);
  assert.equal(grid.length, 3);
  assert.equal(grid[0][0], "Заголовок");
  assert.equal(grid[1][5], "#123456");
  assert.equal(grid[2][16], "раз");
});