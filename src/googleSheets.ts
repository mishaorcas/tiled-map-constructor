/**
 * Работа с Google Sheets: чтение data/settings/update_bottoms и запись settings.
 *
 * Чтение происходит через публичный gviz-эндпоинт (работает без ключа для
 * публичных таблиц). Запись — через Google Sheets API v4 (batchUpdate),
 * требует OAuth под аккаунтом редактора.
 */
import {
  DataSheetData,
  DataRow,
  DataColumnStats,
  SettingsSheet,
  SettingsRow,
  SettingsLayout,
  SETTINGS_COLUMNS,
  UpdateBottom,
  UpdateResult,
} from "./settings";
import { emptySettingsRow, parseNumeric } from "./serialize";

/** Достать spreadsheetId из URL. */
export function extractSpreadsheetId(url: string): string | null {
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : null;
}

/** Собрать URL публичного gviz-чтения листа по имени. */
export function gvizUrl(id: string, sheet: string): string {
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(sheet)}`;
}

/**
 * Получить название Google-таблицы без OAuth.
 * Использует публичную HTML-страницу таблицы и достаёт <title>.
 * Возвращает null, если название получить не удалось.
 */
export async function fetchSpreadsheetTitle(id: string): Promise<string | null> {
  try {
    const res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/htmlview?gid=0`);
    const html = await res.text();
    const m = html.match(/<title>([^<]*)<\/title>/i);
    if (!m) return null;
    // Убираем суффикс " - Google Диск" / " - Google Sheets".
    const title = m[1]
      .replace(/\s*-\s*Google\s*(Диск|Sheets|Документы)$/i, "")
      .trim();
    return title || null;
  } catch {
    return null;
  }
}

/** Получить сырой gviz-ответ в виде массива строк (string[][]). */
export async function fetchSheetValues(id: string, sheet: string): Promise<string[][]> {
  const res = await fetch(gvizUrl(id, sheet));
  const raw = await res.text();
  const start = raw.indexOf("google.visualization.Query.setResponse(");
  if (start === -1) throw new Error(`Не удалось прочитать лист "${sheet}".`);
  const jsonStart = raw.indexOf("(", start) + 1;
  const jsonEnd = raw.lastIndexOf(");");
  if (jsonEnd <= jsonStart) throw new Error(`Не удалось прочитать лист "${sheet}".`);
  const json = JSON.parse(raw.slice(jsonStart, jsonEnd));
  if (json.status !== "ok") throw new Error(`Ошибка чтения листа "${sheet}": ${json.errors?.message ?? ""}`);
  const cols = json.table.cols.map((c: { label?: string }) => c.label ?? "");
  const rows = json.table.rows.map((r: { c: Array<{ v?: unknown } | null> }) =>
    cols.map((_: string, i: number) => {
      const cell = r.c[i];
      return cell && cell.v !== undefined && cell.v !== null ? String(cell.v) : "";
    }),
  );
  // Для листов с именованными колонками (например data) заголовок приходит в
  // cols.labels, а rows содержат только данные. Чтобы parseDataValues видел
  // заголовок первой строкой, подставляем метки колонок в начало.
  // Для листов без меток (settings, update_bottoms) первой строкой уже идёт
  // сам заголовок, поэтому ничего не добавляем.
  if (cols.some((c: string) => c.trim() !== "")) {
    return [cols, ...rows];
  }
  return rows;
}

/** Прочитать и распарсить лист settings в SettingsSheet. */
export async function readSettings(id: string): Promise<SettingsSheet> {
  const values = await fetchSheetValues(id, "settings");
  if (values.length === 0) throw new Error("Лист settings пуст.");
  return parseSettingsValues(values);
}

/**
 * Признак "старого" формата: первая строка — это имена колонок, а не значения.
 * В новом формате значения настроек лежат уже в строке 1, поэтому строка 1
 * содержит, например, HTML-обёртки <font>, hex-цвета, или имена вроде "value",
 * но НЕ все 18 названий колонок подряд.
 */
function isOldLayout(values: string[][]): boolean {
  const head = values[0] ?? [];
  const first = (head[0] ?? "").trim();
  // Заголовок в старом формате — имя колонки "heading" (без HTML-обёртки).
  return first === "heading" && (head[1] ?? "").trim() === "subheading";
}

/**
 * Разобрать сырые значения листа settings на header, legendRows и wordFormRows.
 * Умеет и "новый", и "старый" формат (см. SettingsLayout):
 *
 *  - Новый: строка 1 — значения настроек, ниже блоками легенда, затем словоформы.
 *  - Старый: строка 1 — ИМЕНА колонок, строка 2 — смешанная строка настроек
 *    (заголовок, стили, тултип, аннотация, первая ступень, первая словоформа),
 *    ниже — остальные ступени и словоформы.
 */
export function parseSettingsValues(values: string[][]): SettingsSheet {
  const empty = { header: emptySettingsRow(), legendRows: [], wordFormRows: [] };
  if (values.length === 0) return { ...empty, layout: "new", rawValues: values };

  const layout: SettingsLayout = isOldLayout(values) ? "old" : "new";
  const sheet: SettingsSheet = { ...empty, layout, rawValues: values };

  if (layout === "new") {
    sheet.header = rowFrom(values[0]);
    for (let r = 1; r < values.length; r++) {
      const row = rowFrom(values[r]);
      if (row.wordFormNumber !== "" || row.wordFormValue !== "") {
        sheet.wordFormRows.push(row);
      } else if (row.color !== "" || row.colorValue !== "" || row.colorLegend !== "") {
        sheet.legendRows.push(row);
      }
    }
    return sheet;
  }

  // --- Старый формат ---
  // Строка 1 — имена колонок (пропускаем как заголовок схемы).
  // Строка 2 — смешанная строка настроек: настройки + первая ступень + первая словоформа.
  // ВАЖНО: в старом формате одна физическая строка может содержать И ступень
  // легенды (F/G/H), И словоформу (N/O/P/Q) одновременно. Ступень i живёт на
  // строке 1+i, словоформа j — тоже на строке 1+j (независимо друг от друга).
  // Поэтому ступени и словоформы извлекаются из КАЖДОЙ строки независимо.
  const header = rowFrom(values[1] ?? []);
  header.color = "";
  header.colorValue = "";
  header.colorLegend = "";
  header.wordFormNumber = "";
  header.wordFormValue = "";
  header.wordFormVar = "";
  header.wordFormText = "";
  sheet.header = header;

  for (let r = 1; r < values.length; r++) {
    const row = rowFrom(values[r]);
    // Слот легенды (F/G/H): ступень на строке r.
    if (row.color !== "" || row.colorValue !== "" || row.colorLegend !== "") {
      const l = emptySettingsRow();
      l.color = row.color;
      l.colorValue = row.colorValue;
      l.colorLegend = row.colorLegend;
      sheet.legendRows.push(l);
    }
    // Слот словоформы (N/O/P/Q): словоформа на строке r.
    if (row.wordFormNumber !== "" || row.wordFormValue !== "") {
      const w = emptySettingsRow();
      w.wordFormNumber = row.wordFormNumber;
      w.wordFormValue = row.wordFormValue;
      w.wordFormVar = row.wordFormVar;
      w.wordFormText = row.wordFormText;
      sheet.wordFormRows.push(w);
    }
  }

  return sheet;
}

/** Преобразовать массив значений в SettingsRow по известному порядку колонок. */
function rowFrom(values: string[]): SettingsRow {
  const row = emptySettingsRow();
  SETTINGS_COLUMNS.forEach((col, i) => {
    row[col] = values[i] ?? "";
  });
  return row;
}

/** Прочитать и распарсить лист data. */
export async function readData(id: string): Promise<DataSheetData> {
  const values = await fetchSheetValues(id, "data");
  if (values.length === 0) return { columns: [], rows: [], statsByColumn: {} };
  return parseDataValues(values);
}

/**
 * Разобрать сырые значения листа data в DataSheetData.
 * Отфильтровывает пустые/пробельные имена колонок (лишние столбцы в конце),
 * маппит значения по позиции реальной колонки через indexOf.
 */
export function parseDataValues(values: string[][]): DataSheetData {
  if (values.length === 0) return { columns: [], rows: [], statsByColumn: {} };
  const header = values[0];

  // Игнорируем пустые имена колонок (лишние столбцы в конце листа data).
  const columns = header.filter((c) => c && c.trim() !== "");

  const rows: DataRow[] = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    const num = (i: number) => parseNumeric(row[i]);
    const valuesByCol: Record<string, number | null> = {};
    columns.forEach((col) => {
      const idx = header.indexOf(col);
      if (idx >= 0) valuesByCol[col] = num(idx);
    });
    rows.push({
      fullName: row[0] ?? "",
      name: row[1] ?? "",
      x: num(2),
      y: num(3),
      values: valuesByCol,
    });
  }

  const statsByColumn: Record<string, DataColumnStats> = {};
  for (const col of columns) {
    const nums = rows
      .map((r) => r.values[col])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    if (nums.length === 0) continue;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2
      ? sorted[mid]
      : (sorted[mid - 1] + sorted[mid]) / 2;
    statsByColumn[col] = {
      key: col,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      median,
      sortedValues: sorted,
    };
  }

  return { columns, rows, statsByColumn };
}

/** Прочитать update_bottoms: 2 группы (Тест/Прод) x 2 вкладки. */
export async function readUpdateBottoms(id: string): Promise<UpdateBottom[]> {
  const values = await fetchSheetValues(id, "update_bottoms");
  return parseUpdateBottoms(values);
}

/**
 * Разобрать сырые строки update_bottoms в список ссылок.
 * Формат: строка 0 = id; строка 1 = заголовки групп; далее строки данных:
 * имя вкладки + по ссылке на каждую группу.
 */
export function parseUpdateBottoms(values: string[][]): UpdateBottom[] {
  const bottoms: UpdateBottom[] = [];
  let groups: string[] = [];
  const seenUrl = new Set<string>();
  for (let r = 0; r < values.length; r++) {
    const row = values[r];
    if (r === 1) {
      groups = row.slice(1).map((g) => g.trim());
      continue;
    }
    if (!row[0] || row[0].trim() === "" || row[0].trim() === "id") continue;
    const tab = row[0].trim().toLowerCase();
    for (let gi = 0; gi < groups.length; gi++) {
      const url = row[gi + 1];
      if (url && url.trim() !== "" && !seenUrl.has(url)) {
        seenUrl.add(url);
        bottoms.push({ tab, group: groups[gi], url: url.trim() });
      }
    }
  }
  return bottoms;
}

/** Вызвать ссылки обновления (4 GET) по очереди. */
/**
 * Внутренние домены Т—Ж, чьи эндпоинты обновления работают только внутри t-j.ru
 * и не отдают заголовок CORS для внешних сайтов. Их нельзя вызывать из
 * отдельного конструктора (например, размещённого на GitHub Pages) — иначе
 * браузер блокирует запрос и сыплет ошибками в консоль.
 */
const TJ_INTERNAL_HOSTS = [
  "sheets.gke.tjournal.tech",
  "feature-services.tinkoffjournal.ru",
];

/** Внутренний ли это URL Т—Ж (недоступный извне по CORS). */
function isInternalTjUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return TJ_INTERNAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/**
 * Вызвать ссылку обновления. Для внутренних эндпоинтов Т—Ж используется
 * fetch(mode: "no-cors"), т.к. они не отдают CORS-заголовок: в этом режиме
 * браузер отправляет запрос без требования CORS, а ответ возвращает как
 * "opaque" (нечитаемый). Для триггера обновления этого достаточно — сам
 * запрос доходит до сервера и побочный эффект выполняется, читать ответ
 * не нужно. Окна в браузере не открываются.
 */
async function callUpdateUrl(url: string): Promise<{ ok: boolean; status?: number; error?: string }> {
  if (isInternalTjUrl(url)) {
    try {
      // no-cors: запрос уходит на сервер, статус всегда 0 (opaque).
      await fetch(url, { method: "GET", mode: "no-cors" });
      return { ok: true };
    } catch (e) {
      // Истинная сетевая ошибка (нет сети, DNS и т.п.).
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const resp = await fetch(url);
  return { ok: resp.ok, status: resp.status };
}

export async function triggerUpdate(bottoms: UpdateBottom[]): Promise<UpdateResult> {
  const results: UpdateResult["results"] = [];
  for (const b of bottoms) {
    try {
      const r = await callUpdateUrl(b.url);
      results.push({ url: b.url, tab: b.tab, ok: r.ok, status: r.status, error: r.error });
    } catch (e) {
      results.push({
        url: b.url,
        tab: b.tab,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return {
    triggered: true,
    hasErrors: results.some((r) => !r.ok),
    results,
  };
}