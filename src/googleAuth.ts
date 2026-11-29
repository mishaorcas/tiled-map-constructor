/**
 * OAuth-вход в Google Sheets через Google Identity Services (GIS).
 *
 * Работает в браузерном SPA БЕЗ client_secret (его нельзя хранить на клиенте).
 * Использует implicit-поток: браузер получает access_token, который передаётся
 * в Sheets API v4 (values:batchUpdate).
 *
 * client_id берётся из переменной окружения VITE_GOOGLE_CLIENT_ID
 * (см. .env.local / .env).
 */

/** Уникальный ID глобального объекта google.accounts (загружается скриптом GIS). */
const GSI_SCRIPT_ID = "google-gsi-script";

export interface AuthState {
  /** Токен доступа к Google API. Пустая строка — не авторизован. */
  token: string;
  /** Аккаунт, под которым выполнен вход (email, может быть пустым). */
  email: string;
}

/** Локальный тип TokenClient, чтобы не зависеть от глобального namespace google. */
interface TokenClientLike {
  requestAccessToken: () => void;
}

interface TokenResponse {
  error?: string;
  access_token?: string;
}

let client: TokenClientLike | null = null;
let onToken: ((token: string) => void) | null = null;
let cachedState: AuthState = { token: "", email: "" };

/** Глобальный объект GIS (типизированный локально). */
declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            callback: (resp: TokenResponse) => void;
          }) => TokenClientLike;
          revoke?: (token: string, done: () => void) => void;
        };
      };
    };
  }

  /** Типы переменных окружения Vite (см. .env.local). */
  interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID?: string;
    readonly VITE_APP_VERSION?: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

/**
 * Подгрузить скрипт GIS, если ещё не загружен. Возвращает Promise.
 */
function loadGsi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts) return Promise.resolve();
  if (document.getElementById(GSI_SCRIPT_ID)) {
    return new Promise((resolve, reject) => {
      const el = document.getElementById(GSI_SCRIPT_ID)!;
      el.addEventListener("load", () => resolve());
      el.addEventListener("error", () => reject(new Error("Не удалось загрузить Google Identity Services.")));
    });
  }
  const script = document.createElement("script");
  script.id = GSI_SCRIPT_ID;
  script.src = "https://accounts.google.com/gsi/client";
  script.async = true;
  script.defer = true;
  return new Promise((resolve, reject) => {
    script.addEventListener("load", () => resolve());
    script.addEventListener("error", () => reject(new Error("Не удалось загрузить Google Identity Services.")));
    document.head.appendChild(script);
  });
}

/** Получить client_id из окружения. */
export function getClientId(): string {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID ?? "";
}

/** Текущее состояние авторизации (read-only кэш). */
export function getAuthState(): AuthState {
  return cachedState;
}

/**
 * Инициализировать TokenClient GIS. Требует client_id в окружении.
 * Сохраняет access_token и вызывает onToken при каждом новом входе.
 */
export async function initGoogleAuth(onTokenChange: (token: string) => void): Promise<void> {
  const clientId = getClientId();
  if (!clientId) {
    throw new Error(
      "Не задан VITE_GOOGLE_CLIENT_ID. Добавьте его в .env.local " +
      "(см. Google Cloud Console → OAuth 2.0 Client IDs).",
    );
  }
  await loadGsi();
  client = window.google!.accounts!.oauth2!.initTokenClient({
    client_id: clientId,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    callback: (resp) => {
      if (resp.error) {
        onToken?.("");
        cachedState = { token: "", email: "" };
        return;
      }
      const token = resp.access_token ?? "";
      cachedState = { token, email: token ? cachedState.email : "" };
      onTokenChange(token);
      if (onToken) onToken(token);
    },
  });
}

/**
 * Показать OAuth-экран и запросить токен.
 * Должен вызываться из обработчика пользовательского действия (клик).
 */
export async function requestAccessToken(): Promise<string> {
  if (!client) await initGoogleAuth((t) => (cachedState = { ...cachedState, token: t }));
  return new Promise<string>((resolve, reject) => {
    onToken = resolve;
    try {
      client!.requestAccessToken();
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Выйти из аккаунта Google (интерфейс GIS для revoke).
 * Токен сбрасывается локально; при желании можно вызвать revoke.
 */
export function signOut() {
  if (cachedState.token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(cachedState.token, () => {});
    } catch {
      /* несущественно для локального сброса */
    }
  }
  cachedState = { token: "", email: "" };
}
