import { useEffect, useRef, useState } from "react";
import type { MapSettingsForm, DataSheetData, DataRow, LegendStep } from "../settings";

interface Props {
  form: MapSettingsForm;
  data: DataSheetData;
}

const TILE_SIZE = 40;
const TILE_GAP = 3;
const PAD_X = 60;
const PAD_Y = 30;

/**
 * Цвет ступени легенды для значения.
 * Ступени упорядочены по возрастанию colorValue (порог = минимум ступени).
 * value меньше первого порога -> первая ступень; больше последнего -> последняя.
 * null (нет данных) -> noDataColor.
 *
 * Для categorical-палитры число сопоставляется со ступенью по ближайшему порогу
 * (категории в данных — числа, поэтому используем ту же шкалу порогов).
 */
export function colorForValue(
  value: number | null,
  steps: LegendStep[],
  noDataColor: string,
  palete: "numeric" | "categorical" = "numeric",
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return `#${noDataColor}`;
  }
  const sorted = [...steps].sort((a, b) => a.colorValue - b.colorValue);
  if (palete === "categorical") {
    // Для категорий сопоставляем по равенству/ближайшему порогу.
    const nearest = sorted.find((s) => s.colorValue === value)
      ?? sorted.reduce((best, s) =>
        Math.abs(s.colorValue - value) < Math.abs(best.colorValue - value) ? s : best,
        sorted[0]);
    return `#${nearest?.color ?? noDataColor}`;
  }
  let color = sorted[0]?.color ?? noDataColor;
  for (const s of sorted) {
    if (value >= s.colorValue) color = s.color;
    else break;
  }
  return `#${color}`;
}

function formatValue(v: number | null): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  // Локализуем десятичный разделитель: 138.5 -> 138,5.
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 1,
  }).format(v);
}

function Tile({
  row,
  form,
}: {
  row: DataRow;
  form: MapSettingsForm;
}) {
  const { colorBy } = form.map;
  const value = row.values[colorBy] ?? null;
  const hasData = value !== null && Number.isFinite(value);
  const color = colorForValue(value, form.legend.steps, form.tileStyle.noDataColor, form.map.colorPalete);
  const textColor = hasData ? `#${form.tileStyle.textColor}` : `#${form.tileStyle.noDataTextColor}`;
  const tooltip = hasData
    ? `${row.fullName}: ${formatValue(value)}`
    : form.tileStyle.noDataTooltip;

  return (
    <div
      className="map-preview__tile"
      title={tooltip}
      style={{
        left: PAD_X + (row.x ?? 0) * (TILE_SIZE + TILE_GAP),
        top: PAD_Y + (row.y ?? 0) * (TILE_SIZE + TILE_GAP),
        width: TILE_SIZE,
        height: TILE_SIZE,
        backgroundColor: color,
        color: textColor,
      }}
    >
      <span className="map-preview__name">{row.name}</span>
      <span className="map-preview__val">{formatValue(value)}</span>
    </div>
  );
}

/**
 * Макет плиточной карты. Отрисовывает регионы по координатам x/y,
 * раскрашивает по colorBy через ступени легенды. Обновляется в реальном времени.
 * Карта автоматически масштабируется под ширину контейнера (без горизонтального скролла).
 */
export function MapPreview({ form, data }: Props) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  const hasData = !!data && data.rows.length > 0;

  let naturalWidth = 1;
  let naturalHeight = 1;
  if (hasData && data) {
    let maxX = 0;
    let maxY = 0;
    for (const r of data.rows) {
      if (r.x !== null && r.x > maxX) maxX = r.x;
      if (r.y !== null && r.y > maxY) maxY = r.y;
    }
    naturalWidth = PAD_X * 2 + maxX * (TILE_SIZE + TILE_GAP) + TILE_SIZE;
    naturalHeight = PAD_Y * 2 + maxY * (TILE_SIZE + TILE_GAP) + TILE_SIZE;
  }

  // Подгоняем масштаб под доступную ширину контейнера.
  // Хуки всегда вызываются безусловно (требование React).
  // ResizeObserver есть не во всех браузерах — есть fallback на resize-событие.
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const available = el.clientWidth;
      if (available > 0) setScale(Math.min(1, available / naturalWidth));
    };
    update();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [naturalWidth]);

  if (!hasData || !data) {
    return <p className="muted">Нет данных для отображения карты.</p>;
  }

  return (
    <div className="map-preview" ref={outerRef}>
      <div
        className="map-preview__canvas"
        style={{
          width: naturalWidth,
          height: Math.ceil(naturalHeight * scale),
          overflow: "hidden",
        }}
      >
        <div
          className="map-preview__scaled"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {data.rows.map((row) => (
            <Tile key={row.fullName} row={row} form={form} />
          ))}
        </div>
      </div>
    </div>
  );
}