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
  const set = (patch: Partial<MapSettingsForm["palette"]>) =>
    setForm((prev) => ({ ...prev, palette: { ...prev.palette, ...patch } }));

  const steps = form.legend.steps.length || 1;

  function apply() {
    const palette = generatePalette({
      baseColor: form.palette.baseColor,
      secondColor: form.palette.secondColor,
      steps,
      scaleType: form.palette.scaleType,
      contrast: form.palette.contrast,
    });
    setForm((prev) => {
      const next = [...prev.legend.steps];
      palette.forEach((hex, i) => {
        if (next[i]) next[i] = { ...next[i], color: hex };
      });
      return { ...prev, legend: { ...prev.legend, steps: next } };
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
              onChange={(e) => set({ baseColor: e.target.value.replace("#", "") })}
            />
            <span>{form.palette.baseColor}</span>
          </div>
        </label>

        <label>
          Тип шкалы
          <select
            value={form.palette.scaleType}
            onChange={(e) => set({ scaleType: e.target.value as ScaleType })}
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
                onChange={(e) => set({ secondColor: e.target.value.replace("#", "") })}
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
          onChange={(e) => set({ contrast: parseFloat(e.target.value) })}
        />
      </label>

      <button type="button" className="primary" onClick={apply}>
        Сгенерировать палитру ({steps} цветов)
      </button>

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