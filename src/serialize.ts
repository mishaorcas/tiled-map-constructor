/**
 * Сериализация между формой (MapSettingsForm) и листом settings (SettingsSheet).
 *
 * Лист settings — прямоугольная сетка. Первая строка — "головная" (заголовки,
 * стили, тултип, аннотация). Далее строки легенды (color/colorValue/colorLegend),
 * затем строки словоформ (wordFormNumber/wordFormValue/wordFormVar/wordFormText).
 */
import {
  MapSettingsForm,
  SettingsSheet,
  SettingsRow,
  SETTINGS_COLUMNS,
  HexColor,
  ColorPalete,
  WordFormMode,
  GRAY_FONT_OPEN,
  GRAY_FONT_CLOSE,
  SUBHEADING_FONT_OPEN,
  SUBHEADING_FONT_CLOSE,
} from "./settings";

/** Пустая строка settings. */
export function emptySettingsRow(): SettingsRow {
  const row = {} as SettingsRow;
  for (const c of SETTINGS_COLUMNS) row[c] = "";
  return row;
}

/** Нормализация HEX: убрать '#' и привести к нижнему регистру. */
/**
 * Нормализация HEX: убрать '#', привести к нижнему регистру.
 * 3-значный hex (FFF, 999) раскрывается в 6-значный (ffffff, 999999),
 * т.к. input[type=color] требует 6-значный формат.
 */
export function normalizeHex(hex: string): HexColor {
  let h = hex.replace(/^#/, "").trim().toLowerCase();
  // 3-значный hex -> 6-значный (дублирование): FFF -> ffffff, 999 -> 999999.
  if (/^[0-9a-f]{3}$/.test(h)) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  return h;
}

/**
 * Форматировать HEX для записи в таблицу: нормализованный цвет с префиксом '#'.
 * Напр. "FFF" -> "#ffffff", "41B47E" -> "#41b47e".
 */
export function formatHexForSheet(hex: string): string {
  return `#${normalizeHex(hex)}`;
}

/**
 * Надёжный парсинг числа из строки таблицы.
 * Поддерживает и десятичную запятую ("62,5"), и точку ("62.5"),
 * и пробелы-разделители тысяч ("1 000"). Возвращает null, если не число.
 */
export function parseNumeric(v: string | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (s === "") return null;
  // Убрать неразрывные и обычные пробелы тысяч.
  s = s.replace(/[\s\u00a0\u202f]/g, "");
  // Привести десятичную запятую к точке.
  s = s.replace(",", ".");
  // Юникод-минус (U+2212), часто вставляется редакторами/из Excel — к ASCII "-".
  s = s.replace(/\u2212/g, "-");
  // Отбросить хвост-суффикс, если есть (напр. "30%" -> 30).
  const m = s.match(/^[+-]?\d*\.?\d+/);
  if (!m) return null;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? n : null;
}

/** Обернуть в серый <font>, если ещё не обёрнут. */
export function wrapGray(text: string): string {
  if (text.startsWith(GRAY_FONT_OPEN) && text.endsWith(GRAY_FONT_CLOSE)) {
    return text;
  }
  return `${GRAY_FONT_OPEN}${text}${GRAY_FONT_CLOSE}`;
}

/** Снять серую обёртку. */
export function unwrapGray(text: string): string {
  if (text.startsWith(GRAY_FONT_OPEN) && text.endsWith(GRAY_FONT_CLOSE)) {
    return text.slice(GRAY_FONT_OPEN.length, -GRAY_FONT_CLOSE.length);
  }
  return text;
}

/** Снять обёртку подзаголовка <font color="black">, если есть. */
export function unwrapSubheading(text: string): string {
  if (text.startsWith(SUBHEADING_FONT_OPEN) && text.endsWith(SUBHEADING_FONT_CLOSE)) {
    return text.slice(SUBHEADING_FONT_OPEN.length, -SUBHEADING_FONT_CLOSE.length);
  }
  return text;
}

/** Оставить в строке только hex-подобную часть (для textColor и т.п.). */
function stripHtmlTag(text: string): string {
  return text.replace(/<\/?[^>]+>/g, "").trim();
}

/**
 * Форма -> SettingsSheet.
 * Возвращает строки в том же порядке, что и таблица.
 */
export function toSettingsSheet(form: MapSettingsForm): SettingsSheet {
  const header = emptySettingsRow();
  header.heading = wrapGray(form.header.heading);
  header.subheading = form.header.subheading
    ? `${SUBHEADING_FONT_OPEN}${form.header.subheading}${SUBHEADING_FONT_CLOSE}`
    : "";
  header.sortBy = form.map.sortBy;
  header.colorBy = form.map.colorBy;
  header.colorPalete = form.map.colorPalete;
  header.textColor = formatHexForSheet(form.tileStyle.textColor);
  header.noDataColor = formatHexForSheet(form.tileStyle.noDataColor);
  header.noDataTextColor = formatHexForSheet(form.tileStyle.noDataTextColor);
  header.noDataTooltip = form.tileStyle.noDataTooltip;
  header.tooltip = wrapGray(form.tooltip.template);
  // Если аннотация не редактировалась пользователем (сохранён исходный текст),
  // пишем её без изменений — иначе пересобираем из полей формы.
  header.annotation = form.annotation.raw !== undefined
    ? form.annotation.raw
    : buildAnnotation(form);

  // Легенда: по строке на ступень.
  const legendRows: SettingsRow[] = form.legend.steps.map((step, i) => {
    const row = emptySettingsRow();
    row.color = formatHexForSheet(step.color);
    row.colorValue = String(step.colorValue);
    // Единица измерения добавляется к подписи первой строки.
    const unitSuffix = i === 0 && form.legend.unit ? ` ${form.legend.unit}` : "";
    row.colorLegend = `${step.colorLegend}${unitSuffix}`;
    return row;
  });

  // Словоформы: по 3 строки на каждое слово (wordFormNumber).
  const wordFormRows: SettingsRow[] = [];
  for (const wf of form.tooltip.wordForms) {
    const valueCols = wf.mode === "number" ? ["1", "2", "5"] : ["+", "-", "0"];
    for (let k = 0; k < 3; k++) {
      const row = emptySettingsRow();
      row.wordFormNumber = String(wf.number);
      row.wordFormValue = valueCols[k];
      row.wordFormVar = wf.varColumn;
      row.wordFormText = wf.forms[k];
      wordFormRows.push(row);
    }
  }

  return { header, legendRows, wordFormRows };
}

/**
 * SettingsSheet -> форма.
 * Заполняет то, что удаётся распознать; непонятное возвращает как есть.
 */
export function fromSettingsSheet(sheet: SettingsSheet): MapSettingsForm {
  const h = sheet.header;

  const header = {
    heading: unwrapGray(h.heading),
    subheading: unwrapSubheading(h.subheading),
    smartSpaces: true,
  };

  const map = {
    sortBy: h.sortBy,
    colorBy: h.colorBy,
    colorPalete: (h.colorPalete as ColorPalete) || "numeric",
  };

  // Собираем ступени из строк легенды, отбрасывая пустые строки.
  const rawSteps = sheet.legendRows
    .filter((r) => r.colorValue !== "" || r.color !== "")
    .map((r) => ({
      colorValue: parseFloat(r.colorValue),
      colorLegend: stripHtmlTag(r.colorLegend),
      color: normalizeHex(r.color),
    }));

  // Дедупликация: убираем повторные ступени с одинаковым порогом
  // (в реальных таблицах встречаются дубликаты, например две строки "150").
  const steps: typeof rawSteps = [];
  for (const s of rawSteps) {
    if (!steps.some((e) => e.colorValue === s.colorValue)) {
      steps.push(s);
    }
  }

  // Единица измерения — из первой строки, отбрасываем порог в начале.
  // Напр. "0 тыс. руб." -> порог "0", единица "тыс. руб.".
  // Снимаем единицу с подписей всех ступеней (идемпотентность roundtrip).
  const firstLegend = steps[0]?.colorLegend ?? "";
  let unit = "";
  if (steps.length > 0 && firstLegend !== "") {
    const m = firstLegend.match(/^(\S+)\s+(.+)$/);
    if (m && !/^[+-]?\d/.test(m[2])) {
      unit = m[2];
      steps.forEach((s, i) => {
        if (s.colorLegend.endsWith(unit)) {
          steps[i] = { ...s, colorLegend: s.colorLegend.slice(0, -unit.length).trim() };
        }
      });
    }
  }

  const tileStyle = {
    textColor: normalizeHex(stripHtmlTag(h.textColor) || "#FFF"),
    noDataColor: normalizeHex(stripHtmlTag(h.noDataColor) || "#EEEEEE"),
    noDataTextColor: normalizeHex(stripHtmlTag(h.noDataTextColor) || "#999"),
    noDataTooltip: h.noDataTooltip,
  };

  // Сгруппировать словоформы по wordFormNumber.
  const wordForms: MapSettingsForm["tooltip"]["wordForms"] = [];
  const byNum = new Map<string, SettingsRow[]>();
  for (const r of sheet.wordFormRows) {
    const num = r.wordFormNumber;
    if (!num) continue;
    if (!byNum.has(num)) byNum.set(num, []);
    byNum.get(num)!.push(r);
  }
  for (const [num, rows] of byNum) {
    const mode: WordFormMode = rows.some((r) => r.wordFormValue === "+") ? "sign" : "number";
    const forms: [string, string, string] = ["", "", ""];
    rows.forEach((r) => {
      const idx = r.wordFormValue === "1" || r.wordFormValue === "+" ? 0
        : r.wordFormValue === "2" || r.wordFormValue === "-" ? 1
        : 2;
      forms[idx] = r.wordFormText;
    });
    wordForms.push({ number: Number(num), varColumn: rows[0].wordFormVar, mode, forms });
  }

  const annotation = parseAnnotation(h.annotation);

  return {
    header,
    map,
    legend: { unit, steps },
    tileStyle,
    tooltip: {
      template: unwrapGray(h.tooltip),
      variables: [],
      wordForms,
      allowedHtml: true,
    },
    annotation,
    palette: defaultPalette(steps[0]?.color),
  };
}

/**
 * Палитра по умолчанию. Если передан базовый цвет (из первой ступени легенды),
 * используем его, иначе стандартный зелёный.
 */
export function defaultPalette(baseColor?: string): MapSettingsForm["palette"] {
  return {
    scaleType: "single",
    baseColor: (baseColor && /^[0-9a-f]{6}$/.test(baseColor)) ? baseColor : "318f63",
    secondColor: "c0392b",
    contrast: 0.5,
  };
}

/** Экранировать HTML-спецсимволы (защита от XSS в аннотации). */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Разрешать только безопасные URL-схемы (http/https/mailto). Иначе пусто. */
function safeUrl(value: string): string {
  const trimmed = value.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return "";
}

/** Построить аннотацию по шаблону из реальной таблицы. */
export function buildAnnotation(form: MapSettingsForm): string {
  const { sourceName, sourceUrl, showMissingRegionsNote } = form.annotation;
  const missingNote = showMissingRegionsNote
    ? "На графике могут быть отображены не все регионы из&#8209;за отсутствия данных. "
    : "";
  const name = escapeHtml(sourceName);
  const url = safeUrl(sourceUrl);
  const source = url
    ? `Источник: <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color: #1314c3; text-decoration:none">${name}</a>`
    : `Источник: ${name}`;
  return `Наводите на регионы, чтобы получить больше информации. ${missingNote}${source}`;
}

/** Разобрать аннотацию в форму. */
function parseAnnotation(raw: string): MapSettingsForm["annotation"] {
  const linkMatch = raw.match(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/);
  const hasMissing = raw.includes("не все регионы");
  return {
    sourceName: linkMatch?.[2] ?? "",
    sourceUrl: linkMatch?.[1] ?? "",
    showMissingRegionsNote: hasMissing,
    // Сохраняем исходный текст: он используется при сохранении, пока поля
    // аннотации не изменены, чтобы не потерять несколько источников и пр.
    raw,
  };
}