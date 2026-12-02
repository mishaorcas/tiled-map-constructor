/**
 * Модель данных веб-конструктора плиточной карты.
 *
 * Схема сверена с реальной шаблонной таблицей
 * (spreadsheetId 1mJpY3J3sQxttCYJU1Ox_thbE1-bYgDUIlaDd32xdEyA).
 *
 * Лист `settings` — прямоугольная сетка (17 колонок), НЕ пары ключ-значение.
 * Легенда и словоформы хранятся по несколько строк подряд в тех же колонках.
 */

/* ============================================================
 * 1. Общие типы и константы
 * ============================================================ */

/** HEX-цвет без '#', например '41b47e'. */
export type HexColor = string;

/** Невидимый пробел в методичке — U+00A0 (nbsp). */
export const NON_BREAKING_SPACE = "\u00A0";
/** Неразрывный дефис U+2011 (используется в «из&#8209;за»). */
export const NON_BREAKING_HYPHEN = "\u2011";

/** Обёртка подписей и тултипа в серый <font>. */
export const GRAY_FONT_OPEN = '<font color="#808080">';
export const GRAY_FONT_CLOSE = "</font>";
/** Обёртка подзаголовка в шаблоне — <font color="black">. */
export const SUBHEADING_FONT_OPEN = '<font color="black">';
export const SUBHEADING_FONT_CLOSE = "</font>";

/** Ограничения легенды. */
export const LEGEND_STEPS_MIN = 4;
export const LEGEND_STEPS_MAX = 10;
export const LEGEND_STEPS_DEFAULT = 5;

/** Тип палитры. */
export type ColorPalete = "numeric" | "categorical";

/* ============================================================
 * 2. Схема листа settings (как в Google Sheets)
 * ============================================================ */

/** Названия колонок settings (порядок соответствует таблице). */
export const SETTINGS_COLUMNS = [
  "heading",
  "subheading",
  "sortBy",
  "colorBy",
  "colorPalete",
  "color",
  "colorValue",
  "colorLegend",
  "textColor",
  "noDataColor",
  "noDataTextColor",
  "noDataTooltip",
  "tooltip",
  "wordFormNumber",
  "wordFormValue",
  "wordFormVar",
  "wordFormText",
  "annotation",
] as const;
export type SettingsColumn = (typeof SETTINGS_COLUMNS)[number];

/** Строка листа settings — массив значений по колонкам. */
export type SettingsRow = Record<SettingsColumn, string>;

/**
 * Разобранная схема settings.
 * legendRows — строки с цветом/порогом/подписью;
 * wordFormRows — строки словоформ.
 */
/** Раскладка листа settings.
 *
 * "new" — значения настроек лежат в строке 1, ниже блоками легенда, затем словоформы.
 * "old" — строка 1 содержит ИМЕНА колонок, а строка 2 — смешанную строку настроек
 *         (заголовок, стили, тултип, аннотация, первая ступень, первая словоформа),
 *         ниже — остальные ступени и словоформы.
 */
export type SettingsLayout = "old" | "new";

export interface SettingsSheet {
  header: SettingsRow;
  legendRows: SettingsRow[];
  wordFormRows: SettingsRow[];
  /** Раскладка листа; по умолчанию "new". */
  layout?: SettingsLayout;
  /** Исходная прямоугольная сетка листа settings как прочитана (для точечной записи). */
  rawValues?: string[][];
}

/* ============================================================
 * 3. Форма редактора (UI-модель)
 * ============================================================ */

export interface HeaderForm {
  /** Заголовок (без обёртки <font>). */
  heading: string;
  /** Подзаголовок; пустая строка => пустая ячейка. */
  subheading: string;
  /** Включена ли автозамена неразрывных пробелов. */
  smartSpaces: boolean;
}

export interface LegendStep {
  /** Порог (colorValue). */
  colorValue: number;
  /** Подпись (colorLegend). */
  colorLegend: string;
  /** HEX-цвет (color), без '#'. */
  color: HexColor;
}

export interface LegendForm {
  /** Единица измерения, добавляется к подписи первой строки. */
  unit: string;
  steps: LegendStep[];
}

/** Тип шкалы для генерации палитры. */
export type ScaleType = "single" | "diverging";

/**
 * Настройки генерации палитры (UI-состояние, в settings не пишется).
 */
export interface PaletteSettings {
  /** Тип шкалы: single (светлый→тёмный) или diverging (A→B). */
  scaleType: ScaleType;
  /** Базовый цвет (или цвет A для diverging). */
  baseColor: HexColor;
  /** Цвет B для diverging. */
  secondColor: HexColor;
  /** Контраст/яркость 0..1; больше — темнее. */
  contrast: number;
}

/** Режим склонений. */
export type WordFormMode = "number" | "sign";

/** Одна словоформа: привязана к столбцу data (wordFormVar). */
export interface WordForm {
  /** Номер слова (wordFormNumber): 1, 2, ... */
  number: number;
  /** Столбец из data, определяющий форму (wordFormVar). */
  varColumn: string;
  mode: WordFormMode;
  /** Формы: [1,2,5] для number, [+,-,0] для sign. */
  forms: [string, string, string];
}

export interface TooltipForm {
  /** Текст тултипа с плейсхолдерами {value}, {salary_mean}, ... */
  template: string;
  /** Столбцы data, доступные для вставки. */
  variables: string[];
  wordForms: WordForm[];
  /** Разрешён ли простой HTML. */
  allowedHtml: boolean;
}

/** Поля форматирования плиток. */
export interface TileStyle {
  /** textColor — цвет текста в плитках. */
  textColor: HexColor;
  /** noDataColor — цвет плитки без данных. */
  noDataColor: HexColor;
  /** noDataTextColor — цвет текста без данных. */
  noDataTextColor: HexColor;
  /** noDataTooltip — тултип при отсутствии данных. */
  noDataTooltip: string;
}

export interface AnnotationForm {
  sourceName: string;
  sourceUrl: string;
  /** Показывать ли фразу про отсутствующие регионы. */
  showMissingRegionsNote: boolean;
  /**
   * Исходный текст аннотации, как он был прочитан из таблицы.
   * Пока пользователь не менял поля аннотации, при сохранении пишем его
   * без изменений — это защищает от потери данных (например, нескольких
   * источников или свободного текста, которые UI-модель не умеет собрать).
   * Заполняется в fromSettingsSheet; очищается при редактировании полей.
   */
  raw?: string;
}

/** Полная модель формы. */
export interface MapSettingsForm {
  header: HeaderForm;
  /** sortBy / colorBy / colorPalete. */
  map: {
    sortBy: string;
    colorBy: string;
    colorPalete: ColorPalete;
  };
  legend: LegendForm;
  tileStyle: TileStyle;
  tooltip: TooltipForm;
  annotation: AnnotationForm;
  /** Настройки генерации палитры (UI, не пишется в settings). */
  palette: PaletteSettings;
}

/* ============================================================
 * 4. Схема листа data (только чтение)
 * ============================================================ */

export interface DataRow {
  fullName: string;
  name: string;
  x: number | null;
  y: number | null;
  values: Record<string, number | null>;
}

export interface DataColumnStats {
  key: string;
  min: number;
  max: number;
  median: number;
  sortedValues: number[];
}

export interface DataSheetData {
  columns: string[];
  rows: DataRow[];
  statsByColumn: Record<string, DataColumnStats>;
}

/* ============================================================
 * 5. update_bottoms (триггер обновления)
 * ============================================================ */

export interface UpdateBottom {
  /** Имя вкладки из обновления: data | settings. */
  tab: string;
  /** Группа: Тест | Прод. */
  group: string;
  url: string;
}

export interface UpdateResult {
  triggered: boolean;
  hasErrors: boolean;
  results: Array<{ url: string; tab: string; ok: boolean; status?: number; error?: string }>;
}

/* ============================================================
 * 6. Диф перед записью
 * ============================================================ */

export interface CellDiff {
  column: SettingsColumn;
  row: number;
  before: string;
  after: string;
  changed: boolean;
}

export interface SaveDiff {
  changed: CellDiff[];
  unchanged: CellDiff[];
}

/* ============================================================
 * 7. Сниппет для статьи
 * ============================================================ */

export interface ArticleSnippet {
  jsonConfig: string;
  featureLine: string;
  mapUrl: string;
}