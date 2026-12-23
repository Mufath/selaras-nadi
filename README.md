# SelarasNADI

**English** · [Bahasa Indonesia](./README.id.md)

**SelarasNADI: Agentic export batch optimizer and settlement reconciler for Indonesian CPO exporters under PP 45/2026 (Portal NADI / PT DSI), built with FastAPI, PuLP, scikit-learn, and Next.js.**

Built for **Tech League GDGoC IPB 2026 (Software Development)** under the theme *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

---

## Key Features

1. **Constrained Batch Optimizer & DHE Cliff Guard:** Consolidates eligible CPO purchase orders (matching buyer, HS Code, destination port, and compatible shipping window) while balancing PT DSI tariffs (`Rp2,500,000/contract + 0.50% FOB PEB`, minimum `Rp10,000/PEB`) against demurrage penalties, tank storage costs, and the **DHE SDA USD 250,000 retention threshold** (PP 21/2026) using deterministic math and PuLP MILP.
2. **Zero-Raw-Contract Privacy Masker & Guardrails:** Tokenizes classified buyer names, 16-digit NPWP/NITKU, contract references, and bank accounts locally (`[BUYER_01]`, `[TAX_01]`, `[ACCT_01]`) before any LLM call (`MITRE ATLAS AML.T0057`) and neutralizes direct/indirect prompt injection (`OWASP LLM01` / `AML.T0051`).
3. **3-Way Settlement Reconciler & Local ML Anomaly Scoring:** Matches Contract/PEB against CoA/CoW + Final Invoice and Bank Credit deterministically, pairs with `scikit-learn` (`LogisticRegression` delay risk and `IsolationForest` short-pay detection), and enforces an official **Refusal Gate** (`NEED_MANUAL_REVIEW`) when documentary confidence falls below `0.70`.
4. **Hard 2-Gate Human-in-the-Loop (HITL) & Tamper-Evident Audit Chain:** Enforces server-side RBAC separation (`COMMERCIAL_MANAGER` for Gate 1, `FINANCE_CONTROLLER` for Gate 2), idempotency keys, SSRF-safe webhooks, Fernet encryption at rest, monochrome PDF Pre-PEB dossiers, and a verifiable SHA-256 hash-chained audit log (`GET /api/v1/audit/verify`).
5. **1-Click Synthetic Benchmark (3 Contrasting Scenarios):** Loads 100% synthetic CPO orders and post-shipment settlements (`SCN-01` saving pass, `SCN-02` DHE cliff and demurrage rejection, `SCN-03` ML short-pay anomaly, indirect prompt injection, and missing-document refusal).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2 (`extra="forbid"`), SQLAlchemy 2.0 |
| **Optimization & ML** | PuLP (MILP Solver), scikit-learn (`LogisticRegression`, `IsolationForest`), NumPy |
| **Agentic Orchestration** | Google GenAI SDK (Gemini Function Calling) with deterministic fallback |
| **Cybersecurity & Privacy** | Fernet encryption, SHA-256 hash chain, PrivacyMasker, Prompt Guardrails, RBAC, SSRF filter |
| **Database** | SQLite (zero-config local dev) / PostgreSQL (Supabase for production) |
| **PDF & Testing** | ReportLab, pytest, httpx |
| **Frontend (in progress)** | Next.js (App Router), TypeScript, Tailwind CSS, W3C DTCG tokens (`DESIGN.md`) |

---

## System Prerequisites

- Python `3.11+`
- Node.js `20+` (for frontend workspace and design-token compilation)
- Git `2.40+`
- Docker Desktop (optional, for `docker-compose.yml`)

---

## Environment Variables

Copy `.env.example` to `backend/.env` (never commit real credentials):

| Variable | Required | Default / Description |
| --- | --- | --- |
| `DATABASE_URL` | No | `sqlite:///./selaras_nadi.db` (switch to PostgreSQL URL in production) |
| `ALLOWED_ORIGINS` | No | `http://localhost:3000,http://127.0.0.1:3000` (strict CORS allowlist) |
| `DATA_ENCRYPTION_KEY` | Optional | 32-byte URL-safe base64 Fernet key (ephemeral process key used if blank in dev) |
| `GEMINI_API_KEY` | Optional | Google AI Studio key; runs in full deterministic fallback mode when unset |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` |
| `ALLOW_EXTERNAL_WEBHOOKS` | No | `false` (restricts demo webhooks to `mock://` for SSRF safety) |

---

## Getting Started

```powershell
# 1. Enter backend folder and create virtual environment
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r requirements.txt

# 3. Run full unit, cybersecurity, and E2E test suite
pytest -v

# 4. Start the FastAPI server
uvicorn app.main:app --reload --port 8000
```

Interactive OpenAPI docs are available at `http://localhost:8000/docs`.

---

## Usage Example

```powershell
# 1. Load all 3 contrasting synthetic CPO scenarios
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

SelarasNADI requires **no login wall** for jury evaluation or public voting. Switch demo roles via the `X-Actor-Role` header (or the UI Role Switcher):

| Role | `X-Actor-Role` Value | Authorized Actions |
| --- | --- | --- |
| **Commercial Manager** | `COMMERCIAL_MANAGER` | Approve/Reject **Gate 1** (`POST /api/v1/batches/{id}/gate1`) & download PDF Dossier |
| **Finance Controller** | `FINANCE_CONTROLLER` | Approve/Dispute/Hold **Gate 2** (`POST /api/v1/settlements/{id}/gate2`) & dispatch webhook |

Cross-role attempts return HTTP `403 Forbidden` (OWASP API5 BFLA protection).

---

## License & Acknowledgments

- **License:** [MIT License](./LICENSE). All third-party libraries remain under their respective open-source licenses (MIT, Apache-2.0, BSD-3, PSF).
- **Synthetic Data Notice:** All buyer entities, NPWP numbers, contract references, and bank remittances in this repository are 100% synthetic data; there is no connection to private government or banking APIs.
- **AI Assistance Declaration:** AI coding assistants were used for brainstorming, architecture design, documentation, and debugging, and are formally declared in the Tech League 2026 Statement of Originality and Final Pitch Deck.
- **Project Documentation:** [DESIGN.md](./DESIGN.md) · [PRD](./docs/PRD.md) · [Team Split](./docs/TEAM_SPLIT.md) · [Design System Guide](./docs/DESIGN_SYSTEM.md) · [Security Architecture](./docs/SECURITY_ARCHITECTURE.md) · [API Contract](./docs/API_CONTRACT.md)
