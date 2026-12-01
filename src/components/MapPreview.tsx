import { useEffect, useRef, useState } from "react";
import type { MapSettingsForm, DataSheetData, DataRow, LegendStep } from "../settings";
import { buildAnnotation } from "../serialize";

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

interface TileHover {
  row: DataRow;
  /** Позиция курсора внутри карты (natural-координаты). */
  x: number;
  y: number;
  /** Позиция плитки (natural-координаты), для выбора стороны тултипа. */
  left: number;
  top: number;
}

function Tile({
  row,
  form,
  onHover,
  onMove,
  onLeave,
}: {
  row: DataRow;
  form: MapSettingsForm;
  onHover: (h: TileHover) => void;
  onMove: (x: number, y: number) => void;
  onLeave: () => void;
}) {
  const { colorBy } = form.map;
  const value = row.values[colorBy] ?? null;
  const hasData = value !== null && Number.isFinite(value);
  const color = colorForValue(value, form.legend.steps, form.tileStyle.noDataColor, form.map.colorPalete);
  const textColor = hasData ? `#${form.tileStyle.textColor}` : `#${form.tileStyle.noDataTextColor}`;

  const left = PAD_X + (row.x ?? 0) * (TILE_SIZE + TILE_GAP);
  const top = PAD_Y + (row.y ?? 0) * (TILE_SIZE + TILE_GAP);

  const handleMove = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = left + (e.clientX - rect.left);
    const y = top + (e.clientY - rect.top);
    onMove(x, y);
  };

  return (
    <div
      className="map-preview__tile"
      style={{
        left,
        top,
        width: TILE_SIZE,
        height: TILE_SIZE,
        backgroundColor: color,
        color: textColor,
      }}
      onMouseEnter={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        onHover({
          row,
          x: left + (e.clientX - rect.left),
          y: top + (e.clientY - rect.top),
          left,
          top,
        });
      }}
      onMouseMove={handleMove}
      onMouseLeave={onLeave}
      onFocus={() =>
        onHover({
          row,
          x: left + TILE_SIZE / 2,
          y: top + TILE_SIZE,
          left,
          top,
        })
      }
      onBlur={onLeave}
      tabIndex={0}
    >
      <span className="map-preview__name">{row.name}</span>
    </div>
  );
}

/**
 * Всплывающий тултип. Позиционируется в зависимости от того, где плитка:
 * слева карты -> справа от курсора; справа -> слева; по центру -> под курсором.
 * Ближе к курсору (отступ 6px).
 */
function TooltipBubble({
  hover,
  title,
  info,
  scale,
  naturalWidth,
  naturalHeight,
}: {
  hover: TileHover;
  title: string;
  info: string;
  scale: number;
  naturalWidth: number;
  naturalHeight: number;
}) {
  // Позиционируем по стороне плитки:
  // слева карты -> тултип справа от курсора; справа -> слева.
  // сверху карты -> тултип ниже курсора; снизу -> выше.
  // Все координаты переводим в масштабированные (× scale), иначе тултип
  // на нижних/правых плитках выходит за границу canvas (overflow:hidden)
  // и не отображается.
  const isLeftHalf = hover.left < naturalWidth / 2;
  const isTopHalf = hover.top < naturalHeight / 2;

  const x = hover.x * scale;
  const y = hover.y * scale;

  const style: React.CSSProperties = {
    left: x,
    top: y + (isTopHalf ? 14 : -14) * scale,
    transform: isLeftHalf
      ? "translate(12px, -50%)"            // слева карты -> справа от курсора
      : "translate(calc(-100% - 12px), -50%)", // справа -> слева от курсора
  };

  return (
    <div className="map-preview__tooltip" style={style}>
      {title && <div className="map-preview__tooltip-title">{title}</div>}
      <div className="map-preview__tooltip-info">{info}</div>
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
  const [hover, setHover] = useState<TileHover | null>(null);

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

  // Содержимое тултипа: название региона — заголовком, информация — ниже.
  const hoverTitle = hover?.row.fullName ?? "";
  const hoverInfo = hover
    ? (() => {
        const v = hover.row.values[form.map.colorBy] ?? null;
        const hasData = v !== null && Number.isFinite(v);
        if (!hasData) return form.tileStyle.noDataTooltip;
        const unit = form.legend.unit ? ` ${form.legend.unit.trim()}` : "";
        return `${formatValue(v)}${unit}`;
      })()
    : "";

  // Сортировка ступеней легенды по порогу для шкалы (по возрастанию).
  const legendScale = [...form.legend.steps].sort(
    (a, b) => a.colorValue - b.colorValue,
  );

  // Сортировка плиток по sortBy (как в реальном виджете Т—Ж):
  // по убыванию значения, null/нет данных — в конец.
  const sortedRows = [...data.rows].sort((a, b) => {
    const va = a.values[form.map.sortBy] ?? null;
    const vb = b.values[form.map.sortBy] ?? null;
    const nullA = va === null || !Number.isFinite(va);
    const nullB = vb === null || !Number.isFinite(vb);
    if (nullA && nullB) return 0;
    if (nullA) return 1;
    if (nullB) return -1;
    return vb! - va!;
  });

  return (
    <div className="map-preview" ref={outerRef}>
      {/* Заголовок и подзаголовок карты */}
      {form.header.heading && (
        <div className="map-preview__header">
          <h3 className="map-preview__title">{form.header.heading}</h3>
          {form.header.subheading && (
            <p className="map-preview__subtitle">{form.header.subheading}</p>
          )}
        </div>
      )}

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
          {sortedRows.map((row) => (
            <Tile
              key={row.fullName}
              row={row}
              form={form}
              onHover={(h) => setHover(h)}
              onMove={(x, y) => setHover((prev) => (prev ? { ...prev, x, y } : prev))}
              onLeave={() => setHover(null)}
            />
          ))}
        </div>

        {hover && (
          <TooltipBubble
            hover={hover}
            title={hoverTitle}
            info={hoverInfo}
            scale={scale}
            naturalWidth={naturalWidth}
            naturalHeight={naturalHeight}
          />
        )}
      </div>

      {/* Цветовая шкала градации диапазона — одна полоса на всю ширину карты.
          Каждый сегмент занимает равную долю, под ним подпись по центру. */}
      <div
        className="map-preview__scale"
        style={{ width: Math.max(1, naturalWidth * scale) }}
      >
        {legendScale.map((step) => (
          <div
            key={`${step.colorValue}-${step.color}`}
            className="map-preview__scale-seg"
          >
            <div
              className="map-preview__scale-bar"
              style={{ backgroundColor: `#${step.color}` }}
            />
            <div className="map-preview__scale-label">{step.colorLegend}</div>
          </div>
        ))}
      </div>

      {/* Аннотация (подпись под картой) */}
      <div
        className="map-preview__annotation"
        dangerouslySetInnerHTML={{ __html: buildAnnotation(form) }}
      />
    </div>
  );
}