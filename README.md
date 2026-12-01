# NutriChat

A personal AI calorie and macro tracker for Android. Tell it what you ate, in plain words or with a
photo, and it works out calories, protein, carbs, fat and fibre. It is tuned for Pakistani and South
Asian food, and everything stays on your phone.

By **ARMIX ASTRA**.

<p align="center">
  <img src="docs/screenshots/welcome.png" width="200" alt="Welcome pages" />
  <img src="docs/screenshots/today.png" width="200" alt="Today" />
  <img src="docs/screenshots/log.png" width="200" alt="Chat log" />
</p>
<p align="center">
  <img src="docs/screenshots/progress.png" width="200" alt="Progress and weekly report" />
  <img src="docs/screenshots/favourites.png" width="200" alt="Favourites" />
  <img src="docs/screenshots/settings.png" width="200" alt="Settings" />
</p>

## Features

- **Chat logging.** Type "2 roti with daal" and get a full breakdown in seconds.
- **Photo logging.** Snap your plate or pick a photo from the gallery.
- **Today at a glance.** A calorie ring, macro bars, water and exercise.
- **Your own plan.** Calorie, macro and fibre targets from your profile and goal, editable any time.
- **Favourites and recents.** Save meals, build your own, and log them in one tap.
- **Progress.** Calorie charts, a weight trend, 7, 30 and 90 day ranges, and a weekly report with
  simple tips.
- **Reminders.** Meal, water and weigh-in reminders. Water reminders can run past midnight.
- **Backup.** A daily automatic backup to your own Google Drive, plus backup and restore from a file.
- **Private.** No account or server. Data lives in SQLite on the phone, and the AI runs on your own
  free Google Gemini key.
- **Light and dark mode** with a calm sage green palette.

## Tech stack

| Area       | What it uses                                                 |
| ---------- | ------------------------------------------------------------ |
| App        | Expo SDK 58, React Native, React 19, TypeScript (strict)     |
| Navigation | Expo Router                                                  |
| State      | Zustand                                                      |
| Storage    | expo-sqlite (versioned migrations), Secure Store for the key |
| AI         | Google Gemini via plain `fetch`, JSON schema + zod checks    |
| Google     | Google Sign-In, Drive app data folder for backups            |
| Builds     | EAS Build (APK) and EAS Update (instant updates)             |
| Quality    | Jest, ESLint, Prettier                                       |

## Run it in development

Needs Node.js 20 or newer and the **Expo Go** app on an Android phone.

1. `npm install`
2. `npm start`
3. In Expo Go, tap **Scan QR code** and scan the code in the terminal. The phone and PC must be on
   the same Wi-Fi. If it can't connect, run `npm start -- --tunnel`.

Google sign-in only works in the installed app, not in Expo Go.

## Scripts

| Command             | What it does              |
| ------------------- | ------------------------- |
| `npm start`         | Start the dev server      |
| `npm test`          | Unit tests                |
| `npm run lint`      | ESLint and Prettier check |
| `npm run typecheck` | TypeScript check          |
| `npm run check`     | All three of the above    |
| `npm run format`    | Format everything         |

## Build and update

See **[SETUP.md](SETUP.md)** for the Gemini key, Google Cloud setup and EAS.

- Build the APK: `npx eas-cli@latest build -p android --profile preview`
- Ship an instant update:
  `npx eas-cli@latest update --channel preview --environment preview --platform android --message "..."`

Only changes to native modules need a new APK. Everything else ships as an update, which phones
pick up after the app is closed and reopened.

## Project structure

```
src/
  app/            Screens (Expo Router). Every file here is a route.
    onboarding/   Welcome pages, start choice, API key, profile, plan
    (tabs)/       Today, Log, Favourites, Progress, Settings
  ai/             Gemini client, prompts, desi portion table, response schema
  components/     Shared UI
  db/             SQLite client, migrations, repositories
  features/       Feature modules (chat, log, photo, progress, reminders, backup, google, ...)
  stores/         Zustand stores
  theme/          Palette and useAppTheme()
  utils/          Pure helpers, unit tested
```

### Database migrations

The schema lives in `src/db/migrations.ts` as an ordered list. On startup the app applies any
newer migrations, each in a transaction. Never edit a shipped migration; add a new one.

### Tweaking the AI

- Prompts: `src/ai/prompts.ts`
- Portion sizes for desi food: `src/ai/portionDefaults.ts`
- Response shape: `src/ai/schema.ts`
- Model: Settings > Gemini AI > Model ID (no rebuild needed)

## License

See [LICENSE](LICENSE).
