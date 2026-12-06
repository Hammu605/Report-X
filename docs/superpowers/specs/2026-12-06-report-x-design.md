# Report-X — Complete Design Document

**Date:** 2026-12-06  
**Owner:** Hammu605  
**Target GitHub Repository:** `https://github.com/Hammu605/Report-X`  
**Product Name:** **Report-X**

---

## 1. Intent & Why

Build **Report-X**, a superfast, offline-first pathology laboratory management and reporting desktop application for the owner's local Windows PC. It delivers feature-for-feature and UI/UX parity with **Reportify Pro** (`https://www.reportifypro.com/`), packaged with the exact dual-executable Windows release pipeline used in **`Hammu605/Lab-X-Studio`**:

1. **`Report-X-Setup-<version>.exe`** (NSIS Windows installer with Desktop & Start Menu shortcuts).
2. **`Report-X-Portable-<version>.exe`** (double-click standalone portable executable, zero installation).

The app runs 100% locally with zero cloud dependency today, while using a **Cloud Firestore–ready schema** (UUID primary keys, `updated_at`, `deleted_at`, and sync metadata) so optional Firestore cloud sync and multi-user staff features can be plugged in cleanly later.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Reportify Pro UI & Workflow Parity:** Clean clinical light UI matching the inspected Reportify Pro screens (`#F8FAFC` canvas, `#FFFFFF` cards, `#1E4FC2` / `#2563EB` primary accents, collapsible left sidebar, top global search `Ctrl+K`, `+ New registration` CTA).
- **Complete Lab Modules (All Local Features Included):**
  1. **Dashboard:** Greeting, `Today / 7 days / 30 days` filter, 4 KPI cards (`Today's patients`, `Reports completed`, `Pending reports`, `Revenue today` with due balance), `Patient trends` chart, `Work queue` (`Pending reports`, `Samples not collected`, `Invoices unpaid`), `Popular test groups`, `Referral sources`, `Recent activity`.
  2. **New Registration:** Patient Info (`Title`, `Full Name*`, `Age` + `Years/Months/Days`, `Gender`, `Returning patient?` lookup, `Past Date` toggle), Contact & Referral (`Mobile`, `Email`, `Referred By` searchable picker, `Doctor Name`, `Care Of`, `Address`, `Partner Price` toggle), Billing Items table, and right-hand tabbed `Test Groups` / `Packages` live-search picker.
  3. **Patients & Patient Detail:** Searchable/filterable patient & visit list with colored test pills; Patient Detail with `Fill Report`, `Download All`, `Print` (`Back-to-back` / `Separate` toggle), `WhatsApp` share, 4-step status strip (`Registered`, `Sample`, `Reports ready`, `Paid / Invoice`), individual report `Edit` & `Print`, `Billing` card (collect partial/split payments, print receipt), `Samples` card (collect sample + print tube barcode sticker), and `Previous visits` history.
  4. **Reports & Report Entry (`Fill Report`):** Live progress bar (`X of Y values`), expandable test cards, sub-section headings (`RBC PARAMETERS`, `WBC PARAMETERS`, etc.), age/gender-aware live High/Low flagging, auto-calculated derived values (e.g., Indirect Bilirubin, A/G Ratio, LDL/VLDL, DLC 100% check), per-parameter notes, `Open single report`, `Mark all reports complete`, `Save all`.
  5. **Print Preview, PDF Export & Flexible Letterhead:**
     - `With Letterhead` | `Without Letterhead` toggle.
     - Independent **`Show Doctor Signature`** toggle (`ON` / `OFF`) that works in **both** `With Letterhead` and `Without Letterhead` modes (so pre-printed stationery with or without pre-printed signature/footer works seamlessly).
     - Configurable top & bottom margins for pre-printed physical letterheads.
     - `Back-to-back` (continuous multi-test flow) vs `Separate` (each test starts on a fresh page).
     - Crisp native A4 vector PDF via Electron `webContents.printToPDF`, direct Print dialog, and silent Quick Print.
     - Lab Logo, Lab Name, Tagline, Address, Phones, Email, QR Code + Barcode, Patient metadata block, optional watermark, abnormal value bolding, doctor remarks/impression, and signature block.
  6. **All Billing & Receipt Printing Options:**
     - Supports **A4**, **A5**, **80mm Thermal POS**, and **58mm Thermal POS** receipt formats (selectable default in Settings + per-print switcher).
     - Supports **Packages + individual Tests**, **Partner Price**, **visit-level & item-level discounts**, **partial & split payments** (Cash / UPI / Card), and post-registration test additions/cancellations/refunds.
  7. **Sample Collection & Barcode Sticker Printing:**
     - Sample collection queue + per-visit sample status tracking.
     - Dedicated **Sample Tube Barcode Sticker** print template (configurable label size, e.g., `50x25mm` / `38x25mm`) showing Patient UID, Name, Age/Gender, Sample Type, and inline SVG Code-128 Barcode.
  8. **WhatsApp Sharing (Local PC):** One-click share saves/reveals the generated PDF locally and launches `whatsapp://send` / `https://wa.me/<mobile>?text=...` with a formatted patient report summary.
  9. **Catalogue (`Test groups`, `Test packages`):** Pre-loaded Indian pathology templates (CBC with ESR, LFT, KFT, Lipid Profile, Thyroid Profile, Urine R/M, Widal, Blood Glucose F/PP/R, HbA1c, Electrolytes, ESR, Dengue NS1/IgM/IgG, Malaria, CRP, RA Factor, Blood Group, PT/INR, Stool R/M, Semen Analysis) + full custom Test Group, Parameter, Age/Gender Reference Range, and Formula builder + Test Packages builder.
  10. **Management (`Analytics`, `Referers`):** Referrer directory (doctors/clinics, partner rates, referral counts, commission summary report) and local Analytics (revenue, test volume, payment mode breakdown, referral stats).
  11. **Settings & Backup:** Lab profile, logo/watermark/signature uploads, letterhead & pre-printed margin config, printer format defaults (Report A4, Receipt A4/A5/80mm/58mm, Barcode sticker dimensions), UID/Invoice prefixes, automated rolling local backups + manual JSON/SQLite export & restore.

### Non-Goals (Deferred for Later Phases)
- **Multi-User Staff Login & Role Permissions:** Deferred by user for now; single-owner desktop access in v1.
- **Live Cloud / Firestore Sync & Online `Bookings inbox`:** Excluded in v1 runtime (100% local PC), though the database schema and IDs are structured for straightforward Cloud Firestore synchronization later.
- **Hardware LIS/Analyzer Serial Integration:** Not in v1.

### Anti-Goals
- Requiring internet, external DB servers, or Node.js on the user's lab PC.
- Slow startup or bloated cloud dependencies in v1.

---

## 3. Constraints & Storage Model

- **Development & CI:** Built and unit/UI-tested locally on Linux/Termux using `pnpm`; Windows `Setup.exe` and `Portable.exe` compiled cleanly on GitHub Actions (`windows-latest`) via `electron-builder` (same pattern as `Hammu605/Lab-X-Studio`).
- **Portable vs Installed Data Storage:**
  - **Portable mode** (`process.env.PORTABLE_EXECUTABLE_DIR`): saves `reportify.db`, uploaded logo/signature assets, and `backups/` in `<exe-folder>/Report-X-Data/` (falling back to `app.getPath('userData')` if read-only).
  - **Installed mode** (`Setup.exe`): saves in `app.getPath('userData')`.
- **Crash-Safe Atomic Writes:** Every SQLite mutation writes to `report-x.db.tmp` and atomically renames to `report-x.db`, plus automatic daily rolling backups.

---

## 4. Approaches Considered & Selected

1. **Full-Stack Web App (Next.js + SQLite):** Requires running a server/browser tab rather than native double-click `.exe` + installer. Rejected.
2. **Browser-Only SPA (IndexedDB):** Risks browser cache loss and lacks native `printToPDF` and filesystem auto-backup. Rejected.
3. **Cloud SaaS (Next.js + Firebase):** Requires internet from day one; conflicts with offline local PC priority. Deferred as optional future sync layer.
4. **Selected — Electron Desktop App (React + Vite + TypeScript + Tailwind CSS + Local `sql.js` SQLite):**
   - Native Chromium `webContents.printToPDF` & direct/silent printing for A4/A5/80mm/58mm/Barcode stickers.
   - Zero native C++ compilation headaches (`sql.js` WASM runs identically in local Linux tests and Windows `.exe` builds).
   - Dual Windows distribution (`Setup.exe` + `Portable.exe`) via GitHub Actions.

---

## 5. Key Design Calls Made (For Your Review)

- **Our Call — Tech Stack:** Electron 33 + React 18 + TypeScript + Vite + Tailwind CSS + `sql.js` (WASM SQLite in main process via `preload.js` IPC).
- **Our Call — Firestore-Ready Schema:** Every table uses string UUID `id` primary keys alongside human-readable `uid` / `invoice_no`, plus `created_at`, `updated_at`, `deleted_at`, and `sync_dirty` columns so adding Firebase Firestore sync later requires zero schema migration.
- **Our Call — Age & Gender Reference Ranges + Derived Formulas:** Normalized `parameter_reference_ranges` child table (`gender`, `age_min_days`, `age_max_days`, `low`, `high`) plus optional formula expressions on parameters (Indirect Bilirubin, A/G Ratio, LDL/VLDL, etc.) and DLC 100% sum warning.
- **Our Call — Packages, Discounts & Partner Price:** Separate `visit_billing_items` table (packages or individual test groups) linked to `visit_tests` (individual report entry). Supports both per-item and visit-level discounts, split payments (Cash + UPI/Card), and refunds. When `Partner Price` is toggled on, partner rates apply and referrer commission is waived by default (configurable per referrer).
- **Our Call — Returning Patient & Visit Snapshots:** Returning patient lookup searches by mobile, name, or UID and supports multiple family members sharing one mobile number. Visits snapshot patient Name, Age, Gender, and Address at registration time so historical reports stay accurate as patients age.
- **Our Call — Sample Collection & Partial Printing:** `Fill Report` is never blocked if `Sample collected` hasn't been ticked yet. `Download All` / `Print` prints completed tests by default (with a clear option to include pending/blank tests if desired). Reports remain editable in single-owner v1.
- **Our Call — Backup & Restore:** Full-database export/import (`.db` + `.json` bundle) with an automatic pre-restore safety backup before overwriting.

---

## 6. Architecture & GitHub CI/CD Summary

### Core SQLite Tables
- `settings` (lab profile, logo, watermark, doctor signature, letterhead margins, signature visibility defaults, receipt paper size, barcode label size, UID/invoice counters)
- `referers` (id, name, phone, clinic, commission_percent, notes, updated_at, deleted_at)
- `test_groups` & `test_parameters` & `parameter_reference_ranges`
- `test_packages` & `package_items`
- `patients` (UUID `id`, numeric `uid`, demographics, contact, `updated_at`, `deleted_at`)
- `visits` (UUID `id`, `patient_id`, snapshot demographics, `invoice_no`, `referer_id`, `partner_price_applied`, subtotal, discount, total, paid_amount, `print_mode`, `visit_date`, status, `updated_at`, `deleted_at`)
- `visit_billing_items` (package or test group line items, qty, unit_price, discount, net_amount)
- `visit_tests` (linked `group_id`, `sample_collected`, `sample_collected_at`, `status`, `remarks`, `completed_at`)
- `test_results` (`visit_test_id`, `parameter_id`, `value`, `flag`, `note`)
- `payments` (`visit_id`, `amount`, `mode`, `is_refund`, `paid_at`, `note`)

### GitHub Repository & Automated Windows Release
- Repo: **`Hammu605/Report-X`**
- Workflow `.github/workflows/build-windows-exe.yml` builds on `windows-latest`:
  - `Report-X-Setup-<version>.exe` (NSIS installer with Desktop & Start Menu shortcuts)
  - `Report-X-Portable-<version>.exe` (double-click portable binary)
  - Publishes artifacts automatically to GitHub Releases.

---

## 7. Next Steps After Approval

1. Convert this approved design into a detailed **Step-by-Step Implementation Plan** (`writing-plans`).
2. Create **`Hammu605/Report-X`** on GitHub and scaffold the project.
3. Implement in tested milestones: Database & Seed Catalogue -> UI Shell & Dashboard -> Registration & Billing/Receipts -> Sample Collection & Barcode Stickers -> Report Entry & Print/PDF Engine -> Catalogue/Analytics/Settings -> Windows `.exe` CI/CD Release.
