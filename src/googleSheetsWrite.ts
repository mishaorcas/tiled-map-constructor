/**
 * Запись настроек обратно в Google Sheets (API v4, values:batchUpdate).
 *
 * Требует access_token, полученный через OAuth (см. googleAuth.ts).
 *
 * Ключевой принцип: **перезаписываются только изменённые ячейки**, а все прочие
 * значения в таблице сохраняются без изменений. Это защищает уже заполненные
 * таблицы от затирания настроек, легенды и словоформ, которые сервис не трогал.
 */
import { SETTINGS_COLUMNS, type SettingsSheet, type SettingsRow } from "./settings";

export interface WriteResult {
  ok: boolean;
  updatedCells?: number;
  status?: number;
  error?: string;
}

/** Номера колонок A..R (0-based индекс -> буква Excel). */
const COLUMN_NAMES = ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R"];

function colLetter(i: number): string {
  return COLUMN_NAMES[i] ?? String.fromCharCode(65 + i);
}

/** Пустая SettingsRow (все колонки пустые). */
function emptyRow(): SettingsRow {
  const row = {} as SettingsRow;
  for (const c of SETTINGS_COLUMNS) row[c] = "";
  return row;
}

/** Преобразовать одну SettingsRow в массив по порядку колонок. */
function rowToArray(row: SettingsRow): string[] {
  return SETTINGS_COLUMNS.map((c) => row[c] ?? "");
}

/**
 * Собрать физическую сетку листа settings из SettingsSheet с учётом раскладки.
 *
 * "new": строка 1 — значения настроек, ниже легенда, затем словоформы.
 * "old": строка 1 — ИМЕНА колонок, строка 2 — смешанная строка настроек
 *        (настройки + первая ступень + первая словоформа), ниже — остальные
 *        ступени и словоформы.
 */
export function buildGrid(sheet: SettingsSheet): string[][] {
  const layout = sheet.layout ?? "new";
  const grid: string[][] = [];

  if (layout === "old") {
    // Строка 1 — имена колонок.
    grid.push([...SETTINGS_COLUMNS]);
    // Строка 2 — смешанная строка настроек + первая ступень + первая словоформа.
    // В старом формате каждая строка может содержать И ступень легенды (F/G/H),
    // И словоформу (N/O/P/Q). Поэтому на строку r записываем ступень legendRows[r-1]
    // и словоформу wordFormRows[r-1] вместе.
    const maxRows = Math.max(sheet.legendRows.length, sheet.wordFormRows.length);
    for (let r = 0; r < maxRows; r++) {
      // Настройки записываются ТОЛЬКО в строку 2 (r=0); в остальных строках
      // слоты настроек пусты, потому что в старом формате они живут лишь в
      // смешанной строке 2.
      const row: SettingsRow = r === 0 ? { ...sheet.header } : emptyRow();
      const l = sheet.legendRows[r];
      if (l) {
        row.color = l.color;
        row.colorValue = l.colorValue;
        row.colorLegend = l.colorLegend;
      }
      const w = sheet.wordFormRows[r];
      if (w) {
        row.wordFormNumber = w.wordFormNumber;
        row.wordFormValue = w.wordFormValue;
        row.wordFormVar = w.wordFormVar;
        row.wordFormText = w.wordFormText;
      }
      grid.push(rowToArray(row));
    }
    return grid;
  }

  // "new" — обычная компоновка: головная строка + легенда + словоформы.
  const rows = [sheet.header, ...sheet.legendRows, ...sheet.wordFormRows];
  for (const row of rows) grid.push(rowToArray(row));
  return grid;
}

/** Одна изменённая ячейка (0-based row/col). */
export interface CellUpdate {
  row: number;
  col: number;
  value: string;
}

/**
 * Найти изменённые ячейки между текущей (rawValues) и новой сеткой.
 * Возвращает только те ячейки, значения в которых реально отличаются.
 */
export function diffGrid(current: string[][] | undefined, next: string[][]): CellUpdate[] {
  const rows = Math.max(current?.length ?? 0, next.length);
  const updates: CellUpdate[] = [];
  for (let r = 0; r < rows; r++) {
    const curRow = current?.[r] ?? [];
    const nextRow = next[r] ?? [];
    const cols = Math.max(curRow.length, nextRow.length);
    for (let c = 0; c < cols; c++) {
      const before = curRow[c] ?? "";
      const after = nextRow[c] ?? "";
      if (before !== after) updates.push({ row: r, col: c, value: after });
    }
  }
  return updates;
}

/**
 * Сгруппировать изменённые ячейки в диапазоны по строкам (смежные колонки
 * объединяются), чтобы записать их минимальным числом запросов.
 */
export function groupIntoRanges(updates: CellUpdate[]): Array<{ range: string; values: string[][] }> {
  const byRow = new Map<number, Map<number, string>>();
  for (const u of updates) {
    if (!byRow.has(u.row)) byRow.set(u.row, new Map());
    byRow.get(u.row)!.set(u.col, u.value);
  }
  const ranges: Array<{ range: string; values: string[][] }> = [];
  const rows = [...byRow.keys()].sort((a, b) => a - b);
  for (const row of rows) {
    const cols = [...byRow.get(row)!.keys()].sort((a, b) => a - b);
    let runStart = cols[0];
    let prev = cols[0];
    for (let i = 1; i <= cols.length; i++) {
      const c = cols[i];
      if (c === undefined || c !== prev + 1) {
        const runValues: string[] = [];
        for (let cc = runStart; cc <= prev; cc++) runValues.push(byRow.get(row)!.get(cc) ?? "");
        ranges.push({
          range: `settings!${colLetter(runStart)}${row + 1}:${colLetter(prev)}${row + 1}`,
          values: [runValues],
        });
        runStart = c;
        prev = c;
      } else {
        prev = c;
      }
    }
  }
  return ranges;
}

/** Выполнить пакетную запись по заданным диапазонам. */
async function batchWrite(
  spreadsheetId: string,
  token: string,
  data: Array<{ range: string; values: string[][] }>,
): Promise<WriteResult> {
  if (data.length === 0) return { ok: true, updatedCells: 0 };
  const payload = {
    valueInputOption: "USER_ENTERED",
    data,
  };
  try {
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
    );
    if (!res.ok) {
      const body = await res.text();
      return { ok: false, status: res.status, error: `Google API: ${res.status} — ${body.slice(0, 300)}` };
    }
    const json = await res.json();
    const updated = json?.totalUpdatedCells as number | undefined;
    return { ok: true, updatedCells: updated };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Сохранить изменения: перезаписывает только ячейки, отличающиеся от текущего
 * состояния таблицы (currentValues). Всё остальное остаётся нетронутым.
 */
export async function writeSettingsGrid(
  spreadsheetId: string,
  token: string,
  grid: string[][],
  currentValues?: string[][],
): Promise<WriteResult> {
  const updates = diffGrid(currentValues, grid);
  if (updates.length === 0) return { ok: true, updatedCells: 0 };
  const ranges = groupIntoRanges(updates);
  return batchWrite(spreadsheetId, token, ranges);
}