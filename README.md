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

SelarasNADI separates the **Vite + React workspace** (Cloudflare Pages) from a hardened **FastAPI gateway**, enforcing RBAC (`X-Actor-Role`), idempotency keys, and fail-closed **2-Gate HITL** transitions before persisting state or dispatching notifications. An in-process **PrivacyMasker Vault** and regex **Injection Scanner** guarantee zero raw PII, NPWP, or contract references ever leave the local trust boundary to Gemini 2.5 Flash.

> Interactive explorer (pan/zoom, search, L1/L2/L3 tabs, click-to-inspect drawer, PNG/SVG/PDF export): [./docs/architecture-diagram.html](./docs/architecture-diagram.html)

```mermaid
flowchart TB
  actor_comm(("Commercial Manager"))
  actor_fin(("Finance Controller"))

  subgraph layer_client ["Client SPA (Cloudflare Pages)"]
    web_ui["React Workspace (App.tsx)"]
    api_client["Typed API Client (api.ts)"]
  end

  subgraph layer_gateway ["FastAPI Gateway & Security"]
    sec_mw["Headers & Rate Limit (middleware.py)"]
    rbac_auth["RBAC & Idempotency (auth.py)"]
    api_routers["REST Routers (routers/)"]
    policy_guard["HITL State Guard (policy_guard.py)"]
  end

  subgraph layer_agent ["Agent & Privacy Boundary"]
    guardrails["Injection Scanner (guardrails.py)"]
    agent_orch["Orchestrator (orchestrator.py)"]
    agent_tools["Allowlisted Tools (tools.py)"]
    privacy_mask["PrivacyMasker Vault (privacy_masker.py)"]
  end

  subgraph layer_engines ["Deterministic Engines & Services"]
    batch_opt["PuLP MILP & Guard (batch_optimizer.py)"]
    recon_eng["3-Way Reconciler (reconciler.py)"]
    ml_risk["Local ML Risk (ml_risk.py)"]
    crypto_svc["Fernet & SHA-256 (crypto.py)"]
    pdf_svc["PDF Dossier (pdf_dossier.py)"]
  end

  subgraph layer_data ["Persistence & Audit"]
    db_main[("SQLite / Postgres (models.py)")]
    audit_chain[("Audit Hash Chain (audit_service.py)")]
  end

  gemini_ext["Gemini 2.5 Flash API"]
  webhook_ext["Webhook Sink (webhook.py)"]

  actor_comm -->|"Gate 1 / Split"| web_ui
  actor_fin -->|"Gate 2 / Reconcile"| web_ui
  web_ui -->|"State & actions"| api_client
  api_client -->|"HTTPS / JSON"| sec_mw
  sec_mw -->|"Enforces limits"| rbac_auth
  rbac_auth -->|"Role & idem key"| api_routers
  api_routers -->|"Checks transition"| policy_guard
  api_routers -->|"POST /agent/run"| agent_orch
  api_routers -->|"GET dossier.pdf"| pdf_svc
  api_routers -.->|"Encrypts refs"| crypto_svc
  api_routers -.->|"SSRF-safe POST"| webhook_ext
  api_routers -->|"Logs event"| audit_chain
  agent_orch -->|"Scans prompt"| guardrails
  agent_orch -->|"Calls tools"| agent_tools
  agent_orch -->|"Tokenizes PII"| privacy_mask
  agent_orch -->|"Logs run"| audit_chain
  privacy_mask -.->|"Tokenized only"| gemini_ext
  agent_tools -->|"Optimizes POs"| batch_opt
  agent_tools -->|"Matches cash"| recon_eng
  agent_tools -->|"Writes drafts"| db_main
  batch_opt -->|"Delay risk"| ml_risk
  recon_eng -->|"Anomaly score"| ml_risk
  policy_guard -->|"Guards Gate 1/2"| db_main
  crypto_svc -->|"Ciphertext refs"| db_main
  audit_chain -->|"Appends hash"| db_main

  classDef client fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
  classDef backend fill:#E0E7FF,stroke:#4F46E5,stroke-width:1.5px,color:#1E1B4B
  classDef data fill:#DCFCE7,stroke:#16A34A,stroke-width:1.5px,color:#14532D
  classDef external fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px,color:#78350F
  classDef security fill:#FFE4E6,stroke:#E11D48,stroke-width:1.5px,color:#881337
  classDef infra fill:#F1F5F9,stroke:#475569,stroke-width:1.5px,color:#0F172A

  class actor_comm,actor_fin,web_ui,api_client client
  class sec_mw,rbac_auth,policy_guard,guardrails,privacy_mask,crypto_svc security
  class api_routers,agent_orch,agent_tools,batch_opt,recon_eng,ml_risk backend
  class db_main,audit_chain data
  class pdf_svc infra
  class gemini_ext,webhook_ext external

  click web_ui "https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/App.tsx" "Open React Workspace"
  click api_client "https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/lib/api.ts" "Open Typed API Client"
  click sec_mw "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/middleware.py" "Open Security Middleware"
  click rbac_auth "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/auth.py" "Open RBAC Guard"
  click api_routers "https://github.com/Mufath/selaras-nadi/tree/main/backend/app/routers" "Open REST Routers"
  click policy_guard "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/policy_guard.py" "Open HITL State Guard"
  click guardrails "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/guardrails.py" "Open Injection Scanner"
  click agent_orch "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/orchestrator.py" "Open Orchestrator"
  click agent_tools "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/tools.py" "Open Allowlisted Tools"
  click privacy_mask "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/privacy_masker.py" "Open PrivacyMasker"
  click batch_opt "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/batch_optimizer.py" "Open Batch Optimizer"
  click recon_eng "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/reconciler.py" "Open 3-Way Reconciler"
  click ml_risk "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/ml_risk.py" "Open ML Risk Engine"
  click crypto_svc "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/crypto.py" "Open Crypto Module"
  click pdf_svc "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/pdf_dossier.py" "Open PDF Dossier"
  click db_main "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/models.py" "Open SQLAlchemy Models"
  click audit_chain "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/audit_service.py" "Open Audit Hash Chain"
  click gemini_ext "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/config.py" "Open LLM Config"
  click webhook_ext "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/webhook.py" "Open SSRF-Safe Webhook"
```

*Layer colors: Sky = Client/Actors, Indigo = Backend/Engines, Emerald = Data/Audit, Amber = External, Rose = Security/Privacy, Slate = Infra/Output.*

| Node ID | Layer | Component | Verified Path(s) | Role |
| :--- | :--- | :--- | :--- | :--- |
| `web_ui` | Client | React Workspace | [`frontend/src/App.tsx`](https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/App.tsx) | Landing, pipeline, Gate 1/2 panels, and audit UI |
| `api_client` | Client | Typed API Client | [`frontend/src/lib/api.ts`](https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/lib/api.ts) | Injects `X-Actor-Role` and `X-Idempotency-Key` headers |
| `sec_mw` | Security | Headers & Rate Limit | [`backend/app/security/middleware.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/middleware.py) | 1 MiB body limit, 120 req/min sliding window, CSP |
| `rbac_auth` | Security | RBAC & Idempotency | [`backend/app/security/auth.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/auth.py) | Strict server-side BFLA separation (`403`) |
| `api_routers` | Backend | REST Routers | [`backend/app/routers`](https://github.com/Mufath/selaras-nadi/tree/main/backend/app/routers) | Scenarios, agent, Gate 1 batches, Gate 2 settlements, audit |
| `policy_guard` | Security | HITL State Guard | [`backend/app/security/policy_guard.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/policy_guard.py) | Fail-closed state transitions and replay protection |
| `guardrails` | Security | Injection Scanner | [`backend/app/security/guardrails.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/guardrails.py) | Blocks prompt injection, HITL bypass, and exfiltration |
| `agent_orch` | Backend | Orchestrator | [`backend/app/agent/orchestrator.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/orchestrator.py) | Gemini Function Calling loop with deterministic fallback |
| `agent_tools` | Backend | Allowlisted Tools | [`backend/app/agent/tools.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/tools.py) | Read/draft-only tools (cannot approve Gate 1 or Gate 2) |
| `privacy_mask` | Security | PrivacyMasker Vault | [`backend/app/security/privacy_masker.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/privacy_masker.py) | Local PII tokenization + outbound zero-leak verification |
| `batch_opt` | Backend | PuLP MILP & Guard | [`batch_optimizer.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/batch_optimizer.py), [`compliance_guard.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/compliance_guard.py) | Exact PT DSI tariffs, DHE USD 250k cliff, CBC safe split |
| `recon_eng` | Backend | 3-Way Reconciler | [`backend/app/engines/reconciler.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/reconciler.py) | PEB/CoA/CoW/Bank match and refusal gate (`< 0.70`) |
| `ml_risk` | Backend | Local ML Risk | [`backend/app/engines/ml_risk.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/ml_risk.py) | `LogisticRegression` delay risk + `IsolationForest` anomaly |
| `crypto_svc` | Security | Fernet & SHA-256 | [`backend/app/security/crypto.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/crypto.py) | Encrypts L3 contract/bank refs and computes chain hashes |
| `pdf_svc` | Infra | PDF Dossier | [`backend/app/services/pdf_dossier.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/pdf_dossier.py) | XML-escaped monochrome ReportLab pre-PEB dossier |
| `db_main` | Data | SQLite / Postgres | [`backend/app/models.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/models.py) | 7 SQLAlchemy 2.0 tables with encrypted references |
| `audit_chain` | Data | Audit Hash Chain | [`backend/app/services/audit_service.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/audit_service.py) | Tamper-evident SHA-256 chain (`GET /api/v1/audit/verify`) |
| `gemini_ext` | External | Gemini 2.5 Flash | [`backend/app/config.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/config.py) | Optional Google GenAI SDK (tokenized payloads only) |
| `webhook_ext` | External | Webhook Sink | [`backend/app/security/webhook.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/webhook.py) | Post-Gate 2 `mock://` sink and SSRF IP filter |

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
