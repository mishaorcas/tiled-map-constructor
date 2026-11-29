/**
 * Генерация палитры для легенды.
 *
 * Использует chroma-js для построения шкалы от светлого к тёмному
 * (Single Hue) или от цвета A к цвету B через нейтральный (Diverging).
 */
import chroma from "chroma-js";
import { HexColor, ScaleType } from "./settings";
import { normalizeHex } from "./serialize";

export interface PaletteOptions {
  /** Базовый цвет (или цвет A для diverging). */
  baseColor: HexColor;
  /** Цвет B для diverging (не используется для single). */
  secondColor?: HexColor;
  /** Число ступеней (совпадает с числом порогов легенды). */
  steps: number;
  scaleType: ScaleType;
  /** Контраст/яркость: 0..1, по умолчанию 0.5. Больше — темнее. */
  contrast?: number;
}

/** Ограничить значение диапазоном [min, max]. */
function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Сгенерировать палитру. Возвращает массив HEX без '#'.
 * Сначала самый светлый, в конце самый тёмный.
 */
export function generatePalette(opts: PaletteOptions): HexColor[] {
  const steps = Math.max(1, opts.steps);
  const contrast = clamp(opts.contrast ?? 0.5, 0, 1);

  let scale: chroma.Scale;
  if (opts.scaleType === "diverging" && opts.secondColor) {
    // Цвет A -> нейтральный (белый) -> цвет B.
    scale = chroma
      .scale([normalizeHex(opts.baseColor), "#ffffff", normalizeHex(opts.secondColor)])
      .mode("lab");
  } else {
    // Single hue: от светлого оттенка базового цвета к тёмному.
    const light = chroma(normalizeHex(opts.baseColor)).mix("#ffffff", 0.7);
    const dark = chroma(normalizeHex(opts.baseColor)).darken(1.4);
    scale = chroma.scale([light, normalizeHex(opts.baseColor), dark]).mode("lab");
  }

  // Контраст управляет "глубиной" шкалы:
  //  - low contrast (0) -> вырождается в светлые оттенки;
  //  - high contrast (1) -> расширяет диапазон до тёмных.
  // Реализуем через интерполяцию между сдвинутой и полной шкалой.
  const startOffset = (1 - contrast) * 0.25; // при низком контрасте не заходим в тёмную часть
  const endOffset = (1 - contrast) * 0.25;
  const domain: [number, number] = [startOffset, 1 - endOffset];
  scale = scale.domain(domain);

  const palette = scale.colors(steps, null); // массив Color
  return palette.map((c) => normalizeHex(c.hex()));
}

/**
 * Предложить округлённые пороги для легенды по диапазону данных.
 * Например для 0.9..4.3 -> [0,1,2,3,4] (5 ступеней).
 */
export function suggestThresholds(min: number, max: number, steps: number): number[] {
  const span = max - min || 1;
  // "красивый" шаг: 1, 2, 5 * 10^k.
  const rawStep = span / steps;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  let step = mag;
  if (rawStep / mag >= 5) step = mag * 5;
  else if (rawStep / mag >= 2) step = mag * 2;

  const out: number[] = [];
  const start = Math.floor(min / step) * step;
  for (let v = start; v <= max; v += step) {
    out.push(Math.round(v * 100) / 100);
    if (out.length >= steps) break;
  }
  return out;
}