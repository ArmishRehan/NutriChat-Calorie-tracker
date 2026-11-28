# NutriChat

A personal AI calorie & macro tracker. Log meals by chatting or snapping a photo; Gemini estimates
calories and macros (tuned for Pakistani / South Asian food). All data stays on the phone.

> Status: **Milestone 7 — progress & weekly report.** Weekly report (averages, days on target, protein, balance vs plan, weight trend, plain-English insights, optional AI tips), calorie bars vs goal, weight chart with smoothed trend, 7/30/90-day ranges, table view, log weight. Plus favourites (M6), photos (M5), Today (M4).

## Requirements

- Node.js 20+ (22 tested), npm
- An Android phone with the **Expo Go** app (Play Store)

## Run in development (Expo Go, no Android SDK needed)

1. `npm install`
2. `npm start`
3. Open **Expo Go** on the phone → **Scan QR code** → scan the QR shown in the terminal.
   The phone and PC must be on the same Wi‑Fi. If it can't connect, run `npm start -- --tunnel`.

Code changes reload on the phone automatically.

## Scripts

| Command             | What it does               |
| ------------------- | -------------------------- |
| `npm start`         | Start the Metro dev server |
| `npm test`          | Jest unit tests            |
| `npm run lint`      | ESLint + Prettier check    |
| `npm run typecheck` | TypeScript (strict)        |
| `npm run check`     | All three of the above     |
| `npm run format`    | Auto-format everything     |

## Project structure

```
src/
  app/                 Expo Router routes (every file is a screen)
    _layout.tsx        Root: DB bootstrap, theme, onboarding guard
    onboarding/        First-launch flow: welcome → API key → profile → plan
    edit-profile.tsx   Settings → edit profile & goals
    (tabs)/            Today · Log · Progress · Settings
  components/          Shared UI (AppText, Button, Card, Screen, EmptyState)
  ai/                  NutritionAI interface, Gemini REST client, errors, retry
  config.ts            Default model ID + Gemini API constants
  db/                  SQLite client, migrations, repositories
  features/            Feature modules (profile, onboarding, apiKey, chat, log cards)
  stores/              Zustand stores (UI/preferences state)
  theme/               Palette + useAppTheme()
  utils/               Pure helpers (dates, …) — unit tested
```

### Database migrations

Schema lives in `src/db/migrations.ts` as an ordered list. The current version is stored in
SQLite's `PRAGMA user_version`; on startup `runMigrations()` applies anything newer, each in a
transaction. **Never edit a shipped migration — append a new one.**

## Gemini, API key and building the APK

See **[SETUP.md](SETUP.md)** — getting a key, free tier vs billing, and building a standalone
APK with EAS (`npx eas-cli@latest build -p android --profile preview`).

### Tweaking the AI

- **Prompt text:** `src/ai/prompts.ts` (system instruction, context block, “fix your JSON” message).
- **Portion sizes / calorie anchors for desi food:** `src/ai/portionDefaults.ts` — edit the table;
  it is pasted into every request.
- **Response shape:** `src/ai/schema.ts` (JSON Schema sent to Gemini + zod validation; a test keeps
  them in sync).

### Changing the model

Settings → Gemini AI → Model ID (no rebuild). The default is `GEMINI.defaultModelId` in
`src/config.ts`. The app uses the **Interactions API** (`POST /v1beta/interactions`) via plain
`fetch` — see `src/ai/gemini/GeminiClient.ts`.
