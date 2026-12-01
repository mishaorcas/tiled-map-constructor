import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PALETTE_PRESETS,
  getPalettePreset,
  applyPalettePreset,
} from "../src/palettes.ts";

test("PALETTE_PRESETS: восемь палитр с корректными hex-цветами", () => {
  assert.equal(PALETTE_PRESETS.length, 8);
  for (const p of PALETTE_PRESETS) {
    assert.ok(p.id);
    assert.ok(p.name);
    assert.ok(p.colors.length > 0);
    for (const c of p.colors) assert.match(c, /^[0-9a-f]{6}$/i, `цвет "${c}" из палитры ${p.id}`);
  }
});

test("PALETTE_PRESETS: палитры имеют уникальные id", () => {
  const ids = PALETTE_PRESETS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("getPalettePreset: находит по id", () => {
  const p = getPalettePreset("quantitative");
  assert.ok(p);
  assert.equal(p!.name, "Холодная шкала данных");
  assert.equal(getPalettePreset("nope"), undefined);
});

test("applyPalettePreset: ступеней меньше/равно цветов -> первые N цветов", () => {
  const preset = getPalettePreset("quantitative")!;
  const out = applyPalettePreset(preset, 3);
  assert.equal(out.length, 3);
  assert.equal(out[0], "f1f6f8");
  assert.equal(out[2], "a9ccda");
});

test("applyPalettePreset: больше цветов, чем ступеней -> интерполяция", () => {
  const preset = getPalettePreset("quantitative")!;
  const out = applyPalettePreset(preset, 8);
  assert.equal(out.length, 8);
  for (const c of out) assert.match(c, /^[0-9a-f]{6}$/);
});

test("applyPalettePreset: steps=0 защищено (min 1)", () => {
  const preset = getPalettePreset("public")!;
  const out = applyPalettePreset(preset, 0);
  assert.equal(out.length, 1);
  assert.match(out[0], /^[0-9a-f]{6}$/);
});

test("applyPalettePreset: ровно по числу цветов возвращает всю палитру", () => {
  const preset = getPalettePreset("climate")!;
  const out = applyPalettePreset(preset, preset.colors.length);
  assert.equal(out.length, preset.colors.length);
  assert.deepEqual(out, preset.colors.map((c) => c.toLowerCase()));
});