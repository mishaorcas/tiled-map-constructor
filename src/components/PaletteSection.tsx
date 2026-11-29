import type { Dispatch, SetStateAction } from "react";
import type { MapSettingsForm, ScaleType } from "../settings";
import { generatePalette } from "../palette";

interface Props {
  form: MapSettingsForm;
  setForm: Dispatch<SetStateAction<MapSettingsForm>>;
}

/**
 * Секция «Цвета»: базовый цвет, тип шкалы, контраст и кнопка
 * генерации палитры для всех ступеней легенды.
 */
export function PaletteSection({ form, setForm }: Props) {
  const steps = form.legend.steps.length || 1;

  /**
   * Обновить настройки палитры и сразу применить сгенерированную палитру
   * к цветам ступеней легенды (автогенерация без отдельной кнопки).
   */
  function apply(patch: Partial<MapSettingsForm["palette"]>) {
    const nextPalette = { ...form.palette, ...patch };
    const palette = generatePalette({
      baseColor: nextPalette.baseColor,
      secondColor: nextPalette.secondColor,
      steps,
      scaleType: nextPalette.scaleType,
      contrast: nextPalette.contrast,
    });
    setForm((prev) => {
      const next = [...prev.legend.steps];
      palette.forEach((hex, i) => {
        if (next[i]) next[i] = { ...next[i], color: hex };
      });
      return {
        ...prev,
        palette: { ...prev.palette, ...patch },
        legend: { ...prev.legend, steps: next },
      };
    });
  }

  return (
    <section className="card">
      <h2>Цвета (автогенерация)</h2>

      <div className="row">
        <label>
          Базовый цвет
          <div className="color-field">
            <input
              type="color"
              value={`#${form.palette.baseColor}`}
              onChange={(e) => apply({ baseColor: e.target.value.replace("#", "") })}
            />
            <span>{form.palette.baseColor}</span>
          </div>
        </label>

        <label>
          Тип шкалы
          <select
            value={form.palette.scaleType}
            onChange={(e) => apply({ scaleType: e.target.value as ScaleType })}
          >
            <option value="single">Single Hue (светлый → тёмный)</option>
            <option value="diverging">Diverging (A → нейтральный → B)</option>
          </select>
        </label>
      </div>

      {form.palette.scaleType === "diverging" && (
        <div className="row">
          <label>
            Цвет B (Diverging)
            <div className="color-field">
              <input
                type="color"
                value={`#${form.palette.secondColor}`}
                onChange={(e) => apply({ secondColor: e.target.value.replace("#", "") })}
              />
              <span>{form.palette.secondColor}</span>
            </div>
          </label>
        </div>
      )}

      <label>
        Контраст / яркость ({Math.round(form.palette.contrast * 100)}%)
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={form.palette.contrast}
          onChange={(e) => apply({ contrast: parseFloat(e.target.value) })}
        />
      </label>

      <p className="muted">Цвета обновляются автоматически при изменении параметров.</p>

      <div className="palette-preview">
        {form.legend.steps.map((step, i) => (
          <div
            key={i}
            className="swatch"
            style={{ background: `#${step.color}` }}
            title={`#${step.color}`}
          />
        ))}
      </div>
    </section>
  );
}