# NutriChat setup

Everything you need to do **outside the code**: get a Gemini API key, and build/install the app
on your Android phone. No prior Android experience needed.

---

## 1. Get a Gemini API key (free, ~2 minutes)

An API key is like a password that lets the app talk to Google's Gemini AI on your behalf.
NutriChat stores it encrypted on your phone (Android Keystore) — it is never in the code or git.

1. On your phone or PC, open **https://aistudio.google.com/api-keys** and sign in with your
   Google account.
2. Accept the terms if asked.
3. Click **Create API key**. If asked for a project, let it create a default one.
4. Copy the key with the copy icon. Keys created since 28 May 2026 are "authorization keys"
   and no longer start with `AIza…` — that is expected; both kinds work.
5. In NutriChat (first launch, or **Settings → Gemini AI → Replace**), paste it and tap
   **Test & save key**. You should see “Connected to gemini-3.8-flash”.

Keep the key private. If it leaks, delete it in AI Studio and create a new one.

### Free tier — what you get

- **No billing or credit card required.** `gemini-3.8-flash` (the app's default) is free.
- There are rate limits: requests per minute and per day. They depend on your account and are
  shown at **https://aistudio.google.com/rate-limit**. Daily quotas reset at **midnight
  Pacific time** (≈ 12–1 pm in Pakistan). Each chat message is one request (plus retries), so a
  normal day of logging is a few dozen requests at most.
- NutriChat counts its own requests per day — see **Settings → Gemini AI → Requests today**.
- ⚠️ **Privacy:** on the free tier, Google may use your prompts (meal descriptions and food
  photos) to improve its products. On a paid/billing-enabled project, it does not. NutriChat
  sends only what's needed: your message/photo, your profile numbers (sex, age, height, weight,
  goal), today's totals and the last few chat turns — never your name.

### Optional — use your Google AI Pro benefits / enable billing

Do this only if you hit the free limits or want the privacy of the paid tier.

1. **Claim your AI Pro developer benefits (optional).** Google AI Pro subscriptions have included
   Google Developer Program benefits with monthly Google Cloud credits. Check what your plan
   currently offers at **https://developers.google.com/program** (sign in with the same Google
   account) and activate it. I couldn't verify the exact current terms from the API docs, so
   trust what that page tells you.
2. In AI Studio, open **https://aistudio.google.com/api-keys**, find your project, and click
   **Set up billing** in the _Billing Tier_ column. Follow the dialog to link a billing account.
3. Per Google's billing docs (Nov 2026): moving to the Paid tier requires **prepaying at least
   $5** of credits. On a prepay account, **promotional credits (like the ones from step 1) are
   only usable after you've added funds**, and are then consumed first.
4. Your existing key keeps working — no change needed in the app.
5. Cost for reference (Nov 2026): `gemini-3.8-flash` paid tier is $0.75 / 1M input tokens and
   $3.75 / 1M output tokens until 31 Dec 2026, **doubling from 1 Jan 2027**. A chat log message
   should be a few thousand tokens at most, so personal use costs cents per month — I'll confirm
   real numbers once logging is built (Milestone 3).
6. Set a budget alert in Google Cloud Billing so there are no surprises.

### Changing the model

**Settings → Gemini AI → Model ID.** Leave it empty for the default (`gemini-3.8-flash`).

New models are often overloaded right after launch (Google returns 503 “high demand”). The app
then automatically tries the **fallback models** (default `gemini-3.6-flash`, then
`gemini-3.5-flash-lite`, both free-tier) — editable in the same screen. The
optional _Photo model_ lets you use a stronger model just for photos. The default lives in
`src/config.ts`. Current model IDs: https://ai.google.dev/gemini-api/docs/models

---

## 2. Run during development (needs the PC)

Use this while we're building the app. Code changes appear on the phone instantly.

1. Install **Expo Go** from the Play Store on your phone.
2. Connect the phone and PC to the **same Wi-Fi**.
3. In a terminal on the PC (in VS Code: **Ctrl + `**):
   ```
   cd /d d:\CalorieCounter
   npm start
   ```
   If Windows Firewall asks about Node.js, allow it on **Private networks**.
4. In Expo Go, tap **Scan QR code** and scan the QR code in the terminal.
5. Can't connect? Stop with Ctrl+C and run `npm start -- --tunnel`.

---

## 3. Build the standalone app (APK) — runs without the PC

This builds a real app in Expo's cloud (free tier). You install it once; after that it runs
entirely on your phone and talks directly to Gemini. **No PC needed.**

### One-time setup

1. Create a free account at **https://expo.dev/signup**.
2. In the terminal:
   ```
   cd /d d:\CalorieCounter
   npx eas-cli@latest login
   ```
   Enter your Expo username and password.
3. Link the project (creates it on expo.dev and adds its ID to `app.json`):
   ```
   npx eas-cli@latest init
   ```
   Answer **Yes** to create the project.

4. Turn on instant updates (adds the update link to `app.json` and channels to `eas.json`):
   ```
   npx eas-cli@latest update:configure
   ```

### Build

```
npx eas-cli@latest build --platform android --profile preview
```

- When asked **“Generate a new Android Keystore?”** → **Yes**. Expo stores the signing key for
  you. Every future build must use the same keystore so updates install over the old app
  without losing data.
- The build runs in the cloud (~10–20 min on the free tier, sometimes with a queue). You can
  close the terminal; progress is also at https://expo.dev under your project → **Builds**.
- When it finishes you get a **link and QR code** to the `.apk`.

### Install on the phone

1. Open the build link on your phone (scan the QR, or open expo.dev → Builds on the phone).
2. Tap **Install** / download the `.apk`, then open it.
3. Android will ask to allow installing from this source (Chrome / Files) →
   **Settings → Allow from this source** → back → **Install**.
4. If Play Protect warns about an unknown app, tap **More details → Install anyway**
   (it's your own app, not from the Play Store).
5. Open **NutriChat** from the app drawer.

### Updating to a new version

Run the same `build` command again and install the new APK **over** the old one (same
keystore, so your data is kept). Don't uninstall first: uninstalling deletes all app data.
To be safe, make a backup first: **Settings → Reminders & data → Create backup file**.

### Sending small changes without rebuilding (instant updates)

For changes to screens, text or AI behaviour:
```
npx eas-cli@latest update --channel preview --environment preview --platform android --message "what changed"
```
Then close NutriChat fully and open it again (sometimes twice). New phone features (new native
modules) still need a new build.

### Moving to a new phone

1. Old phone: **Settings → Reminders & data → Create backup file**, then send the file to
   yourself (Google Drive, email or WhatsApp).
2. New phone: install the APK, open NutriChat, tap **Get started → Restore my data** and pick
   the file.
3. Paste your Gemini key again (it is never put in backup files).

### Alternative: local build (only if you install Android Studio)

Not needed if EAS works for you. Requires Android Studio + JDK 17 (~10 GB).

```
npx expo prebuild --platform android
cd android
gradlew.bat assembleRelease
```

The APK lands in `android/app/build/outputs/apk/release/`. Note: a local release build is
signed with a debug key by default — you'd need to set up your own keystore for updates.
EAS handles all of this for you, which is why it's the recommended route.

---

## 4. Google sign-in and Drive backup (free, about 10 minutes, once)

Google only lets NutriChat sign in after you register the app's ID and signature. Do this
after the first build (the signature is created then).

1. Get the signature fingerprint:
   ```
   npx eas-cli@latest credentials --platform android
   ```
   Choose **preview** (or the profile you built), then copy the **SHA-1 Fingerprint**.
2. Open **https://console.cloud.google.com** with your Google account. Create a project
   (for example "NutriChat").
3. **APIs & Services → Library**: search **Google Drive API** and tap **Enable**.
4. **Google Auth platform** (OAuth consent screen): app name **NutriChat**, your email as
   support and developer contact, audience **External**.
   - **Data Access → Add scopes**: add `.../auth/drive.appdata` (non-sensitive).
   - **Audience → Test users**: add your Gmail and anyone else using the app (for example your
     sister). Or tap **Publish app** so anyone can sign in.
5. **Credentials → Create credentials → OAuth client ID → Android**:
   - Package name: `com.armxastra.nutrichat`
   - SHA-1: the fingerprint from step 1
6. Done. No code change or rebuild needed. In NutriChat open **Settings → Backup & Google
   account → Sign in with Google**.

If sign-in says "not set up for this app yet", the package name or SHA-1 in step 5 doesn't
match. Check both.
