# SelarasNADI: Agentic Export Batch Optimizer & Settlement Reconciler

<p>
  <strong>English</strong> · <a href="./README.id.md">Bahasa Indonesia</a>
</p>

<p>
  <a href="https://github.com/Mufath/selaras-nadi/actions/workflows/ci.yml"><img src="https://github.com/Mufath/selaras-nadi/actions/workflows/ci.yml/badge.svg" alt="Backend CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-16423C.svg" alt="License: MIT" /></a>
  <img src="https://img.shields.io/badge/Python-3.11%2B-16423C?logo=python&logoColor=white" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/FastAPI-0.115%2B-16423C?logo=fastapi&logoColor=white" alt="FastAPI" />
</p>

**SelarasNADI** is a security-hardened agentic AI web platform built with **FastAPI, PuLP, scikit-learn, Google Gemini Function Calling, and Vite + React**. It helps Indonesian Crude Palm Oil (CPO) exporters optimize pre-shipment contract consolidation under **PP 45/2026 & Permendag 37/2026 (Portal NADI / PT DSI)** and reconcile post-shipment net cash settlements under a single `Batch ID`, guarded by **2-Gate Human-in-the-Loop (HITL)** approvals and a **Zero-Raw-Contract Privacy Masker**.

Built for **Software Development** under the theme *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

---

## Key Features

- **Constrained Export Batch Optimizer & DHE Cliff Guard:** Consolidates eligible CPO orders (matching buyer, HS Code, destination port, and compatible shipping window), computes exact PT DSI tariffs (`Rp2,500,000/contract + 0.50% FOB PEB`, minimum `Rp10,000/PEB`), evaluates demurrage/storage penalties and the **DHE SDA USD 250,000 Compliance & Treasury Cliff** (PP 36/2023 as amended through PP 8/2025–PP 44/2026: 12-month Himbara special-account governance, FX conversion spread/loss of natural USD hedge despite PP 44/2026's 100% IDR conversion allowance, and Customs export-suspension risk), and provides a 1-click **PuLP MILP Safe Split** (`POST /api/v1/batches/{id}/apply-safe-split`).
- **Zero-Raw-Contract Privacy Masker & Guardrails:** Tokenizes classified buyer/PIC names, 16-digit NPWP/NITKU, contract references, and bank accounts locally (`[BUYER_01]`, `[TAX_01]`, `[ACCT_01]`) before every LLM call (`MITRE ATLAS AML.T0057`, aligned with **Indonesia PDP Law No. 27/2022 Art. 10 & 56** for natural-person PIC data, human oversight, and cross-border transfers plus **Trade Secrets Law No. 30/2000** for corporate contracts) and neutralizes direct/indirect prompt injection (`OWASP LLM01` / `AML.T0051`).
- **3-Way Settlement Reconciler & Local ML Risk:** Matches Contract/PEB against CoA/CoW + Final Invoice and Bank Credit deterministically, pairs with local `scikit-learn` (`LogisticRegression` delay risk and `IsolationForest` short-pay anomaly detection), and enforces an official **Refusal Gate** (`NEED_MANUAL_REVIEW`) when documentary confidence is below `0.70`.
- **Hard 2-Gate HITL & Cryptographic Audit Chain:** Enforces server-side RBAC separation (`COMMERCIAL_MANAGER` for Gate 1, `FINANCE_CONTROLLER` for Gate 2; cross-role attempts return `403 Forbidden`), idempotency locks, SSRF-safe webhooks (`OWASP API7`), Fernet encryption at rest, monochrome ReportLab PDF dossiers, and a verifiable SHA-256 hash-chained audit log (`GET /api/v1/audit/verify`).
- **1-Click Synthetic Benchmark (21 CPO POs, 3 Contrasting Scenarios):** Loads 100% synthetic data (`SCN-01` saving pass, `SCN-02` DHE cliff and demurrage rejection, `SCN-03` ML short-pay anomaly, indirect prompt injection, and missing-document refusal).

---

## Architecture Overview

```mermaid
flowchart LR
    UI["Vite + React Client UI<br/>(Cloudflare Pages · DESIGN.md Tokens)"] <--> GW["FastAPI Gateway<br/>RBAC · Rate Limit · Pydantic"]
    GW --> OPT["Deterministic Engines<br/>PuLP MILP · 3-Way Match · scikit-learn"]
    GW --> MASK["PrivacyMasker & Guardrails<br/>Tokenize PII · Strip Prompt Injection"]
    MASK <--> LLM["Gemini 2.5 Flash<br/>Native Function Calling<br/>(or Deterministic Fallback)"]
    GW --> HITL["2-Gate HITL Policy Guard<br/>Gate 1 Commercial · Gate 2 Finance"]
    HITL --> DB[("SQLite / PostgreSQL<br/>Fernet Encrypted Refs")]
    HITL --> AUD["SHA-256 Hash-Chained<br/>Immutable Audit Log"]
    HITL --> OUT["PDF Dossier &<br/>SSRF-Safe Webhook"]
```

---

## Tech Stack & Project Structure

| Layer | Technology |
| --- | --- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2 (`extra="forbid"`), SQLAlchemy 2.0, `psycopg` |
| **Optimization & ML** | PuLP (MILP Solver), scikit-learn (`LogisticRegression`, `IsolationForest`), NumPy |
| **Agent Orchestrator** | Google GenAI SDK (`gemini-2.5-flash` Function Calling) + deterministic fallback |
| **Security & Privacy** | Fernet encryption, SHA-256 audit chain, PrivacyMasker, Guardrails, RBAC, SSRF filter |
| **PDF & Testing** | ReportLab (XML-escaped monochrome dossier), pytest, httpx |
| **Frontend** | Vite, React, TypeScript, Tailwind CSS v4, Radix UI, Recharts, W3C DTCG tokens (`DESIGN.md`), deployed on Cloudflare Pages |

```text
selaras-nadi/
├── .github/workflows/ci.yml        # Automated pytest & syntax CI
├── DESIGN.md                       # Visual identity & UI/UX SSOT
├── CONTRIBUTING.md                 # Team Git & PR collaboration guide
├── backend/
│   ├── app/
│   │   ├── agent/                  # Gemini Function Calling orchestrator & allowlisted tools
│   │   ├── engines/                # batch_optimizer, compliance_guard, ml_risk, reconciler
│   │   ├── routers/                # scenarios, agent, batches, settlements, audit
│   │   ├── security/               # privacy_masker, guardrails, auth, crypto, policy_guard, webhook
│   │   └── services/               # audit_service, pdf_dossier, seed_scenarios
│   ├── tests/                      # 17 unit, cybersecurity, and E2E API tests
│   └── Dockerfile                  # Non-root hardened container
├── frontend/                       # Vite + React + TypeScript + Tailwind v4 SPA (Cloudflare Pages)
└── docs/                           # PRD, API Contract, Security Architecture, Design Tokens, AI Guide
```

---

## System Prerequisites

- **Python** `3.11+`
- **Node.js** `20+` (for frontend workspace and design-token compilation)
- **Git** `2.40+`

---

## Environment Variables

Copy `.env.example` to `backend/.env` (never commit real secrets):

| Variable | Required | Default / Purpose |
| --- | --- | --- |
| `DATABASE_URL` | No | `sqlite:///./selaras_nadi.db` (switch to PostgreSQL/Supabase URL in production) |
| `ALLOWED_ORIGINS` | No | `http://localhost:5173,http://127.0.0.1:5173,https://selaras-nadi.pages.dev` |
| `DATA_ENCRYPTION_KEY` | Optional | 32-byte URL-safe base64 Fernet key (generate via `Fernet.generate_key()`) |
| `GEMINI_API_KEY` | Optional | Google AI Studio key; falls back cleanly to deterministic planner when unset |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` |
| `ALLOW_EXTERNAL_WEBHOOKS` | No | `false` (restricts demo webhooks to `mock://` for SSRF defense) |

---

## Getting Started

```powershell
git clone https://github.com/Mufath/selaras-nadi.git
cd selaras-nadi/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Run all 17 unit, security, and E2E tests
python -m pytest -v

# Start FastAPI server (Swagger UI at http://localhost:8000/docs)
uvicorn app.main:app --reload --port 8000

# In a second terminal, start Vite + React frontend (http://localhost:5173)
cd ..\frontend
npm install
npm run dev
```

For Cloudflare Pages production deployment, set `VITE_API_BASE_URL` to your deployed backend URL and ensure backend `ALLOWED_ORIGINS` includes `https://selaras-nadi.pages.dev`.

---

## Usage Example

```powershell
# 1. Load 3 contrasting synthetic CPO scenarios (21 POs + 2 post-shipment settlements)
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/scenarios/load" `
  -ContentType "application/json" -Body '{"scenario_id":"ALL","reset":true}'

# 2. Run the agentic orchestrator (returns Live Agent Trace + Privacy Payload Preview)
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/agent/run" `
  -ContentType "application/json" `
  -Headers @{"X-Actor-Role"="COMMERCIAL_MANAGER"} `
  -Body '{"instruction":"Optimalkan batch PO CPO bulan ini dan cek risiko DHE serta rekonsiliasi settlement","scenario_id":"ALL"}'

# 3. Verify cryptographic SHA-256 audit chain integrity
Invoke-RestMethod -Method Get -Uri "http://localhost:8000/api/v1/audit/verify"
```

---

## Demo Credentials

SelarasNADI requires **no login wall** for jury review or public voting. Switch demo roles via `X-Actor-Role` (or the UI Role Switcher):

| Role | `X-Actor-Role` Header | Exclusive Permissions |
| --- | --- | --- |
| **Commercial Manager** | `COMMERCIAL_MANAGER` | Approve/Reject **Gate 1**, trigger **Safe MILP Split**, & download PDF Dossier |
| **Finance Controller** | `FINANCE_CONTROLLER` | Approve/Dispute/Hold **Gate 2** & dispatch SSRF-safe webhook |

---

## License & Acknowledgments

- **License:** Licensed under the [MIT License](./LICENSE). Third-party packages remain under their respective open-source licenses.
- **Synthetic Data Notice:** All buyer entities, NPWP numbers, contracts, and bank remittances are 100% synthetic data; there is no live connection to government or banking APIs.
- **AI Assistance Declaration:** AI coding assistants were used for brainstorming, architecture design, documentation, and debugging, and are formally declared in the Tech League 2026 Statement of Originality and Final Pitch Deck.
- **Documentation:** [DESIGN.md](./DESIGN.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [PRD](./docs/PRD.md) · [API Contract](./docs/API_CONTRACT.md) · [Security Architecture](./docs/SECURITY_ARCHITECTURE.md) · [Validation & References](./docs/VALIDATION_EVIDENCE.md) · [AI Setup Guide](./docs/AI_AGENT_SETUP_GUIDE.md)
