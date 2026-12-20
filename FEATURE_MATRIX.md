# MEDICART — Feature Matrix

| Feature | Public | Customer | Patient | Doctor | Pharmacist | Admin | Super Admin | Status | Integration Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| Sign In / Sign Out / Session Cookies | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | `scrypt` + HTTP-only SHA-256 session |
| Public Sign Up (Safe Roles Only) | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | Implemented | Admin/Super Admin blocked |
| Forgot / Reset Password | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Local demo token (no SMTP fake) |
| Professional Onboarding & Approval | — | — | — | ✓ | ✓ | Approves | — | Implemented | Synthetic demo councils |
| Automatic Medicine Detection | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Local IN ref + optional RxNorm/openFDA/DailyMed |
| Fuzzy / Typo-Tolerant Search | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Normalized tokens + Levenshtein |
| MediScan Packaging & Barcode | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Camera + upload + OCR parser + loose-pill guard |
| Field-Level Source Provenance | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Market badge (`IN` / `US` / `GLOBAL`) |
| Ctrl+K Universal Command Palette | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Role-filtered navigation & live search |
| Role-Scoped Contextual Assistant | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | Non-AI deterministic fallback |
| Storefront Cart, Wishlist & Compare | — | ✓ | ✓ | — | — | — | — | Implemented | Server-side paise calculation |
| Simulated INR Checkout & Coupon | — | ✓ | ✓ | — | — | — | — | Implemented | Idempotent FEFO batch reservation |
| PDF Invoice Generation | — | ✓ | ✓ | — | ✓ | ✓ | — | Implemented | Pure-JS `pdf-lib` |
| Health Timeline & Medicine Cabinet | — | — | ✓ | — | — | — | — | Implemented | Allergies, emergency contacts, consent |
| Doctor Directory & Slot Booking | ✓ | ✓ | ✓ | — | — | Monitor | — | Implemented | Overlap prevention (`Asia/Kolkata`) |
| Consultation Notes & Vitals | — | — | — | ✓ | — | — | — | Implemented | Requires approved Doctor |
| Digital Prescription Composer + PDF | — | — | View | Issue | Review | View | — | Implemented | Auto-detecting medicine search + hash |
| Private Prescription Upload | — | ✓ | ✓ | — | Review | — | — | Implemented | Saved outside `public/` in `storage/private/` |
| Split-View Rx Review Studio | — | — | — | — | ✓ | — | — | Implemented | Zoom/rotate + Approve/Clarify/Reject |
| Bulk Medicine Importer + CSV Export | — | — | — | — | — | ✓ | — | Implemented | Duplicate detection & import jobs |
| Inventory Batches & Stock Alerts | — | — | — | — | View | ✓ | — | Implemented | Prevents negative & expired fulfilment |
| Real Revenue & Ops Analytics | — | — | — | — | — | ✓ | — | Implemented | Recharts from stored orders |
| Admin Provisioning & IAM | — | — | — | — | — | — | ✓ | Implemented | Blocks last Super Admin suspension |
| Audit Stream (Redacted) | — | — | — | — | — | — | ✓ | Implemented | Auto-redacts secrets/passwords/tokens |
| Encrypted Integration Keys | — | — | — | — | — | — | ✓ | Implemented | AES-256-GCM local backend key |
| SHA-256 Backup & Restore | — | — | — | — | — | — | ✓ | Implemented | Verified manifest + `backup.bat` |
| Windows Batch Launchers | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | Implemented | `setup.bat`, `start.bat`, `stop.bat`, `backup.bat` |
