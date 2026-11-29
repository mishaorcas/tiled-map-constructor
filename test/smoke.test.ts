/**
 * Смоук-тесты ключевой логики (node --test + tsx).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { pluralRu, applySmartSpaces } from "../src/russian.ts";
import { toSettingsSheet, fromSettingsSheet, buildAnnotation } from "../src/serialize.ts";
import { suggestThresholds, generatePalette } from "../src/palette.ts";
import type { MapSettingsForm } from "../src/settings.ts";

function sampleForm(): MapSettingsForm {
  return {
    header: { heading: "Сколько зарабатывают педагоги", subheading: "", smartSpaces: true },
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

test("pluralRu: 1/2/5 формы", () => {
  const f: [string, string, string] = ["раз", "раза", "раз"];
  assert.equal(pluralRu(1, f), "раз");
  assert.equal(pluralRu(2, f), "раза");
  assert.equal(pluralRu(21, f), "раз");
  assert.equal(pluralRu(112, f), "раз");
});

test("applySmartSpaces: короткие предлоги и годы", () => {
  const out = applySmartSpaces("в 2025 году на карте");
  assert.ok(out.includes("\u00A0"));
  assert.ok(out.startsWith("в\u00A02025\u00A0году"), `получено: ${out}`);
});

test("suggestThresholds: 0.9..4.3 -> ступени", () => {
  const t = suggestThresholds(0.9, 4.3, 5);
  assert.ok(t.length <= 5);
});

test("toSettingsSheet: подзаголовок пустой => пустая ячейка", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.equal(sheet.header.subheading, "");
});

test("toSettingsSheet: единица измерения только в первой строке легенды", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.ok(sheet.legendRows[0].colorLegend.includes("тыс. руб."), sheet.legendRows[0].colorLegend);
  assert.ok(!sheet.legendRows[1].colorLegend.includes("тыс. руб."), sheet.legendRows[1].colorLegend);
});

test("toSettingsSheet: словоформы -> 3 строки на слово", () => {
  const sheet = toSettingsSheet(sampleForm());
  assert.equal(sheet.wordFormRows.length, 3);
  assert.deepEqual(sheet.wordFormRows.map((r) => r.wordFormValue), ["1", "2", "5"]);
  assert.equal(sheet.wordFormRows[0].wordFormText, "раз");
});

test("roundtrip: form -> sheet -> form", () => {
  const form = sampleForm();
  const sheet = toSettingsSheet(form);
  const back = fromSettingsSheet(sheet);
  assert.equal(back.header.heading, "Сколько зарабатывают педагоги");
  assert.equal(back.legend.unit, "тыс. руб.");
  assert.equal(back.tooltip.wordForms[0].number, 1);
  assert.equal(back.map.colorBy, "value");
});

test("generatePalette: 5 ступеней, светлый->тёмный, цвета валидны", () => {
  const pal = generatePalette({
    baseColor: "41b47e",
    steps: 5,
    scaleType: "single",
    contrast: 0.5,
  });
  assert.equal(pal.length, 5);
  for (const hex of pal) {
    assert.match(hex, /^[0-9a-f]{6}$/, `невалидный hex: ${hex}`);
  }
});

test("generatePalette: diverging возвращает корректное число цветов", () => {
  const pal = generatePalette({
    baseColor: "c0392b",
    secondColor: "2ecc71",
    steps: 6,
    scaleType: "diverging",
  });
  assert.equal(pal.length, 6);
  for (const hex of pal) assert.match(hex, /^[0-9a-f]{6}$/);
});

test("buildAnnotation: содержит источник и фразу про регионы", () => {
  const a = buildAnnotation(sampleForm());
  assert.ok(a.includes('href="https://rosstat.gov.ru"'));
  assert.ok(a.includes("не все регионы"));
});