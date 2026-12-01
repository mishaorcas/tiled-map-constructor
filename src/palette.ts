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
 * Осветлить цвет на один «тон» относительно всей палитры.
 * Возвращает HEX без '#'. Некорректный вход возвращает дефолтный светлый цвет.
 */
export function lightenColor(hex: string, amount = 0.15): HexColor {
  const h = normalizeHex(hex);
  if (!/^[0-9a-f]{6}$/i.test(h)) return "dff5e7";
  try {
    return normalizeHex(chroma(h).mix("#ffffff", clamp(amount, 0, 1)).hex());
  } catch {
    return "dff5e7";
  }
}

/**
 * Затемнить цвет на один «тон» относительно всей палитры.
 * Возвращает HEX без '#'. Некорректный вход возвращает дефолтный тёмный цвет.
 */
export function darkenColor(hex: string, amount = 0.15): HexColor {
  const h = normalizeHex(hex);
  if (!/^[0-9a-f]{6}$/i.test(h)) return "123f2d";
  try {
    return normalizeHex(chroma(h).mix("#000000", clamp(amount, 0, 1)).hex());
  } catch {
    return "123f2d";
  }
}

/** Валидный ли 6-значный hex (без #). */
function isValidHex(h: string): boolean {
  return /^[0-9a-f]{6}$/i.test(h);
}

/**
 * Сгенерировать палитру. Возвращает массив HEX без '#'.
 * Сначала самый светлый, в конце самый тёмный.
 * Некорректный baseColor/secondColor заменяется на дефолтный цвет, чтобы
 * генерация никогда не бросала исключение.
 */
export function generatePalette(opts: PaletteOptions): HexColor[] {
  const steps = Math.max(1, opts.steps);
  const contrast = clamp(opts.contrast ?? 0.5, 0, 1);
  const base = isValidHex(normalizeHex(opts.baseColor)) ? normalizeHex(opts.baseColor) : "318f63";
  const second = opts.secondColor && isValidHex(normalizeHex(opts.secondColor))
    ? normalizeHex(opts.secondColor)
    : "c0392b";
  opts = { ...opts, baseColor: base, secondColor: second };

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

  // Контраст управляет "глубиной" шкалы: при низком контрасте не заходим
  // в тёмную часть (палитра светлее), при высоком доходим до самого тёмного.
  // Явно выбираем позиции в [0, endPos] и вызываем scale(pos) для каждой,
  // т.к. chroma-js scale.colors(n) генерирует по 0..1 независимо от domain.
  const endPos = 0.15 + 0.85 * contrast;
  const palette: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = steps === 1 ? 0.5 : i / (steps - 1);
    palette.push(scale(t * endPos).hex());
  }
  return palette.map(normalizeHex);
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