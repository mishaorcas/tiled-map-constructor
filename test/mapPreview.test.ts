import { test } from "node:test";
import assert from "node:assert/strict";

import { colorForValue } from "../src/components/MapPreview.tsx";

const steps = [
  { colorValue: 0, colorLegend: "0", color: "dff5e7" },
  { colorValue: 25, colorLegend: "25", color: "a9dfbf" },
  { colorValue: 50, colorLegend: "50", color: "70c397" },
  { colorValue: 100, colorLegend: "100", color: "3fa875" },
  { colorValue: 150, colorLegend: "150", color: "318f63" },
];

test("colorForValue: numeric — значение в диапазоне ступени", () => {
  assert.equal(colorForValue(0, steps, "EEEEEE"), "#dff5e7");
  assert.equal(colorForValue(30, steps, "EEEEEE"), "#a9dfbf"); // 25 <= 30 < 50
  assert.equal(colorForValue(130, steps, "EEEEEE"), "#3fa875"); // 100 <= 130 < 150
  assert.equal(colorForValue(200, steps, "EEEEEE"), "#318f63"); // выше последнего
});

test("colorForValue: null/undefined -> noDataColor", () => {
  assert.equal(colorForValue(null, steps, "EEEEEE"), "#EEEEEE");
  assert.equal(colorForValue(undefined, steps, "EEEEEE"), "#EEEEEE");
});

test("colorForValue: categorical — ближайший/равный порог", () => {
  assert.equal(colorForValue(50, steps, "EEEEEE", "categorical"), "#70c397");
  assert.equal(colorForValue(51, steps, "EEEEEE", "categorical"), "#70c397");
});

test("colorForValue: пустые ступени -> noDataColor", () => {
  assert.equal(colorForValue(10, [], "EEEEEE"), "#EEEEEE");
  assert.equal(colorForValue(null, [], "EEEEEE"), "#EEEEEE");
});

test("colorForValue: отрицательное значение ниже первого порога", () => {
  // Пороги начинаются с 0; -5 не попадает ни в одну ступень -> первая ступень.
  assert.equal(colorForValue(-5, steps, "EEEEEE"), "#dff5e7");
});

test("colorForValue: точная граница порога принадлежит следующей ступени", () => {
  // value == 100 -> ступень с порогом 100 (3fa875), а не 50.
  assert.equal(colorForValue(100, steps, "EEEEEE"), "#3fa875");
  assert.equal(colorForValue(25, steps, "EEEEEE"), "#a9dfbf");
});

test("colorForValue: не-конечное число -> noDataColor", () => {
  assert.equal(colorForValue(NaN, steps, "EEEEEE"), "#EEEEEE");
  assert.equal(colorForValue(Infinity, steps, "EEEEEE"), "#EEEEEE");
});

test("colorForValue: ступени вперемешку сортируются по порогу", () => {
  const shuffled = [steps[4], steps[0], steps[2], steps[1], steps[3]];
  assert.equal(colorForValue(30, shuffled, "EEEEEE"), "#a9dfbf");
});