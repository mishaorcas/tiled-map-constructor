import { useState } from "react";
import type { SaveDiff, UpdateBottom } from "../settings";

interface Props {
  diff: SaveDiff | null;
  errors: { field: string; message: string }[];
  bottoms: UpdateBottom[];
  authToken: string;
  saving: boolean;
  saveMessage: string | null;
  clientIdConfigured: boolean;
  connected: boolean;
  onSave: () => void;
  onUpdate: () => void;
  onSignOut: () => void;
}

export function SaveBar({
  diff,
  errors,
  bottoms,
  authToken,
  saving,
  saveMessage,
  clientIdConfigured,
  connected,
  onSave,
  onUpdate,
  onSignOut,
}: Props) {
  const [showDiff, setShowDiff] = useState(false);
  const changed = diff?.changed ?? [];

  return (
    <section className="card save-bar">
      <h2>Сохранение</h2>
      {errors.length > 0 && (
        <ul className="error-list">
          {errors.map((e, i) => (
            <li key={i}>{e.message}</li>
          ))}
        </ul>
      )}

      <div className="row auth-row">
        <span className="auth-status">
          {authToken ? "✓ Доступ к Google выдан" : "Требуется вход в Google для сохранения"}
        </span>
        {authToken && (
          <button type="button" onClick={onSignOut} className="ghost">
            Выйти из Google
          </button>
        )}
      </div>

      {!clientIdConfigured && (
        <p className="muted setup-hint">
          Сохранение выключено: не задан <code>VITE_GOOGLE_CLIENT_ID</code>.
          Добавьте его в <code>.env.local</code> и перезапустите <code>npm run dev</code>.
          (см. Google Cloud Console → Credentials → OAuth client ID)
        </p>
      )}

      <div className="row">
        <button type="button" onClick={() => setShowDiff((s) => !s)}>
          Показать диф ({changed.length} изменений)
        </button>
        <button
          type="button"
          onClick={onSave}
          className="primary"
          disabled={saving || !clientIdConfigured || !connected}
          title={
            !clientIdConfigured
              ? "Сохранение требует VITE_GOOGLE_CLIENT_ID"
              : !connected
                ? "Сначала подключите таблицу"
                : undefined
          }
        >
          {saving ? "Сохранение…" : "Сохранить в таблицу"}
        </button>
        <button type="button" onClick={onUpdate} disabled={bottoms.length === 0}>
          Обновить карту
        </button>
      </div>

      {saveMessage && <p className="success">{saveMessage}</p>}

      {showDiff && (
        <table className="diff">
          <thead>
            <tr><th>Колонка</th><th>Строка</th><th>Было</th><th>Станет</th></tr>
          </thead>
          <tbody>
            {changed.map((c, i) => (
              <tr key={i}>
                <td>{c.column}</td>
                <td>{c.row}</td>
                <td className="before">{c.before}</td>
                <td className="after">{c.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}