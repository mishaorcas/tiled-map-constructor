import { test } from "node:test";
import assert from "node:assert/strict";

import { buildDiff, validateForm } from "../src/diff.ts";
import { toSettingsSheet, emptySettingsRow } from "../src/serialize.ts";
import type { SettingsSheet, MapSettingsForm } from "../src/settings.ts";
import { sampleForm } from "./serialize.test.ts";

function makeSheet(over?: Partial<MapSettingsForm>): SettingsSheet {
  return toSettingsSheet({ ...sampleForm(), ...over });
}

/* ---- validateForm ---- */

test("validateForm: валидная форма не даёт ошибок", () => {
  assert.deepEqual(validateForm(sampleForm()), []);
});

test("validateForm: пустой заголовок — ошибка", () => {
  const errs = validateForm({
    ...sampleForm(),
    header: { ...sampleForm().header, heading: "   " },
  });
  assert.ok(errs.some((e) => e.field === "heading"));
});

test("validateForm: слишком мало ступеней легенды", () => {
  const f = {
    ...sampleForm(),
    legend: { ...sampleForm().legend, steps: sampleForm().legend.steps.slice(0, 3) },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.field === "legend"));
});

test("validateForm: слишком много ступеней легенды", () => {
  const f = {
    ...sampleForm(),
    legend: {
      ...sampleForm().legend,
      steps: [
        ...sampleForm().legend.steps,
        { colorValue: 200, colorLegend: "200", color: "000000" },
        { colorValue: 250, colorLegend: "250", color: "111111" },
        { colorValue: 300, colorLegend: "300", color: "222222" },
        { colorValue: 350, colorLegend: "350", color: "333333" },
        { colorValue: 400, colorLegend: "400", color: "444444" },
        { colorValue: 450, colorLegend: "450", color: "555555" },
      ],
    },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.field === "legend"));
});

test("validateForm: неупорядоченные пороги — ошибка", () => {
  const f = {
    ...sampleForm(),
    legend: {
      ...sampleForm().legend,
      steps: [
        { colorValue: 0, colorLegend: "0", color: "fff" },
        { colorValue: 5, colorLegend: "5", color: "eee" },
        { colorValue: 2, colorLegend: "2", color: "ddd" }, // нарушение
      ],
    },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.message.includes("строго возрастать")));
});

test("validateForm: невалидный HEX — ошибка", () => {
  const f = {
    ...sampleForm(),
    legend: {
      ...sampleForm().legend,
      steps: [{ ...sampleForm().legend.steps[0], color: "zzz" }, ...sampleForm().legend.steps.slice(1)],
    },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.field.startsWith("legend.steps") && e.message.includes("HEX")));
});

test("validateForm: переменная в тултипе отсутствует в data", () => {
  const f = {
    ...sampleForm(),
    tooltip: {
      ...sampleForm().tooltip,
      template: "Значение: {missing_col}",
      variables: ["value"],
    },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.message.includes("missing_col")));
});

test("validateForm: незаполненная форма слова — ошибка", () => {
  const f = {
    ...sampleForm(),
    tooltip: {
      ...sampleForm().tooltip,
      wordForms: [{ number: 1, varColumn: "value", mode: "number", forms: ["раз", "", "раз"] }],
    },
  };
  const errs = validateForm(f);
  assert.ok(errs.some((e) => e.field === "wordForm1"));
});

test("validateForm: пустой источник — ошибка", () => {
  const f = {
    ...sampleForm(),
    annotation: { ...sampleForm().annotation, sourceName: "" },
  };
  assert.ok(validateForm(f).some((e) => e.field === "annotation.sourceName"));
});

test("validateForm: невалидная ссылка — ошибка", () => {
  const f = {
    ...sampleForm(),
    annotation: { ...sampleForm().annotation, sourceUrl: "не ссылка" },
  };
  assert.ok(validateForm(f).some((e) => e.field === "annotation.sourceUrl"));
});

test("validateForm: пустая ссылка — валидна (источник без URL)", () => {
  const f = {
    ...sampleForm(),
    annotation: { ...sampleForm().annotation, sourceUrl: "" },
  };
  assert.deepEqual(validateForm(f), []);
});

/* ---- buildDiff ---- */

test("buildDiff: без изменений => только unchanged", () => {
  const current = toSettingsSheet(sampleForm());
  const diff = buildDiff(current, sampleForm());
  assert.equal(diff.changed.length, 0);
  assert.ok(diff.unchanged.length > 0);
});

test("buildDiff: изменение заголовка фиксируется как changed", () => {
  const current = toSettingsSheet(sampleForm());
  const newForm = {
    ...sampleForm(),
    header: { ...sampleForm().header, heading: "Новый заголовок" },
  };
  const diff = buildDiff(current, newForm);
  const headingChange = diff.changed.find((c) => c.column === "heading");
  assert.ok(headingChange, "должно быть изменение в колонке heading");
  assert.ok(headingChange!.changed);
  assert.ok(headingChange!.before.includes("Сколько"));
  assert.ok(headingChange!.after.includes("Новый"));
});

test("buildDiff: изменение количества ступеней видно", () => {
  const current = toSettingsSheet(sampleForm());
  const newForm = {
    ...sampleForm(),
    legend: { ...sampleForm().legend, steps: sampleForm().legend.steps.slice(0, 4) },
  };
  const diff = buildDiff(current, newForm);
  assert.ok(diff.changed.some((c) => c.column === "colorValue"));
});