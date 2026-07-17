# Fitness Calendar

Fitness Calendar is a mobile-first workout planner and tracker made for GitHub Pages. It uses only HTML, CSS, and JavaScript. There is no server, online account, external database, API key, build step, or paid service.

## Important data limitation

All profiles and fitness data are saved in the current browser using `localStorage`.

- Data is not stored in GitHub or sent to an external server.
- A profile does not automatically appear on another device or browser.
- Clearing browser or website data can erase the information.
- Private browsing may not save data reliably.
- Someone using the same browser profile may be able to view the locally saved data.
- Use **Profile → Export backup** regularly. Importing that JSON backup is the manual way to move a profile to another device.

This is an installable web application, not a native iPhone application.

## Project structure

```text
Fitness-Calendar/
├── index.html
├── styles.css
├── app.js
├── manifest.webmanifest
├── sw.js
├── README.md
├── exercises.js
├── app-icon.svg
├── favicon-32.png
├── icon-192.png
└── icon-512.png
```

Keep these filenames exactly as shown. This edition is intentionally flat so every file can be uploaded directly to the repository’s top level. GitHub filenames are case-sensitive.

## Features included

- Multiple local browser profiles
- Month, week, and day calendars
- Schedule, edit, move, duplicate, delete, and complete workouts
- Reusable workout templates
- Searchable exercise library with 100+ movements
- Custom exercises
- Per-set actual weight, repetitions, completion, duration, distance, effort, failure point, and notes
- Previous exercise result summaries
- Simple optional adjustment suggestions after incomplete sessions
- Goals with editable progress
- Automatic and manual personal records
- Sleep and nutrition check-ins
- Local reminders and optional browser notifications
- Progress statistics and a lightweight activity chart
- JSON export and import
- Light mode, dark mode, and accent colors
- Offline app-shell caching after the first successful load
- iPhone safe areas, touch targets, full-screen mobile forms, portrait/landscape support, and a bottom navigation bar

## Publish with GitHub Pages

### 1. Open or create a repository

1. Sign in at [GitHub](https://github.com/).
2. Open your existing `Fitness-Calendar` repository, or select **New repository**.
3. A free GitHub account can publish Pages from a **public** repository. If GitHub says “Upgrade or make this repository public,” open **Settings → General → Change repository visibility** and make it public, or upgrade for private-repository Pages.

### 2. Add the files

If using the GitHub website:

1. Select **Add file → Upload files**.
2. Upload every file and folder in this project.
3. Confirm that `index.html` is at the repository’s top level, not inside another folder.
4. Enter a short message such as `Add Fitness Calendar app`.
5. Select **Commit changes**.

Upload the files themselves, not the enclosing downloaded folder. All files in this edition belong at the repository’s top level.

### 3. Enable Pages

1. Open the repository’s **Settings** tab.
2. Select **Pages** in the left sidebar under **Code and automation**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select the branch containing the files, usually `main`.
5. Select the folder `/(root)`.
6. Select **Save**.
7. Wait a few minutes and refresh the Pages settings. GitHub will show the public address, usually:

   ```text
   https://YOUR-USERNAME.github.io/Fitness-Calendar/
   ```

No custom GitHub Actions workflow is required for this static project. If a previous workflow is stuck or failing, switching the Pages source to **Deploy from a branch** is the simplest setup.

## Add to an iPhone Home Screen

1. Open the GitHub Pages link in **Safari** on the iPhone.
2. Tap Safari’s **Share** button (the square with an upward arrow).
3. Scroll and select **Add to Home Screen**.
4. Keep or edit the name, then tap **Add**.
5. Open Fitness Calendar from its new Home Screen icon.

It opens with an app-like standalone appearance where iOS supports it, but it remains a website. Open the app online at least once so the essential files can be cached. Offline availability is best-effort and browser-controlled.

## Update the app later

1. Open the repository.
2. Select the file you want to replace.
3. Use the pencil icon to edit it, or upload a replacement with the same path and filename.
4. Commit the change to the Pages branch.
5. Wait a few minutes, then refresh the public link.

The service worker caches essential files. If an update does not appear immediately, close all open copies of the app, reopen it while online, and refresh once. On iPhone, you can also remove and re-add the Home Screen icon; this does not normally clear Safari website data, but exporting a backup first is still wise.

## Test locally

Service workers require `http://localhost` or HTTPS. From the project folder, start any simple static server. For example, if Python is already installed:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`. Double-clicking `index.html` can display the interface, but offline caching and some browser features will not work from a `file://` address.

## Responsive testing checklist

Use browser developer tools to test at 320, 375, 390, 393, 414, and 430 CSS pixels, plus tablet and desktop widths.

- No horizontal page scrolling
- Bottom navigation stays reachable and does not cover content
- Calendar cells fit all seven days
- Buttons have comfortable touch targets
- Form text remains at least 16px on phones, avoiding focus zoom
- Full-screen mobile forms remain usable with the keyboard open
- Dialog content scrolls vertically instead of extending beyond the viewport
- Safe-area padding protects the notch, Dynamic Island, rounded corners, and home indicator
- Portrait and landscape both work
- Light and dark modes have readable contrast

## Troubleshooting

### Pages says the repository must be public

On a free account, make the repository public in **Settings → General**, or use a plan that supports Pages for private repositories.

### The website shows a 404

- Confirm Pages is using the correct branch and `/(root)` folder.
- Confirm `index.html` is in the repository root.
- Wait several minutes after the first deployment.
- Check **Actions** for the `pages build and deployment` run. A queued run is normal; let it finish.

### “A file with the same name already exists”

Open the existing file and use the pencil icon to edit it, or delete only that individual file and upload its replacement. Do not create a second file with the same path.

### Changes do not appear

- Confirm the latest commit is on the branch selected in Pages.
- Open the Pages link in a private tab to compare the newest files.
- Refresh while online so the service worker can update its cache.

### Saved workouts disappeared

The app cannot recover cleared browser data from GitHub. Import the most recent JSON backup through **Profile → Import backup**. Data from one browser or device does not automatically exist on another.

### Notifications do not appear

Allow notifications when prompted and check browser settings. Browsers—especially iPhone browsers—control when web notifications can run. In-app reminder banners are the dependable fallback, and notifications may not work when the app is closed.

## Privacy and coaching note

The app performs all tracking and planning rules on the device. Its adjustment suggestions are simple organizational hints, not medical advice or professional coaching. Stop activity that causes concerning symptoms and seek appropriate professional help when needed.
