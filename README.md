# IronLog

A free, private bodybuilding app for iPhone: workouts, nutrition, body composition, goals and insights. It runs as a home-screen web app, and all data stays on your phone.

## Put it on GitHub Pages (free)

1. Sign in at github.com and create a **new public repository**, for example `ironlog`.
2. Open the repository, click **Add file → Upload files**, and drag in **everything in this folder**, keeping the folders (`css`, `js`, `icons`, `vendor`). Click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, then branch **main** and folder **/ (root)**, and click **Save**.
4. After 1–2 minutes your app is live at `https://YOUR-USERNAME.github.io/ironlog/`.

## Install it on your iPhone

1. Open the link in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open IronLog from the home screen icon. It runs full screen, works offline, and keeps its own data.

> The home-screen app and the Safari tab keep **separate** data. Always use the home-screen icon.

## Updating the app later

Upload the changed files to the repository the same way. Then, in `sw.js`, change `VERSION` (for example `ironlog-1.0.1`) and upload that too. Close and reopen the app twice to load the new version.

## Backups

Your data lives only on your phone. Use **Me → Backup → Export** every week or two and save the file to Files or iCloud Drive. **Import** restores it, including on a new phone.

## Food databases

- **Open Food Facts**: barcode scans and branded foods. Free, no key needed.
- **USDA FoodData Central**: whole foods. It works with a shared demo key. For higher limits, get a free key at https://api.data.gov/signup and paste it under **Me → Settings → USDA API key**.

## Apple Watch data (optional)

**Me → Apple Watch data → How to set it up** explains how to build a free iOS Shortcut that copies your steps and active calories. Run it, then tap **Paste data** in the app.

## Files

| File | What it does |
|---|---|
| `index.html` | App shell |
| `css/app.css` | Styles (sized for iPhone 17 Pro, light and dark mode) |
| `js/core.js` | Storage, units, dates, sheets, charts |
| `js/exercises.js` | Exercise database and program generator |
| `js/calc.js` | Nutrition math, trends, progression, goals, insights |
| `js/train.js` | Train tab |
| `js/eat.js` | Eat tab, food search, barcode scanner, meal planner |
| `js/progress.js` | Progress tab, goals, check-ins, photos |
| `js/me.js` | Profile, settings, Watch import, backup |
| `js/app.js` | Today tab, navigation, startup |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icons/` | Home-screen install |
| `vendor/html5-qrcode.min.js` | Barcode scanning library (Apache 2.0 license) |
