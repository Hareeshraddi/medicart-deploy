# MEDICART — Academic Project Report (VTU BE CSE Mini Project)

## 1. Abstract
MEDICART is an integrated healthcare commerce and clinical management platform designed to unify six distinct user roles — Customer, Patient, Doctor, Pharmacist, Administrator, and Super Administrator — on a single locally persistent, zero-SQL architecture. At the core of the platform is **MEDICART Intelligence**, an automatic medicine detection, barcode/packaging parsing, and source-attributed reference retrieval engine shared across every role. Persistent records are managed via a custom atomic JSON repository engine with serialized write queues, write-ahead transaction journaling, crash recovery, and SHA-256 verified backup snapshots.

## 2. Problem Statement
Conventional academic healthcare demos either build isolated CRUD screens sharing one generic dashboard layout, depend on fragile external database installations, or restrict intelligent medicine lookup to administrators. Real healthcare ecosystems require distinct workflows per persona, strict separation between medical reference knowledge and purchasable inventory, prescription verification gates before dispensing Schedule H medicines, and strong local auditability.

## 3. Objectives
- Deliver six genuinely distinct role-based application shells tailored to real-world workflows.
- Eliminate external database dependencies using atomic, crash-recoverable local JSON storage.
- Provide debounced, typo-tolerant automatic medicine detection, barcode lookup, and packaging OCR parsing to **every** role.
- Enforce server-side RBAC, private document storage, scrypt password hashing, SSRF guards, and redacted audit logging.
- Implement end-to-end transactional commerce (integer paise INR), appointment overlap protection, digital prescriptions, pharmacist review, and pure-JS PDF document generation.

## 4. Hardware & Software Requirements
**Hardware (Reference Target):** Intel Core i7-8850H (or equivalent), 16 GB RAM, 2 GB free disk space. No GPU or local LLM required.  
**Software:** Windows 10/11, Node.js 20+ (verified on v24.21.0), npm 10+, Chromium/Edge browser. Zero SQL servers, zero Docker, zero WSL.

## 5. System Architecture

```mermaid
flowchart TB
    subgraph Client["Presentation Layer (Six Distinct Shells)"]
        PUB["Public Website & MediScan"]
        CUS["Customer Store (/customer)"]
        PAT["Patient Care (/patient)"]
        DOC["Doctor Clinical (/doctor)"]
        PHA["Pharmacist Studio (/pharmacist)"]
        ADM["Admin Operations (/admin)"]
        SUP["Super Admin Control (/super-admin)"]
    end

    subgraph API["Next.js App Router API Layer (Node.js Runtime)"]
        AUTH["Auth, RBAC, CSRF & Rate Limiter"]
        INTEL["MEDICART Intelligence Engine"]
        COMM["Orders, Inventory & PDF Engine"]
        CLIN["Appointments, Consultations & Rx"]
        CTRL["IAM, Audit, Integrations & Backups"]
    end

    subgraph Storage["Zero-SQL Local Persistence Engine"]
        REPOS["33 Typed FileRepositories (data/*.json)"]
        TX["Transaction Journal (journal.jsonl)"]
        PRIV["Private Uploads (storage/private/)"]
        BAK["SHA-256 Backups (storage/backups/)"]
    end

    subgraph Ext["Optional External Drug Reference APIs"]
        RXN["NIH RxNorm"]
        FDA["openFDA Drug Labels"]
        DLM["NLM DailyMed"]
    end

    Client --> AUTH
    AUTH --> INTEL & COMM & CLIN & CTRL
    INTEL --> REPOS
    INTEL -.-> Ext
    COMM & CLIN & CTRL --> TX --> REPOS
    CLIN --> PRIV
    CTRL --> BAK
```

## 6. Data Flow Diagram — Level 0 (Context)

```mermaid
flowchart LR
    U1["Customer / Patient"] <-->|Search, Orders, Appts, Rx| SYS(("MEDICART Platform"))
    U2["Doctor"] <-->|Consultations, Digital Rx| SYS
    U3["Pharmacist"] <-->|Rx Verification, Fulfilment| SYS
    U4["Administrator"] <-->|Catalogue, Approvals, Inventory| SYS
    U5["Super Administrator"] <-->|IAM, Audit, Backups, Flags| SYS
    SYS <-->|Optional Queries| EXT["RxNorm / openFDA / DailyMed"]
```

## 7. Data Flow Diagram — Level 1

```mermaid
flowchart TB
    U["Authenticated User"] --> P1["1.0 Auth & Session Manager"]
    P1 --> D1[("users / sessions / roles")]
    U --> P2["2.0 Intelligence & MediScan"]
    P2 --> D2[("medicine_references / intelligence_cache")]
    U --> P3["3.0 Appointments & Digital Rx"]
    P3 --> D3[("appointments / consultations / prescriptions")]
    U --> P4["4.0 Pharmacist Verification"]
    P4 --> D4[("prescription_reviews / stock_movements")]
    U --> P5["5.0 Transactional Commerce"]
    P5 --> D5[("orders / payments / inventory_batches")]
    P1 & P3 & P4 & P5 --> D6[("audit_events / notifications")]
```

## 8. Sequence Diagram — End-to-End Prescription & Fulfilment Flow

```mermaid
sequenceDiagram
    participant P as Patient
    participant D as Doctor
    participant I as Intelligence Engine
    participant Ph as Pharmacist
    participant S as Atomic JSON Storage

    P->>S: Book appointment slot (overlap checked)
    D->>I: Type "Allegra 120" in Rx Composer
    I-->>D: Return composition, strength, provenance & image
    D->>S: Issue Digital Rx (locked + SHA-256 verification hash)
    S-->>P: In-app notification + PDF download
    S-->>Ph: Queued in Prescription Review Studio
    P->>S: Place order linking Rx (stock reserved in transaction)
    Ph->>S: Review Rx & record Approval decision + reason
    Ph->>S: Deduct stock & move order to packing
    P->>S: Download generated PDF Invoice
```

## 9. Security Architecture
- **Password Storage:** `crypto.scryptSync` (N=16384, 64-byte key) with random 16-byte salt per user and constant-time comparison.
- **Session Handling:** 32-byte random token delivered via `HttpOnly; SameSite=Lax` cookie; only SHA-256 hash stored on disk.
- **CSRF & Rate Limiting:** Origin verification on state-changing requests + sliding-window per-IP limiter on auth and search endpoints.
- **SSRF Protection:** Blocks loopback, RFC1918, link-local (`169.254.x.x`), metadata hostnames, and non-HTTP schemes on external image fetches.
- **Secret Protection:** Integration API keys encrypted via AES-256-GCM using a backend-held 256-bit key; audit logs redact sensitive fields recursively.
- **Private Uploads:** Stored strictly outside `public/` under `storage/private/` with generated UUID names and authenticated ownership checks.

## 10. Limitations & Future Enhancements
- Local JSON storage targets single-server academic demonstration; distributed deployments would migrate repository adapters to a managed transactional store.
- Live payment gateways (Razorpay/UPI), SMTP/SMS OTP verification, and clinical drug-interaction databases require commercial licensing for production use.
- Future enhancements include Tesseract/cloud OCR integration for handwritten prescriptions, multilingual UI (Kannada/Hindi), and automated expiry notification schedulers.

## 11. References
1. Next.js App Router Documentation — https://nextjs.org/docs
2. NIH RxNorm API — https://rxnav.nlm.nih.gov/
3. openFDA Drug Label API — https://open.fda.gov/apis/drug/label/
4. NLM DailyMed Web Services — https://dailymed.nlm.nih.gov/
5. OWASP Application Security Verification Standard (ASVS)
