import type { Dispatch, SetStateAction } from "react";
import type { MapSettingsForm, DataSheetData } from "../settings";
import { LEGEND_STEPS_MIN, LEGEND_STEPS_MAX } from "../settings";
import { applySmartSpaces } from "../russian";
import { suggestThresholds, darkenColor } from "../palette";
import { normalizeHex } from "../serialize";
import { PaletteSection } from "./PaletteSection";
import { MapPreview } from "./MapPreview";

interface Props {
  form: MapSettingsForm;
  setForm: Dispatch<SetStateAction<MapSettingsForm>>;
  data: DataSheetData | null;
}

export function EditorForm({ form, setForm, data }: Props) {
  const set = (patch: Partial<MapSettingsForm>) =>
    setForm((prev) => ({ ...prev, ...patch }));

  const setHeader = (patch: Partial<MapSettingsForm["header"]>) =>
    set({ header: { ...form.header, ...patch } });
  const setMap = (patch: Partial<MapSettingsForm["map"]>) =>
    set({ map: { ...form.map, ...patch } });
  const setLegend = (patch: Partial<MapSettingsForm["legend"]>) =>
    set({ legend: { ...form.legend, ...patch } });
  const setStyle = (patch: Partial<MapSettingsForm["tileStyle"]>) =>
    set({ tileStyle: { ...form.tileStyle, ...patch } });
  const setAnnotation = (patch: Partial<MapSettingsForm["annotation"]>) =>
    set({ annotation: { ...form.annotation, ...patch } });

  const onHeadingChange = (v: string) => {
    const next = form.header.smartSpaces ? applySmartSpaces(v) : v;
    setHeader({ heading: next });
  };

  return (
    <div className="form">
      {/* Заголовок */}
      <section className="card">
        <h2>Заголовок и подзаголовок</h2>
        <label>
          Заголовок
          <input value={form.header.heading} onChange={(e) => onHeadingChange(e.target.value)} />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={form.header.smartSpaces}
            onChange={(e) => setHeader({ smartSpaces: e.target.checked })}
          />
          Автоматически вставлять неразрывные пробелы
        </label>
        <label>
          Подзаголовок
          <textarea
            value={form.header.subheading}
            onChange={(e) => setHeader({ subheading: e.target.value })}
          />
        </label>
      </section>

      {/* Карта: sortBy/colorBy/palete */}
      <section className="card">
        <h2>Настройки данных</h2>
        <div className="row">
          <label>
            Сортировка (sortBy)
            <select value={form.map.sortBy} onChange={(e) => setMap({ sortBy: e.target.value })}>
              {(data?.columns ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Цвет по (colorBy)
            <select value={form.map.colorBy} onChange={(e) => setMap({ colorBy: e.target.value })}>
              {(data?.columns ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Тип
            <select value={form.map.colorPalete} onChange={(e) => setMap({ colorPalete: e.target.value as "numeric" | "categorical" })}>
              <option value="numeric">numeric</option>
              <option value="categorical">categorical</option>
            </select>
          </label>
        </div>
      </section>

      <LegendSection form={form} setLegend={setLegend} data={data} />
      <PaletteSection form={form} setForm={setForm} />
      <TileStyleSection form={form} setStyle={setStyle} />
      <TooltipSection form={form} setForm={set} data={data} />
      <AnnotationSection form={form} setAnnotation={setAnnotation} />
    </div>
  );
}

/* ---- Легенда ---- */
function LegendSection({
  form,
  setLegend,
  data,
}: {
  form: MapSettingsForm;
  setLegend: (p: Partial<MapSettingsForm["legend"]>) => void;
  data: DataSheetData | null;
}) {
  const stats = form.map.colorBy ? data?.statsByColumn[form.map.colorBy] : undefined;

  const setSteps = (steps: MapSettingsForm["legend"]["steps"]) =>
    setLegend({ steps });

  return (
    <section className="card">
      <h2>Легенда</h2>
      <p className="muted">
        Количество ступеней: от {LEGEND_STEPS_MIN} до {LEGEND_STEPS_MAX}.
        {stats && (
          <> Диапазон данных «{form.map.colorBy}»: {stats.min} … {stats.max}, медиана {stats.median}.</>
        )}
      </p>

      <div className="map-preview-block">
        {data ? (
          <MapPreview form={form} data={data} />
        ) : (
          <p className="muted">Подключите таблицу, чтобы увидеть макет карты.</p>
        )}
      </div>
      {stats && (
        <button
          type="button"
          onClick={() => {
            const thresholds = suggestThresholds(stats.min, stats.max, form.legend.steps.length);
            const steps = form.legend.steps.map((s, i) => ({
              ...s,
              colorValue: thresholds[i] ?? s.colorValue,
            }));
            setLegend({ steps });
          }}
        >
          Авто-пороги по данным
        </button>
      )}
      <label>
        Единица измерения / пояснение
        <input
          value={form.legend.unit}
          onChange={(e) => setLegend({ unit: e.target.value })}
          placeholder="тыс. руб."
        />
      </label>
      <div className="steps">
        {form.legend.steps.map((step, i) => (
          <div className="step-row" key={i}>
            <input
              className="color-input"
              type="color"
              value={`#${step.color}`}
              onChange={(e) => {
                const steps = [...form.legend.steps];
                steps[i] = { ...step, color: e.target.value.replace("#", "") };
                setSteps(steps);
              }}
            />
            <input
              className="hex-input"
              value={step.color}
              onChange={(e) => {
                const steps = [...form.legend.steps];
                steps[i] = { ...step, color: normalizeHex(e.target.value) };
                setSteps(steps);
              }}
            />
            <input
              className="num-input"
              type="number"
              value={step.colorValue}
              onChange={(e) => {
                const steps = [...form.legend.steps];
                steps[i] = { ...step, colorValue: parseFloat(e.target.value) };
                setSteps(steps);
              }}
            />
            <input
              className="legend-input"
              value={step.colorLegend}
              onChange={(e) => {
                const steps = [...form.legend.steps];
                steps[i] = { ...step, colorLegend: e.target.value };
                setSteps(steps);
              }}
            />
            <button
              type="button"
              className="del"
              disabled={form.legend.steps.length <= LEGEND_STEPS_MIN}
              onClick={() => setSteps(form.legend.steps.filter((_, j) => j !== i))}
            >
              −
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={form.legend.steps.length >= LEGEND_STEPS_MAX}
        onClick={() => {
          // Новая ступень — цвет на тон темнее самой тёмной ступени,
          // продолжая шкалу от светлого к тёмному.
          const darkest = form.legend.steps.reduce((a, b) =>
            a.colorValue > b.colorValue ? a : b,
            form.legend.steps[0],
          );
          setSteps([
            ...form.legend.steps,
            {
              colorValue: form.legend.steps[form.legend.steps.length - 1].colorValue + 1,
              colorLegend: "",
              color: darkenColor(darkest.color),
            },
          ]);
        }}
      >
        + Добавить ступень
      </button>
    </section>
  );
}

/* ---- Стили плиток ---- */
function TileStyleSection({
  form,
  setStyle,
}: {
  form: MapSettingsForm;
  setStyle: (p: Partial<MapSettingsForm["tileStyle"]>) => void;
}) {
  return (
    <section className="card">
      <h2>Стили плиток</h2>
      <div className="row">
        <label>Цвет текста</label>
        <input
          type="color"
          value={`#${form.tileStyle.textColor}`}
          onChange={(e) => setStyle({ textColor: e.target.value.replace("#", "") })}
        />
      </div>
      <div className="row">
        <label>Цвет плитки без данных</label>
        <input
          type="color"
          value={`#${form.tileStyle.noDataColor}`}
          onChange={(e) => setStyle({ noDataColor: e.target.value.replace("#", "") })}
        />
      </div>
      <div className="row">
        <label>Цвет текста без данных</label>
        <input
          type="color"
          value={`#${form.tileStyle.noDataTextColor}`}
          onChange={(e) => setStyle({ noDataTextColor: e.target.value.replace("#", "") })}
        />
      </div>
      <label>
        Тултип при отсутствии данных
        <input
          value={form.tileStyle.noDataTooltip}
          onChange={(e) => setStyle({ noDataTooltip: e.target.value })}
        />
      </label>
    </section>
  );
}

/* ---- Тултип и склонения ---- */
function TooltipSection({
  form,
  setForm,
  data,
}: {
  form: MapSettingsForm;
  setForm: (p: Partial<MapSettingsForm>) => void;
  data: DataSheetData | null;
}) {
  const vars = data?.columns ?? [];
  const insert = (token: string) =>
    setForm({ tooltip: { ...form.tooltip, template: form.tooltip.template + token } });

  return (
    <section className="card">
      <h2>Тултип</h2>
      <div className="chips">
        {vars.map((v) => (
          <button key={v} type="button" onClick={() => insert(`{${v}}`)}>{"{"}{v}{"}"}</button>
        ))}
        {form.tooltip.wordForms.map((wf) => (
          <button key={wf.number} type="button" onClick={() => insert(`^${wf.number}^`)}>^{wf.number}^</button>
        ))}
      </div>
      <textarea
        value={form.tooltip.template}
        onChange={(e) => setForm({ tooltip: { ...form.tooltip, template: e.target.value } })}
        rows={4}
        placeholder="Например: Средняя зарплата: {value} тыс. руб."
      />

      <WordFormEditor form={form} setForm={setForm} data={data} />
    </section>
  );
}

function WordFormEditor({
  form,
  setForm,
  data,
}: {
  form: MapSettingsForm;
  setForm: (p: Partial<MapSettingsForm>) => void;
  data: DataSheetData | null;
}) {
  const setWordForms = (wordForms: MapSettingsForm["tooltip"]["wordForms"]) =>
    setForm({ tooltip: { ...form.tooltip, wordForms } });

  const add = () => {
    const number = form.tooltip.wordForms.length + 1;
    setWordForms([
      ...form.tooltip.wordForms,
      { number, varColumn: form.map.colorBy, mode: "number", forms: ["", "", ""] },
    ]);
  };

  return (
    <div className="wordforms">
      <h3>Склонения</h3>
      {form.tooltip.wordForms.map((wf, i) => (
        <div className="wordform" key={wf.number}>
          <div className="row">
            <strong>Слово ^{wf.number}^</strong>
            <select
              value={wf.mode}
              onChange={(e) => {
                const next = [...form.tooltip.wordForms];
                next[i] = { ...wf, mode: e.target.value as "number" | "sign" };
                setWordForms(next);
              }}
            >
              <option value="number">По числу (1/2/5)</option>
              <option value="sign">По знаку (+/-/0)</option>
            </select>
            <select
              value={wf.varColumn}
              onChange={(e) => {
                const next = [...form.tooltip.wordForms];
                next[i] = { ...wf, varColumn: e.target.value };
                setWordForms(next);
              }}
            >
              {(data?.columns ?? []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button
              type="button"
              className="del"
              onClick={() => setWordForms(form.tooltip.wordForms.filter((_, j) => j !== i))}
            >
              −
            </button>
          </div>
          <WordFormFields wf={wf} onChange={(forms) => {
            const next = [...form.tooltip.wordForms];
            next[i] = { ...wf, forms };
            setWordForms(next);
          }} />
        </div>
      ))}
      <button type="button" onClick={add}>+ Добавить склоняемое слово</button>
    </div>
  );
}

function WordFormFields({
  wf,
  onChange,
}: {
  wf: MapSettingsForm["tooltip"]["wordForms"][number];
  onChange: (forms: [string, string, string]) => void;
}) {
  const labels = wf.mode === "number" ? ["1 (один)", "2 (два-четыре)", "5 (пять)"] : ["+ (плюс)", "− (минус)", "0 (ноль)"];
  return (
    <div className="row">
      {labels.map((label, k) => (
        <input
          key={k}
          placeholder={label}
          value={wf.forms[k]}
          onChange={(e) => {
            const next: [string, string, string] = [...wf.forms];
            next[k] = e.target.value;
            onChange(next);
          }}
        />
      ))}
    </div>
  );
}

/* ---- Аннотация ---- */
function AnnotationSection({
  form,
  setAnnotation,
}: {
  form: MapSettingsForm;
  setAnnotation: (p: Partial<MapSettingsForm["annotation"]>) => void;
}) {
  /**
   * Изменить поле аннотации. Любое редактирование сбрасывает сохранённый
   * исходный текст (raw), после чего аннотация пересобирается из полей.
   */
  function setAnnotationField(patch: Partial<MapSettingsForm["annotation"]>) {
    setAnnotation({ ...patch, raw: undefined });
  }

  return (
    <section className="card">
      <h2>Аннотация (подпись под картой)</h2>
      <label>
        Название источника
        <input value={form.annotation.sourceName} onChange={(e) => setAnnotationField({ sourceName: e.target.value })} />
      </label>
      <label>
        Ссылка на источник
        <input value={form.annotation.sourceUrl} onChange={(e) => setAnnotationField({ sourceUrl: e.target.value })} />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={form.annotation.showMissingRegionsNote}
          onChange={(e) => setAnnotationField({ showMissingRegionsNote: e.target.checked })}
        />
        Показывать фразу про отсутствующие регионы
      </label>
    </section>
  );
}