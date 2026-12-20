# MEDICART — Development Status

## Current Phase
**Phase 8 — Testing, Build Verification & Visual QA**

## Completed Features
- [x] Next.js 15 App Router + React 19 + strict TypeScript + Tailwind CSS v4 project architecture
- [x] Zero-SQL Local Persistence Engine (`FileRepository<T>`, atomic temp/fsync/rename, serialized write queues, `journal.jsonl` crash recovery, SHA-256 backups/restore, 33 repositories)
- [x] Complete Authentication & RBAC Engine (`scrypt`, SHA-256 HTTP-only sessions, CSRF origin check, rate limiting, forgot/reset password, first-run bootstrap, public signup restricted to Customer/Patient/Doctor/Pharmacist)
- [x] Professional onboarding states (`pending`, `under_review`, `clarification_required`, `approved`, `rejected`, `suspended`) with Admin approval workflow
- [x] Original Design System (Warm porcelain `#FAFAF8`, deep apothecary pine `#1C3A2E`, `Newsreader` + `Inter` + `JetBrains Mono`, custom geometric MEDICART mark)
- [x] Universal `Ctrl+K` Command Palette & Role-scoped Contextual Assistant (deterministic non-AI fallback)
- [x] Public Website (`/`, `/medicines`, `/medicines/[id]`, `/intelligence`, `/mediscan`, `/doctors`, `/doctors/[id]`, `/prescriptions/upload`, `/about`, `/help`, `/contact`, `/privacy`, `/terms`)
- [x] MEDICART Intelligence Engine (auto-detection, fuzzy/Levenshtein typo tolerance, barcode exact match, field provenance, optional RxNorm/openFDA/DailyMed adapters, caching)
- [x] MediScan (camera capture, drag-and-drop upload, barcode detection, packaging OCR parser, explicit loose-pill refusal guard)
- [x] Six genuinely distinct application shells:
  - Customer Storefront (`/customer`)
  - Patient Care Timeline (`/patient`)
  - Doctor Clinical Workspace (`/doctor`)
  - Pharmacist Review Studio (`/pharmacist`)
  - Administrator Operations (`/admin`)
  - Super Administrator Control Plane (`/super-admin`)
- [x] Transactional INR (integer paise) commerce engine with FEFO batch reservation, idempotency, coupon validation, cancellation stock release, and PDF invoices (`pdf-lib`)
- [x] Digital prescription composer with live auto-detecting medicine search, verification hash, and PDF generation (`pdf-lib`)
- [x] Private document storage (`storage/private/`) with ownership & role checks
- [x] Windows launchers (`setup.bat`, `start.bat`, `stop.bat`, `backup.bat`) + Node helpers
- [x] Unit, integration, and Playwright E2E test suites
- [x] Full VTU BE CSE academic documentation with Mermaid diagrams

## Architectural Decisions
1. **Pure-JS `pdf-lib` instead of native PDF engines** for crash-free Next.js App Router bundling on Windows.
2. **Built-in Node `crypto.scryptSync` + AES-256-GCM** avoiding fragile C++ native addons (`bcrypt`, `sharp`) on Windows laptops.
3. **Neutral editorial studio pack SVGs** generated deterministically under `public/images/products/` so every seeded medicine displays cleanly offline with explicit synthetic-demo attribution (no fabricated branded packaging photography).
4. **Separate `medicine_references` and `medicine_products` collections** so unknown searches cache references without auto-creating purchasable products.

## Known Limitations
- External email/SMS verification and payment gateways are simulated and clearly labelled for academic demonstration.
- Live external medicine providers (RxNorm, openFDA, DailyMed) require internet connectivity; the Local Indian Reference Library works offline.
- Single-server local JSON storage is intended for academic demonstration, not distributed cloud traffic.
- Native browser `BarcodeDetector` is supported primarily in Chromium-based browsers; manual barcode entry works everywhere.

## Test Results
*(Updated after current verification run completes)*
