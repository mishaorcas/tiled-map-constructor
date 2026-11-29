/**
 * Утилиты для русских склонений и неразрывных пробелов.
 */

import { NON_BREAKING_SPACE } from "./settings";

/**
 * Русская плюральная форма по числу (1, 2, 5):
 *  - остаток 1 (кроме 11) -> форма 1
 *  - остаток 2-4 (кроме 12-14) -> форма 2
 *  - иначе -> форма 5
 */
export function pluralRu(
  n: number,
  forms: [string, string, string],
): string {
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
  return forms[2];
}

/** Подставить число со склонённым словом: "1 раз", "2 раза", "5 раз". */
export function formatNumberWithWord(
  n: number,
  forms: [string, string, string],
): string {
  return `${n} ${pluralRu(n, forms)}`;
}

/**
 * Автозамена пробелов на неразрывные.
 *
 * Правила:
 *  - перед годом: "в 2025 году" (пробелы вокруг числа года);
 *  - после коротких предлогов и союзов (<=3 букв).
 *
 * Возвращает текст с вставленными неразрывными пробелами.
 */
export function applySmartSpaces(text: string): string {
  const shortWords = [
    "в", "на", "по", "за", "из", "от", "до", "для", "при", "под",
    "над", "что", "как", "или", "и", "а", "но", "у", "о", "с", "к",
  ];
  // Граница слова по-кириллически: не перед/после другой буквы.
  const shortRe = new RegExp(
    `(?<![а-яёА-ЯЁ])(${shortWords.join("|")})\\s+`,
    "gi",
  );

  let out = text;
  // 1) Короткие предлоги/союзы: заменить обычный пробел на неразрывный.
  out = out.replace(shortRe, `$1${NON_BREAKING_SPACE}`);

  // 2) Перед годом: "2025 году" -> "2025\u00A0году".
  out = out.replace(/(\d)\s+(год\w*)/g, `$1${NON_BREAKING_SPACE}$2`);

  return out;
}

/**
 * Показать подсветку вставленных неразрывных пробелов (для UI).
 * Возвращает список позиций, где вставлен неразрывный пробел.
 */
export function findSmartSpaces(text: string): number[] {
  const positions: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === NON_BREAKING_SPACE) positions.push(i);
  }
  return positions;
}