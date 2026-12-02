import { test } from "node:test";
import assert from "node:assert/strict";

import {
  toSettingsSheet,
  fromSettingsSheet,
  buildAnnotation,
  normalizeHex,
  wrapGray,
  unwrapGray,
  emptySettingsRow,
  defaultPalette,
  parseNumeric,
} from "../src/serialize.ts";
import type { MapSettingsForm, SettingsSheet } from "../src/settings.ts";

export function sampleForm(): MapSettingsForm {
  return {
    header: { heading: "Сколько зарабатывают педагоги", subheading: "Подзаголовок", smartSpaces: true },
    map: { sortBy: "value", colorBy: "value", colorPalete: "numeric" },
    legend: {
      unit: "тыс. руб.",
      steps: [
        { colorValue: 0, colorLegend: "0", color: "dff5e7" },
        { colorValue: 25, colorLegend: "25", color: "a9dfbf" },
        { colorValue: 50, colorLegend: "50", color: "70c397" },
        { colorValue: 100, colorLegend: "100", color: "3fa875" },
        { colorValue: 150, colorLegend: "150", color: "318f63" },
      ],
    },
    tileStyle: {
      textColor: "FFF",
      noDataColor: "EEEEEE",
      noDataTextColor: "999",
      noDataTooltip: "Нет данных",
    },
    tooltip: {
      template: "Средняя зарплата: {value} тыс. руб.",
      variables: ["value", "salary_mean"],
      wordForms: [
        { number: 1, varColumn: "value", mode: "number", forms: ["раз", "раза", "раз"] },
        { number: 2, varColumn: "salary_mean", mode: "sign", forms: ["выросла", "сократилась", "не изменилась"] },
      ],
      allowedHtml: true,
    },
    annotation: {
      sourceName: "Росстат",
      sourceUrl: "https://rosstat.gov.ru",
      showMissingRegionsNote: true,
    },
    palette: {
      scaleType: "single",
      baseColor: "318f63",
      secondColor: "c0392b",
      contrast: 0.5,
    },
  };
}

test("normalizeHex: убирает # и приводит к нижнему регистру", () => {
  assert.equal(normalizeHex("#41B47E"), "41b47e");
  assert.equal(normalizeHex("41B47E"), "41b47e");
});

test("normalizeHex: раскрывает 3-значный hex в 6-значный", () => {
  assert.equal(normalizeHex("FFF"), "ffffff");
  assert.equal(normalizeHex("#FFF"), "ffffff");
  assert.equal(normalizeHex("999"), "999999");
  assert.equal(normalizeHex("#999"), "999999");
  assert.equal(normalizeHex("abc"), "aabbcc");
});

test("parseNumeric: десятичная запятая и точка", () => {
  assert.equal(parseNumeric("62,5"), 62.5);
  assert.equal(parseNumeric("62.5"), 62.5);
  assert.equal(parseNumeric("30"), 30);
  assert.equal(parseNumeric("-15000"), -15000);
});

test("parseNumeric: пробелы тысяч и хвост-суффикс", () => {
  assert.equal(parseNumeric("1 000"), 1000);
  assert.equal(parseNumeric("1\u00a0000"), 1000);
  assert.equal(parseNumeric("30%"), 30);
  assert.equal(parseNumeric("54,5 тыс."), 54.5);
});

test("parseNumeric: юникод-минус (U+2212) и минус", () => {
  assert.equal(parseNumeric("−5"), -5);       // юникод-минус
  assert.equal(parseNumeric("\u221215"), -15); // юникод-минус
  assert.equal(parseNumeric("-5"), -5);
  assert.equal(parseNumeric("−5,5"), -5.5);
});

test("parseNumeric: пустое/не число -> null", () => {
  assert.equal(parseNumeric(""), null);
  assert.equal(parseNumeric("  "), null);
  assert.equal(parseNumeric(null), null);
  assert.equal(parseNumeric(undefined), null);
  assert.equal(parseNumeric("abc"), null);
});

test("wrapGray/unwrapGray: круговое преобразование", () => {
  const wrapped = wrapGray("текст");
  assert.equal(wrapped, '<font color="#808080">текст</font>');
  assert.equal(unwrapGray(wrapped), "текст");
  // Не оборачивает повторно
  assert.equal(wrapGray(wrapped), wrapped);
});

test("emptySettingsRow: все 18 колонок пустые", () => {
  const row = emptySettingsRow();
  assert.equal(Object.keys(row).length, 18);
  for (const v of Object.values(row)) assert.equal(v, "");
});

test("toSettingsSheet: заголовок и тултип обёрнуты серым", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.equal(sheet.header.heading, '<font color="#808080">Сколько зарабатывают педагоги</font>');
  assert.equal(sheet.header.tooltip, '<font color="#808080">Средняя зарплата: {value} тыс. руб.</font>');
});

test("toSettingsSheet: подзаголовок обёрнут чёрным", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.equal(sheet.header.subheading, '<font color="black">Подзаголовок</font>');
});

test("toSettingsSheet: пустой подзаголовок => пустая ячейка", () => {
  const f = { ...sampleForm(), header: { ...sampleForm().header, subheading: "" } };
  assert.equal(toSettingsSheet(f).header.subheading, "");
});

test("toSettingsSheet: стили нормализованы", () => {
  const f = {
    ...sampleForm(),
    tileStyle: {
      textColor: "#FFFFFF",
      noDataColor: "#EEEEEE",
      noDataTextColor: "#999999",
      noDataTooltip: "Нет данных",
    },
  };
  const sheet = toSettingsSheet(f);
  // Цвета в таблицу записываются с префиксом '#' (нормализованные).
  assert.equal(sheet.header.textColor, "#ffffff");
  assert.equal(sheet.header.noDataColor, "#eeeeee");
  assert.equal(sheet.header.noDataTextColor, "#999999");
  assert.equal(sheet.header.noDataTooltip, "Нет данных");
});

test("toSettingsSheet: единица измерения только в первой строке легенды", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.ok(sheet.legendRows[0].colorLegend.includes("тыс. руб."));
  assert.ok(!sheet.legendRows[1].colorLegend.includes("тыс. руб."));
});

test("toSettingsSheet: sign-режим даёт + - 0 в wordFormValue", () => {
  const sheet = toSettingsSheet(sampleForm());
  const signRows = sheet.wordFormRows.filter((r) => r.wordFormNumber === "2");
  assert.deepEqual(signRows.map((r) => r.wordFormValue), ["+", "-", "0"]);
  assert.deepEqual(signRows.map((r) => r.wordFormText), ["выросла", "сократилась", "не изменилась"]);
});

test("fromSettingsSheet: восстановление заголовка и подзаголовка", () => {
  const form = fromSettingsSheet(toSettingsSheet(sampleForm()));
  assert.equal(form.header.heading, "Сколько зарабатывают педагоги");
  assert.equal(form.header.subheading, "Подзаголовок");
});

test("fromSettingsSheet: восстановление единицы измерения", () => {
  const form = fromSettingsSheet(toSettingsSheet(sampleForm()));
  assert.equal(form.legend.unit, "тыс. руб.");
});

test("fromSettingsSheet: восстановление wordform sign-режима", () => {
  const form = fromSettingsSheet(toSettingsSheet(sampleForm()));
  const wf2 = form.tooltip.wordForms.find((w) => w.number === 2)!;
  assert.equal(wf2.mode, "sign");
  assert.deepEqual(wf2.forms, ["выросла", "сократилась", "не изменилась"]);
  assert.equal(wf2.varColumn, "salary_mean");
});

test("fromSettingsSheet: categorical и map-поля", () => {
  const f = {
    ...sampleForm(),
    map: { sortBy: "name", colorBy: "category", colorPalete: "categorical" as const },
  };
  const form = fromSettingsSheet(toSettingsSheet(f));
  assert.equal(form.map.colorPalete, "categorical");
  assert.equal(form.map.colorBy, "category");
  assert.equal(form.map.sortBy, "name");
});

test("roundtrip: form -> sheet -> form сохраняет данные", () => {
  const back = fromSettingsSheet(toSettingsSheet(sampleForm()));
  assert.deepEqual(back.legend.steps, sampleForm().legend.steps);
  assert.equal(back.tooltip.template, sampleForm().tooltip.template);
  assert.equal(back.annotation.sourceName, "Росстат");
});

test("buildAnnotation: с фразой про регионы и без", () => {
  const withNote = buildAnnotation(sampleForm());
  assert.ok(withNote.includes("не все регионы"));
  assert.ok(withNote.includes('href="https://rosstat.gov.ru"'));

  const withoutNote = buildAnnotation({
    ...sampleForm(),
    annotation: { ...sampleForm().annotation, showMissingRegionsNote: false },
  });
  assert.ok(!withoutNote.includes("не все регионы"));
  assert.ok(withoutNote.includes("Источник:"));
});

test("buildAnnotation: экранирует HTML и блокирует опасные схемы (XSS)", () => {
  const f = {
    ...sampleForm(),
    annotation: {
      sourceName: '<img src=x onerror=alert(1)>',
      sourceUrl: 'javascript:alert(1)',
      showMissingRegionsNote: false,
    },
  };
  const out = buildAnnotation(f);
  // Название не должно попасть как HTML-тег.
  assert.ok(!out.includes("<img"));
  assert.ok(out.includes("&lt;img"));
  // Опасная схема javascript: не должна стать href.
  assert.ok(!out.includes("href=\"javascript:"));
  // Нет ссылки вовсе -> просто текст источника.
  assert.ok(out.includes("Источник:"));
});

test("fromSettingsSheet: аннотация без ссылки даёт пустой URL", () => {
  const sheet = toSettingsSheet(sampleForm());
  sheet.header.annotation = "Наводите на регионы, чтобы получить больше информации.";
  const form = fromSettingsSheet(sheet);
  assert.equal(form.annotation.sourceName, "");
  assert.equal(form.annotation.sourceUrl, "");
});

test("fromSettingsSheet: сохраняет исходный текст аннотации (raw)", () => {
  const raw =
    'Наводите на регионы. Источники: <a href="https://a.ru" target="_blank">A</a>, <a href="https://b.ru" target="_blank">B</a>, расчеты автора';
  const sheet = toSettingsSheet(sampleForm());
  sheet.header.annotation = raw;
  const form = fromSettingsSheet(sheet);
  // Сохранённый исходный текст не теряется (несколько источников и свободный текст).
  assert.equal(form.annotation.raw, raw);
  // roundtrip без редактирования аннотации пишет тот же текст.
  const back = toSettingsSheet(form);
  assert.equal(back.header.annotation, raw);
});

test("toSettingsSheet: аннотация пересобирается после редактирования полей", () => {
  const sheet = toSettingsSheet(sampleForm());
  sheet.header.annotation = "Старый текст с двумя источниками";
  const form = fromSettingsSheet(sheet);
  // Пользователь отредактировал название источника -> raw сброшен.
  form.annotation.raw = undefined;
  form.annotation.sourceName = "Новый источник";
  const back = toSettingsSheet(form);
  assert.ok(back.header.annotation.includes("Новый источник"));
  assert.ok(!back.header.annotation.includes("Старый текст"));
});

test("defaultPalette: возвращает значения по умолчанию", () => {
  const p = defaultPalette();
  assert.equal(p.scaleType, "single");
  assert.equal(p.contrast, 0.5);
  assert.match(p.baseColor, /^[0-9a-f]{6}$/);
});

test("fromSettingsSheet: пустой лист не падает", () => {
  const empty: SettingsSheet = { header: emptySettingsRow(), legendRows: [], wordFormRows: [] };
  const form = fromSettingsSheet(empty);
  assert.equal(form.header.heading, "");
  assert.deepEqual(form.legend.steps, []);
  assert.deepEqual(form.tooltip.wordForms, []);
});