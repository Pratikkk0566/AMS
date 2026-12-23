# AMS Night Mode

- A global Night mode / Light mode toggle is available on every route, including login.
- The selected theme is stored in browser `localStorage` under `ams-theme`.
- The theme applies to Super Admin, College Admin, Company Admin, Student, and password-change pages.
- Existing authentication, tenant routing, and API behavior are unchanged.
- The global theme styles are in `src/index.css`; the switch is mounted from `src/App.jsx`.

## Verify locally

From the `AMS` folder:

```powershell
npm ci
npm run build
npm run dev
```

Use the Night mode button at the top-right. Refresh the page; the selected theme should remain active. Toggle back to Light mode to restore the original appearance.
