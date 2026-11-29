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