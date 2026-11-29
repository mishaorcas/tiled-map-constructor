/**
 * Запись настроек обратно в Google Sheets (API v4, values:batchUpdate).
 *
 * Требует access_token, полученный через OAuth (см. googleAuth.ts).
 * Значение записывается "в столбцы" по прямоугольной схеме листа settings:
 *   строка 1 — головная (заголовки, стили, тултип, аннотация);
 *   далее — строки легенды и словоформ.
 */
import { SETTINGS_COLUMNS, type SettingsSheet } from "./settings";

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

/**
 * Собрать значения листа settings из SettingsSheet.
 * Возвращает массив строк (grid), готовый к записи в A1:range.
 */
export function buildGrid(sheet: SettingsSheet): string[][] {
  const rows = [sheet.header, ...sheet.legendRows, ...sheet.wordFormRows];
  const grid: string[][] = [];
  for (const row of rows) {
    const line: string[] = [];
    for (const col of SETTINGS_COLUMNS) {
      line.push(row[col] ?? "");
    }
    grid.push(line);
  }
  return grid;
}

/**
 * Записать весь лист settings в таблицу через batchUpdate.
 * Перезаписывает область начиная с A1 размером grid.
 */
export async function writeSettingsGrid(
  spreadsheetId: string,
  token: string,
  grid: string[][],
): Promise<WriteResult> {
  const lastRow = grid.length;
  const lastCol = Math.max(1, ...grid.map((r) => r.length));
  const range = `settings!A1:${colLetter(lastCol - 1)}${lastRow}`;

  const payload = {
    valueInputOption: "USER_ENTERED",
    data: [{ range, values: grid }],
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
