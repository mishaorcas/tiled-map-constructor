import { useEffect, useState } from "react";
import {
  extractSpreadsheetId,
  readSettings,
  readData,
  readUpdateBottoms,
  triggerUpdate,
  fetchSpreadsheetTitle,
} from "./googleSheets";
import { fromSettingsSheet, toSettingsSheet } from "./serialize";
import { buildDiff, validateForm } from "./diff";
import { EditorForm } from "./components/EditorForm";
import { SaveBar } from "./components/SaveBar";
import { getAuthState, getClientId, initGoogleAuth, requestAccessToken, signOut } from "./googleAuth";
import { buildGrid, writeSettingsGrid } from "./googleSheetsWrite";
import type {
  MapSettingsForm,
  DataSheetData,
  SettingsSheet,
  UpdateBottom,
} from "./settings";

/** Интервал автообновления данных листа data из таблицы (мс). */
const DATA_REFRESH_MS = 2000;

/** Версия приложения (для отладки кеша на Pages). */
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? "dev";

const DEFAULT_FORM: MapSettingsForm = {
  header: { heading: "", subheading: "", smartSpaces: true },
  map: { sortBy: "value", colorBy: "value", colorPalete: "numeric" },
  legend: {
    unit: "",
    steps: [
      { colorValue: 0, colorLegend: "0", color: "dff5e7" },
      { colorValue: 25, colorLegend: "25", color: "a9dfbf" },
      { colorValue: 50, colorLegend: "50", color: "70c397" },
      { colorValue: 100, colorLegend: "100", color: "3fa875" },
      { colorValue: 150, colorLegend: "150", color: "318f63" },
    ],
  },
  tileStyle: {
    textColor: "FFF",
    noDataColor: "EEEEEE",
    noDataTextColor: "999",
    noDataTooltip: "Нет данных",
  },
  tooltip: {
    template: "",
    variables: [],
    wordForms: [],
    allowedHtml: true,
  },
  annotation: {
    sourceName: "",
    sourceUrl: "",
    showMissingRegionsNote: true,
  },
  palette: {
    scaleType: "single",
    baseColor: "318f63",
    secondColor: "c0392b",
    contrast: 0.5,
  },
};

export function App() {
  const [sheetUrl, setSheetUrl] = useState("");
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(null);
  const [sheetTitle, setSheetTitle] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<MapSettingsForm>(DEFAULT_FORM);
  const [data, setData] = useState<DataSheetData | null>(null);
  const [currentSheet, setCurrentSheet] = useState<SettingsSheet | null>(null);
  const [bottoms, setBottoms] = useState<UpdateBottom[]>([]);
  const [authToken, setAuthToken] = useState(getAuthState().token);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  // Показывать ли ошибки валидации (после попытки сохранить).
  const [showErrors, setShowErrors] = useState(false);

  async function connect() {
    setError(null);
    const id = extractSpreadsheetId(sheetUrl);
    if (!id) {
      setError("Не удалось извлечь ID таблицы из ссылки.");
      return;
    }
    setLoading(true);
    try {
      const [settings, dataSheet, updateBottoms, title] = await Promise.all([
        readSettings(id),
        readData(id),
        readUpdateBottoms(id),
        fetchSpreadsheetTitle(id),
      ]);
      setCurrentSheet(settings);
      setData(dataSheet);
      setBottoms(updateBottoms);
      setSheetTitle(title);
      setSaveMessage(null);
      const loaded = fromSettingsSheet(settings);
      // Колонки координат и названий не подходят для раскраски/сортировки —
      // это служебные поля сетки карты. Приоритет — колонка value.
      const numCols = dataSheet.columns.filter((c) =>
        c !== "" && c !== "fullName" && c !== "name" && c !== "x" && c !== "y" &&
        dataSheet.statsByColumn[c] !== undefined
      );
      const pick = (wanted: string, fallback: string): string => {
        if (numCols.includes(wanted)) return wanted;
        if (numCols.includes(fallback)) return fallback;
        // Сначала пробуем явно "value", затем любую неслужебную числовую колонку.
        if (numCols.includes("value")) return "value";
        return numCols[0] ?? wanted;
      };
      setForm({
        ...loaded,
        map: {
          ...loaded.map,
          colorBy: pick(loaded.map.colorBy, "value"),
          sortBy: pick(loaded.map.sortBy, "value"),
        },
        tooltip: { ...loaded.tooltip, variables: dataSheet.columns },
      });
      setSpreadsheetId(id);
    } catch (e) {
      // Ошибка подключения: сбрасываем устаревшие данные, чтобы не показывать чужой контент.
      setCurrentSheet(null);
      setData(null);
      setBottoms([]);
      setSheetTitle(null);
      setSpreadsheetId(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Автообновление данных листа data из таблицы (без сброса формы).
  useEffect(() => {
    if (!spreadsheetId) return;
    let cancelled = false;
    // Защита от гонки: применяем только самый свежий ответ, даже если
    // медленный запрос вернулся позже быстрого.
    let requestSeq = 0;
    const refresh = async () => {
      const seq = ++requestSeq;
      try {
        const fresh = await readData(spreadsheetId);
        if (cancelled || seq !== requestSeq) return;
        setData(fresh);
        // Синхронизируем доступные переменные тултипа с колонками данных.
        setForm((prev) => ({
          ...prev,
          tooltip: { ...prev.tooltip, variables: fresh.columns },
        }));
      } catch {
        /* временная недоступность — пропускаем */
      }
    };
    refresh();
    const timer = setInterval(refresh, DATA_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [spreadsheetId]);

  const diff = currentSheet ? buildDiff(currentSheet, form) : null;
  const formErrors = showErrors ? validateForm(form) : [];

  async function save() {
    if (!spreadsheetId) {
      setError("Сначала подключите таблицу по ссылке.");
      return;
    }
    const errs = validateForm(form);
    if (errs.length > 0) {
      setShowErrors(true);
      setError(errs.map((e) => e.message).join("; "));
      return;
    }
    setShowErrors(false);
    setError(null);
    setSaveMessage(null);

    // Если не настроен client_id, сразу показываем понятную подсказку.
    if (!getClientId()) {
      setError(
        "Сохранение недоступно: не задан VITE_GOOGLE_CLIENT_ID. " +
        "Добавьте его в .env.local (см. Google Cloud Console → Credentials → OAuth client ID) " +
        "и перезапустите `npm run dev`.",
      );
      return;
    }

    // Гарантируем наличие токена OAuth.
    let token = authToken;
    if (!token) {
      try {
        await initGoogleAuth(setAuthToken);
        token = await requestAccessToken();
        setAuthToken(token);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
    }
    if (!token) {
      setError("Не удалось получить доступ к Google (пустой токен).");
      return;
    }

    setSaving(true);
    try {
      const grid = buildGridFromForm();
      // Пишем только изменённые ячейки относительно текущего состояния листа,
      // сохраняя все прочие значения в таблице нетронутыми.
      const res = await writeSettingsGrid(spreadsheetId, token, grid, currentSheet?.rawValues);
      if (!res.ok) {
        setError(res.error ?? "Не удалось записать в таблицу.");
      } else {
        setSaveMessage(`Сохранено (обновлено ячеек: ${res.updatedCells ?? "—"}).`);
        const next = fromSettingsSheet(toSettingsSheet(form));
        setForm({ ...next, tooltip: { ...next.tooltip, variables: data?.columns ?? [] } });
        // Сохраняем раскладку и новую сетку, чтобы последующие диффы/патчи
        // корректно сравнивались с актуальным состоянием листа.
        setCurrentSheet({
          ...toSettingsSheet(form),
          layout: currentSheet?.layout ?? "new",
          rawValues: grid,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  function buildGridFromForm(): string[][] {
    const sheet = toSettingsSheet(form);
    // Собираем сетку в той же раскладке, что и у открытой таблицы.
    sheet.layout = currentSheet?.layout ?? "new";
    return buildGrid(sheet);
  }

  async function updateMap(): Promise<boolean> {
    if (!bottoms.length) return false;
    const res = await triggerUpdate(bottoms);
    setError(res.hasErrors ? "Часть ссылок обновления вернула ошибку." : null);
    return !res.hasErrors;
  }

  return (
    <div className="app">
      <h1>Конструктор плиточной карты</h1>
      <p className="muted app-version">Версия: {APP_VERSION}</p>

      <section className="card">
        <h2>Подключение таблицы</h2>
        <label>
          Ссылка на Google-таблицу
          <input
            value={sheetUrl}
            onChange={(e) => setSheetUrl(e.target.value)}
            placeholder="https://docs.google.com/spreadsheets/d/..."
          />
        </label>
        <button onClick={connect} disabled={loading}>
          {loading ? "Чтение…" : "Подключить"}
        </button>
        {error && <p className="error">{error}</p>}
        {sheetTitle && <p className="muted sheet-title">Таблица: «{sheetTitle}»</p>}
        {data && (
          <p className="muted">
            Подключено: {data.rows.length} регионов · столбцы: {data.columns.join(", ")}
          </p>
        )}
      </section>

      <EditorForm form={form} setForm={setForm} data={data} />
      <SaveBar
        diff={diff}
        onSave={save}
        onUpdate={updateMap}
        errors={formErrors}
        bottoms={bottoms}
        authToken={authToken}
        saving={saving}
        saveMessage={saveMessage}
        clientIdConfigured={Boolean(getClientId())}
        connected={Boolean(spreadsheetId)}
        onSignOut={() => {
          signOut();
          setAuthToken("");
        }}
      />
    </div>
  );
}