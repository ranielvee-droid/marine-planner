# Integration notes: tooling (Android project, assets, CI, scripts)

Requests for the integrator (files outside the tooling module's paths):

1. **Status/navigation bar style at runtime** (shell/theme module): `capacitor.config.ts` sets
   `SystemBars.insetsHandling: 'css'`, so the WebView is edge-to-edge on Android 15/16. The app
   shell must pad its top bar and bottom navigation with `env(safe-area-inset-*)` (or
   `var(--safe-area-inset-*)`), and `index.html` needs
   `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`.
   The theme provider should switch the bar icon style per theme (light icons for Dark/Night,
   dark icons for Day) via the SystemBars/StatusBar API.
2. **Theme bootstrapping** (shell/theme module): `scripts/screenshots.mjs` sets the theme before
   load with `localStorage['sa.theme'] = 'day'|'dark'|'night'` and
   `document.documentElement.dataset.theme`. The value is the **bare** theme name (`night`, not
   `"night"` JSON-quoted). `main.tsx` / the theme store should read that key with the same
   encoding (or the screenshot script's `themeInitScript` should be updated to match).
3. **Screenshot routes** (UI modules): add each screen to `scripts/screenshot-routes.json`
   (`{ "path": "/certificates", "name": "certificates", "waitFor": "main h1" }`).
4. **Notification small icon**: `@capacitor/local-notifications` is configured with
   `smallIcon: 'ic_stat_notify'` and `iconColor: '#2BC4D6'`; the notifications module should not
   override `smallIcon` per notification.
5. **Brand colours**: native colours live in `android/app/src/main/res/values/colors.xml` and
   `scripts/make-icons.mjs` (BRAND). If the design system changes navy/teal, update both and run
   `npm run icons`.

6. **minSdk**: `android/variables.gradle` now has `minSdkVersion = 26` to match
   docs/architecture.md §1 (it was the template's 24). `npm run check:android` enforces 26/36/36.
7. **Port 4173**: `scripts/screenshots.mjs` and `scripts/offline-check.mjs` now start vite through
   `scripts/lib/preview-server.mjs` and fail fast if the port is taken (previously they could
   silently screenshot a stale preview server left running on 4173). Use `--port <n>` /
   `--port=<n>` to pick another port.

No dependency changes are requested (`@capacitor/assets` was already resolvable via
`node_modules/.bin/capacitor-assets`).
