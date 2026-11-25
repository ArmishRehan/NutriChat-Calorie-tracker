# NutriChat

A personal AI calorie & macro tracker. Log meals by chatting or snapping a photo; Gemini estimates
calories and macros (tuned for Pakistani / South Asian food). All data stays on the phone.

> Status: **Milestone 1 — scaffold.** Tabs, theme (light/dark/system), SQLite with migrations.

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

| Command             | What it does                    |
| ------------------- | ------------------------------- |
| `npm start`         | Start the Metro dev server      |
| `npm test`          | Jest unit tests                 |
| `npm run lint`      | ESLint + Prettier check         |
| `npm run typecheck` | TypeScript (strict)             |
| `npm run check`     | All three of the above          |
| `npm run format`    | Auto-format everything          |

## Project structure

```
src/
  app/                 Expo Router routes (every file is a screen)
    _layout.tsx        Root: DB bootstrap, theme, onboarding guard
    onboarding.tsx     First-launch flow
    (tabs)/            Today · Log · Progress · Settings
  components/          Shared UI (AppText, Button, Card, Screen, EmptyState)
  db/                  SQLite client, migrations, repositories
  stores/              Zustand stores (UI/preferences state)
  theme/               Palette + useAppTheme()
  utils/               Pure helpers (dates, …) — unit tested
```

### Database migrations

Schema lives in `src/db/migrations.ts` as an ordered list. The current version is stored in
SQLite's `PRAGMA user_version`; on startup `runMigrations()` applies anything newer, each in a
transaction. **Never edit a shipped migration — append a new one.**

Building the APK, Gemini setup (`SETUP.md`) and the model/prompt docs are added in later milestones.
