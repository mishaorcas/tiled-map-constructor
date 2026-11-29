# Конструктор плиточной карты

Веб-конструктор для настройки плиточной карты, работающий с Google Sheets:
чтение настроек, редактирование, предпросмотр диффа и запись обратно в таблицу
через OAuth (implicit-поток Google Identity Services).

## Запуск локально

```bash
npm install
npm run dev
```

Откройте `http://localhost:5173`.

## Настройка OAuth (Google Cloud)

1. В [Google Cloud Console](https://console.cloud.google.com) включите **Google Sheets API**
   (APIs & Services → Library).
2. Настройте **OAuth consent screen** (External) и добавьте себя как test user.
3. Создайте **OAuth client ID** типа *Web application* (Credentials → Create Credentials).
4. В **Authorized JavaScript origins** укажите адреса, где работает конструктор:
   - для локальной разработки: `http://localhost:5173`
   - для GitHub Pages: `https://mishaorcas.github.io`
5. Скопируйте **Client ID** и сохраните в файл `.env.local` (не коммитится):

```bash
VITE_GOOGLE_CLIENT_ID=ВАШ_CLIENT_ID
```

## GitHub Pages

Деплой выполняется через GitHub Actions (см. `.github/workflows/deploy.yml`)
при каждом push в ветку `main`.

Чтобы работала сборка в CI:

1. **GitHub → Settings → Pages → Source**: выберите **GitHub Actions**.
2. **GitHub → Settings → Secrets and variables → Actions**: создайте секрет
   `VITE_GOOGLE_CLIENT_ID` со значением вашего Client ID.
3. Добавьте в OAuth client (см. выше) production origin
   `https://mishaorcas.github.io`.

Сайт будет доступен по адресу `https://mishaorcas.github.io/tiled-map-constructor/`.

## Скрипты

```bash
npm run dev        # dev-сервер Vite
npm run build      # typecheck + production-сборка
npm run typecheck  # проверка типов (tsc --noEmit)
npm test           # тесты (node --test + tsx)
npm run preview    # предпросмотр production-сборки
```

## Структура

- `src/settings.ts` — модель данных и схема листа settings.
- `src/serialize.ts` — сериализация форма ↔ лист settings.
- `src/googleSheets.ts` — чтение таблицы.
- `src/googleSheetsWrite.ts` — запись через values:batchUpdate.
- `src/googleAuth.ts` — OAuth-вход (Google Identity Services).
- `src/diff.ts` — построение диффа и валидация формы.
- `src/palette.ts` — генерация палитры.
- `test/` — юнит-тесты.