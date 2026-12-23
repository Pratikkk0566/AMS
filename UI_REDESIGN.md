# AMS UI refresh
Navy/indigo enterprise styling, responsive horizontal navigation on small screens, redesigned login panel, shared card/table/form styling, keyboard focus and reduced motion support. Existing API and biometric logic unchanged.

Run with Node.js compatible with Vite 8: `npm ci`, `npm run dev`. Copy `.env.example` to `.env.local` and configure your original backend and any Maps key. Original environment files, node_modules and stale builds are excluded.

Validation: 164/165 existing tests pass; the existing biometric test expects `Update biometric` while unchanged source uses `Update Biometric`. Production build blocked by missing Linux Rolldown native binding in the uploaded Windows dependencies. Browser and live backend testing not performed.
