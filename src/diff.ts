/**
 * Диф между текущим листом settings и тем, что соберёт форма.
 * Описывает изменения по каждой колонке/строке.
 */
import {
  SettingsSheet,
  SettingsColumn,
  SETTINGS_COLUMNS,
  CellDiff,
  SaveDiff,
  LEGEND_STEPS_MIN,
  LEGEND_STEPS_MAX,
} from "./settings";
import { toSettingsSheet } from "./serialize";
import { buildGrid } from "./googleSheetsWrite";
import type { MapSettingsForm } from "./settings";

/**
 * Сравнить текущий лист settings с собранным из формы.
 * Возвращает диф изменившихся и неизменных ячеек.
 *
 * Сравнение идёт на уровне физических ячеек (через buildGrid), так же,
 * как реальная запись в таблицу. Это даёт точный диф для обеих раскладок
 * (new/old) и не показывает ложных изменений, которые возникали при
 * сравнении абстрактных моделей.
 */
export function buildDiff(current: SettingsSheet, form: MapSettingsForm): SaveDiff {
  const next = toSettingsSheet(form);
  next.layout = current.layout ?? "new";

  const curGrid = buildGrid(current);
  const nextGrid = buildGrid(next);

  const changed: CellDiff[] = [];
  const unchanged: CellDiff[] = [];
  const maxRows = Math.max(curGrid.length, nextGrid.length);
  for (let r = 0; r < maxRows; r++) {
    const curRow = curGrid[r] ?? [];
    const nextRow = nextGrid[r] ?? [];
    const cols = Math.max(curRow.length, nextRow.length);
    for (let c = 0; c < cols; c++) {
      const before = curRow[c] ?? "";
      const after = nextRow[c] ?? "";
      const cell: CellDiff = {
        column: colName(c),
        row: r,
        before,
        after,
        changed: before !== after,
      };
      if (cell.changed) changed.push(cell);
      else unchanged.push(cell);
    }
  }
  return { changed, unchanged };
}

/** Имя колонки по индексу (0-based). */
function colName(c: number): SettingsColumn {
  return SETTINGS_COLUMNS[c] ?? (("COL" + c) as SettingsColumn);
}

export interface ValidationError {
  field: string;
  message: string;
}

/** Валидация формы перед сохранением. */
export function validateForm(form: MapSettingsForm): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!form.header.heading.trim()) {
    errors.push({ field: "heading", message: "Заголовок не может быть пустым." });
  }

  const steps = form.legend.steps;
  if (steps.length < LEGEND_STEPS_MIN || steps.length > LEGEND_STEPS_MAX) {
    errors.push({
      field: "legend",
      message: `Количество ступеней легенды должно быть от ${LEGEND_STEPS_MIN} до ${LEGEND_STEPS_MAX}.`,
    });
  }
  for (let i = 1; i < steps.length; i++) {
    if (steps[i].colorValue <= steps[i - 1].colorValue) {
      errors.push({ field: `legend.steps[${i}].colorValue`, message: "Пороги легенды должны строго возрастать." });
      break;
    }
  }
  for (let i = 0; i < steps.length; i++) {
    if (!/^[0-9a-f]{6}$/i.test(steps[i].color.replace(/^#/, ""))) {
      errors.push({ field: `legend.steps[${i}].color`, message: `Цвет "${steps[i].color}" не валидный HEX.` });
    }
  }

  // Тултип: каждый {value} должен существовать в data.
  const used = [...form.tooltip.template.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
  for (const v of used) {
    if (!form.tooltip.variables.includes(v)) {
      errors.push({ field: "tooltip", message: `Переменная {${v}} в тултипе отсутствует в данных.` });
    }
  }

  // Каждая словоформа должна иметь заполненные формы.
  for (const wf of form.tooltip.wordForms) {
    if (wf.forms.some((f) => !f.trim())) {
      errors.push({ field: `wordForm${wf.number}`, message: `Слово ^${wf.number}^ должно иметь заполненные формы.` });
    }
  }

  if (!form.annotation.sourceName.trim()) {
    errors.push({ field: "annotation.sourceName", message: "Название источника не может быть пустым." });
  }
  // Ссылка необязательна (см. buildAnnotation: без URL выводится просто текст
  // источника), поэтому пустое значение валидно. Непустое должно быть URL.
  if (form.annotation.sourceUrl.trim() !== "") {
    try {
      new URL(form.annotation.sourceUrl);
    } catch {
      errors.push({ field: "annotation.sourceUrl", message: "Ссылка на источник невалидна." });
    }
  }

  return errors;
}