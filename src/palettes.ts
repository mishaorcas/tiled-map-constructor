/**
 * Готовые цветовые схемы для плиточных карт.
 *
 * Взято из справочного документа «palettes_for_tile_maps», который содержит
 * восемь самостоятельных палитр, рассчитанных на разные визуальные задачи:
 * редакционная классика, количественные шкалы, diverging-отклонения,
 * категории, экология, ночная аналитика, публичная информация и культурная
 * премиальность.
 *
 * Каждая палитра — массив HEX-цветов (без '#').
 */
import chroma from "chroma-js";

export interface PalettePreset {
  /** Ключ (id) пресета. */
  id: string;
  /** Название. */
  name: string;
  /** Индекс/категория. */
  index: string;
  /** Назначение. */
  description: string;
  /** Цвета (HEX без '#'). */
  colors: string[];
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: "editorial",
    name: "Редакционная классика",
    index: "01 / EDITORIAL",
    description: "Сдержанная, тёплая и выразительная. Для журнальных разворотов и карт.",
    colors: ["E7DDC8", "B8C3B0", "78918A", "C8795B", "8D9EAF", "344B59"],
  },
  {
    id: "quantitative",
    name: "Холодная шкала данных",
    index: "02 / QUANTITATIVE",
    description: "Последовательный переход от светлого к насыщенному. Для одного показателя.",
    colors: ["F1F6F8", "D5E6ED", "A9CCDA", "6FA5BC", "397D9B", "174E6B"],
  },
  {
    id: "diverging",
    name: "Баланс и отклонение",
    index: "03 / DIVERGING",
    description: "Две расходящиеся ветви с нейтральным центром. Для выше/ниже нормы.",
    colors: ["9E4B43", "D58A78", "E9C9B9", "F2EFE8", "A9C9BC", "347765"],
  },
  {
    id: "categorical",
    name: "Различимые категории",
    index: "04 / CATEGORICAL",
    description: "Набор разных по тону цветов без порядка «меньше — больше».",
    colors: ["3E7892", "D17A55", "7A9665", "9B82A8", "C3A34F", "5D9C94"],
  },
  {
    id: "climate",
    name: "Климат и природа",
    index: "05 / CLIMATE",
    description: "Зелёные, песочные и водные оттенки для природы и экологии.",
    colors: ["E8DFC8", "C6B783", "91A477", "55765B", "75A9A5", "315D68"],
  },
  {
    id: "night",
    name: "Ночная аналитика",
    index: "06 / NIGHT MODE",
    description: "Глубокая основа и насыщенные акценты для тёмных макетов.",
    colors: ["172832", "284653", "3F817D", "D0A65A", "D17C68", "A69BC4"],
  },
  {
    id: "public",
    name: "Общественная информация",
    index: "07 / PUBLIC INFORMATION",
    description: "Чистые, ясные цвета для широкой аудитории и образования.",
    colors: ["245A83", "E5A52E", "36866F", "C65B4B", "7765A5", "5F737D"],
  },
  {
    id: "luxury",
    name: "Культурная премиальность",
    index: "08 / LUXURY & CULTURE",
    description: "Чернильная база и приглушённое золото для культурных атласов.",
    colors: ["202B35", "315D5A", "8D5360", "B28A4D", "657B91", "D8CBB4"],
  },
];

/** Найти пресет по id. */
export function getPalettePreset(id: string): PalettePreset | undefined {
  return PALETTE_PRESETS.find((p) => p.id === id);
}

/**
 * Применить пресет к заданному числу ступеней.
 * Если ступеней <= числа цветов — берём первые N цветов пресета.
 * Если больше — интерполируем шкалу между цветами пресета, чтобы получить
 * ровно N ступеней.
 */
export function applyPalettePreset(
  preset: PalettePreset,
  stepsCount: number,
): string[] {
  const count = Math.max(1, stepsCount);
  if (count <= preset.colors.length) {
    return preset.colors.slice(0, count).map((c) => c.toLowerCase());
  }
  // Интерполяция шкалы до нужного числа ступеней.
  try {
    const scale = chroma.scale(preset.colors.map((c) => `#${c}`)).mode("lab");
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      out.push(scale(t).hex().replace("#", "").toLowerCase());
    }
    return out;
  } catch {
    // Fallback: повторить последний цвет, если интерполяция недоступна.
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      out.push(preset.colors[Math.min(i, preset.colors.length - 1)].toLowerCase());
    }
    return out;
  }
}