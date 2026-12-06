# Report-X

Offline-first Windows desktop pathology laboratory management and reporting software modeled on **Reportify Pro**, with dual **Installer (`Setup.exe`)** and **Portable (`Portable.exe`)** packaging via Electron & GitHub Actions.

## Features
- **Dashboard & Analytics:** Today / 7d / 30d KPIs, registration vs completion trends, work queues, revenue & payment-mode analytics.
- **New Registration & Billing:** Returning family-member lookup, Past Date registration, Partner Price toggle, Test Groups & Packages picker, item/visit discounts, split Cash/UPI/Card payments, refunds, and **A4 / A5 / 80mm / 58mm** receipt printing.
- **Sample Collection & Barcode Stickers:** Sample tracking queue and thermal tube barcode sticker printing.
- **Report Entry (`Fill Report`):** Live High/Low flagging against age/gender-bracketed reference ranges, derived auto-calculations (Indirect Bilirubin, Globulin, A/G Ratio, BUN, VLDL, LDL), DLC 100% check, and parameter notes.
- **PDF & Letterhead Printing:** `With Letterhead` / `Without Letterhead`, independent `Show Doctor Signature` toggle, `Back-to-back` / `Separate` page layout, crisp native PDF export, and 1-click WhatsApp share.
- **Catalogue & Settings:** 18+ pre-loaded Indian pathology tests, custom test/range/formula builder, test packages, referrers commission report, and automatic local rolling backups + manual `.json`/`.db` backup & restore.

## Development Commands
```bash
pnpm install
pnpm test
pnpm run build
pnpm run dist
```
