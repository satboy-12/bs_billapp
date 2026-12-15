# BS ROCKS CREATIONS — Local-First Offline PWA

**Tagline:** EVERYTHING IS POSSIBLE

A complete, installable, local-first Progressive Web Application (PWA) for **BS ROCKS CREATIONS** built with React, TypeScript, Vite, Tailwind CSS, Dexie.js (IndexedDB), and Web Crypto API.

## Architecture Highlights
- **100% Local-First Storage:** All business records (`participants`, `bills`, `bill_items`, `payments`, `receipts`, `vouchers`, `company_settings`, `activity_logs`, `bill_revisions`, `receipt_revisions`, `share_logs`, `sequences`, `backup_metadata`) are stored locally on the device in IndexedDB via Dexie.js.
- **No Cloud Database:** Zero Supabase, Firebase, or remote backend dependencies. Vercel hosts only the static PWA shell.
- **Local Admin Security:** PBKDF2-SHA-256 (210,000 iterations) password hashing, session lock, inactivity auto-lock, password change, and local recovery code.
- **Financial Integrity:** Integer-paise arithmetic, atomic Dexie transactions for payments & receipts, overpayment & duplicate-submission prevention, and transactional `BSR/BILL/YYYY/0001` & `BSR/REC/YYYY/0001` numbering.
- **Encrypted Portable Backups:** AES-256-GCM + PBKDF2-SHA-256 (250,000 iterations) `.bsbackup` export/import with integrity validation.

## Development & Testing
```bash
npm install
npm run dev
npx vitest run
npm run build
```

## Vercel Deployment
1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import into Vercel (Framework Preset: **Vite**).
3. `vercel.json` is pre-configured for SPA routing and Service Worker headers.
