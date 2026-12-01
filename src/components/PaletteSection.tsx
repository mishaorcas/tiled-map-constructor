import type { Dispatch, SetStateAction } from "react";
import type { MapSettingsForm, ScaleType } from "../settings";
import { generatePalette } from "../palette";
import { PALETTE_PRESETS, applyPalettePreset } from "../palettes";

interface Props {
  form: MapSettingsForm;
  setForm: Dispatch<SetStateAction<MapSettingsForm>>;
}

/**
 * Секция «Цвета»: готовые палитры, базовый цвет, тип шкалы, контраст.
 * Применение палитры к цветам ступеней легенды — автоматическое.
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

  /**
   * Применить выбранную готовую палитру к цветам ступеней легенды.
   */
  function applyPreset(id: string) {
    const preset = PALETTE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    const colors = applyPalettePreset(preset, steps);
    setForm((prev) => {
      const next = [...prev.legend.steps];
      colors.forEach((hex, i) => {
        if (next[i]) next[i] = { ...next[i], color: hex };
      });
      return { ...prev, legend: { ...prev.legend, steps: next } };
    });
  }

  return (
    <section className="card">
      <h2>Цвета (автогенерация)</h2>

      <label>
        Готовая палитра
        <select
          value=""
          onChange={(e) => {
            if (e.target.value) applyPreset(e.target.value);
          }}
        >
          <option value="">— выберите палитру —</option>
          {PALETTE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.index} · {p.name}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">Выбор готовой палитры перекрашивает ступени легенды (до 6 цветов).</p>

      <div className="preset-preview">
        {PALETTE_PRESETS.map((p) => (
          <div key={p.id} className="preset-row" title={`${p.name} — ${p.description}`}>
            {p.colors.map((c) => (
              <span key={c} className="preset-chip" style={{ background: `#${c}` }} />
            ))}
          </div>
        ))}
      </div>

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