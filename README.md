# MEDICART — Intelligent Healthcare Commerce & Clinical Management Platform

> **Zero SQL · Zero External Databases · Six Distinct Role-Based Experiences · Local Atomic JSON Persistence**

MEDICART is a full-stack healthcare commerce, personal care, clinical consultation, prescription verification, inventory operations, and system control platform engineered with Next.js App Router, React 19, TypeScript (strict), Tailwind CSS v4, and a custom atomic local JSON persistence engine.

## Quick Start (Windows)

1. Run **`setup.bat`** (checks Node.js/npm, installs dependencies, initializes `data/` and `storage/`, generates `.env.local`, and seeds clearly labelled synthetic demo data without overwriting existing records).
2. Run **`start.bat`** (starts `http://localhost:3000` safely without killing unrelated apps).
3. Run **`backup.bat`** anytime to create a SHA-256 checksummed snapshot under `storage/backups/`.
4. Run **`stop.bat`** to stop only the MEDICART process launched by `start.bat`.

## Six Distinct Product Experiences

| Role | Experience | Route | Layout Architecture |
| :--- | :--- | :--- | :--- |
| Customer | MEDICART STORE | `/customer` | Editorial horizontal storefront + slide-over cart drawer |
| Patient | MEDICART CARE | `/patient` | Timeline-first personal health journal + contextual spine |
| Doctor | MEDICART CLINICAL | `/doctor` | 56px dark-pine icon rail + patient queue + live Rx composer |
| Pharmacist | MEDICART PHARMACY | `/pharmacist` | Document-first split-view review studio (zoom/rotate) |
| Administrator | MEDICART OPERATIONS | `/admin` | Enterprise sidebar + tables + Recharts + bulk importer |
| Super Administrator | MEDICART CONTROL | `/super-admin` | Slate-graphite control plane + IAM + audit + backups |

## Local Academic Demonstration Credentials

> **Warning:** These accounts use synthetic data and must be disabled or rotated before any public deployment.

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Administrator | `superadmin@medicart.local` | `MediSuper#2026` |
| Administrator | `admin@medicart.local` | `MediAdmin#2026` |
| Doctor (Approved) | `doctor@medicart.local` | `MediDoctor#2026` |
| Pharmacist (Approved) | `pharmacist@medicart.local` | `MediPharma#2026` |
| Patient (+ Customer) | `patient@medicart.local` | `MediPatient#2026` |
| Customer | `customer@medicart.local` | `MediCustomer#2026` |

## Architecture Highlights

- **Local Persistence Engine (`src/server/storage/`):** 33 typed JSON repositories with atomic write-temp-fsync-rename, per-collection async write queues, transaction journal (`storage/transactions/journal.jsonl`) with crash recovery, optimistic `_version` concurrency, unique constraints, and SHA-256 checksummed backup/restore.
- **MEDICART Intelligence Engine (`src/domains/intelligence/`):** Shared across all 6 roles and public pages. Features debounced automatic detection, fuzzy/Levenshtein typo tolerance, EAN barcode matching, local Indian market priority, optional NIH RxNorm / openFDA / DailyMed adapters, field-level provenance, and caching.
- **MediScan (`/mediscan`):** Browser camera capture, drag-and-drop upload, native `BarcodeDetector` + manual fallback, OCR label parsing (name, strength, batch, expiry, barcode), and explicit loose-pill refusal safety guard.
- **Security:** `scrypt` password hashing, SHA-256 hashed HTTP-only session cookies, CSRF origin check, sliding-window rate limiting, SSRF-guarded external fetches, AES-256-GCM secret encryption, private non-public document storage (`storage/private/`), and sensitive-key redaction in audit logs.
- **PDF Engine:** Pure-JS server-side PDF invoices and digital prescriptions via `pdf-lib`.

## NPM Scripts

- `npm run dev` — Start development server on `http://localhost:3000`
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint checks
- `npm test` — Vitest unit & integration test suite
- `npm run test:e2e` — Playwright end-to-end tests
- `npm run build` — Production Next.js build
- `npm run setup` / `npm run seed` / `npm run backup` — Local lifecycle helpers

## Documentation

- [docs/PROJECT_REPORT.md](docs/PROJECT_REPORT.md) — Full VTU BE CSE mini project report with Mermaid diagrams
- [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) — Implementation progress, decisions, and test status
- [FEATURE_MATRIX.md](FEATURE_MATRIX.md) — Feature coverage across all six roles

## Academic Disclaimer

MEDICART is an academic demonstration platform running locally with synthetic data. It does not process real payments, does not provide medical diagnoses, and is not a certified medical device.
