# SelarasNADI: Agentic Export Batch Optimizer & Settlement Reconciler

<p>
  <a href="./README.md">English</a> · <strong>Bahasa Indonesia</strong>
</p>

<p>
  <a href="https://github.com/Mufath/selaras-nadi/actions/workflows/ci.yml"><img src="https://github.com/Mufath/selaras-nadi/actions/workflows/ci.yml/badge.svg" alt="Backend CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/Lisensi-MIT-16423C.svg" alt="Lisensi: MIT" /></a>
  <img src="https://img.shields.io/badge/Python-3.11%2B-16423C?logo=python&logoColor=white" alt="Python 3.11+" />
  <img src="https://img.shields.io/badge/FastAPI-0.115%2B-16423C?logo=fastapi&logoColor=white" alt="FastAPI" />
</p>

**SelarasNADI** adalah platform web *agentic AI* berkeamanan tinggi yang dibangun dengan **FastAPI, PuLP, scikit-learn, Google Gemini Function Calling, dan Vite + React**. Aplikasi ini membantu eksportir kelapa sawit (CPO) Indonesia mengoptimalkan konsolidasi kontrak sebelum pengapalan berdasarkan **PP 45/2026 & Permendag 37/2026 (Portal NADI / PT DSI)** sekaligus merekonsiliasi kas bersih pasca-pencairan dalam satu `Batch ID`, dilindungi **2-Gate Human-in-the-Loop (HITL)** dan **Zero-Raw-Contract Privacy Masker**.

Dikembangkan untuk **Tech League GDGoC IPB 2026 (Cabang Software Development)** bertema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

---

## Fitur Utama

- **Constrained Export Batch Optimizer & DHE Cliff Guard:** Mengelompokkan PO CPO yang memenuhi syarat keras (pembeli, HS Code, pelabuhan tujuan, dan jendela kirim kompatibel), menghitung tarif PT DSI (`Rp2.500.000/kontrak + 0,50% FOB PEB`, min. `Rp10.000/PEB`), memperhitungkan penalti/biaya simpan serta ambang **DHE SDA USD 250.000** (*Compliance & Treasury Cliff* berdasarkan rantai PP 36/2023 jo. PP 8/2025–PP 44/2026: kewajiban Reksus Himbara 12 bulan, friksi konversi FX, dan risiko penangguhan ekspor Bea Cukai), dan menyediakan aksi 1-klik **PuLP MILP Safe Split** (`POST /api/v1/batches/{id}/apply-safe-split`).
- **Zero-Raw-Contract Privacy Masker & Guardrails:** Mengubah nama pembeli/PIC, NPWP 16 digit/NITKU, referensi kontrak, dan rekening menjadi token anonim lokal (`[BUYER_01]`, `[TAX_01]`, `[ACCT_01]`) sebelum setiap panggilan LLM (`MITRE ATLAS AML.T0057`, selaras **UU PDP UU 27/2022 Pasal 10 & 56** untuk data pribadi PIC/transfer lintas batas serta **UU Rahasia Dagang UU 30/2000** untuk kontrak badan hukum) dan menetralkan serangan *prompt injection* langsung/tak langsung (`OWASP LLM01` / `AML.T0051`).
- **3-Way Settlement Reconciler & ML Risiko Lokal:** Mencocokkan Kontrak/PEB terhadap CoA/CoW + *Final Invoice* dan Mutasi Bank secara deterministik, dilengkapi `scikit-learn` (`LogisticRegression` risiko telat & `IsolationForest` deteksi *short-payment*), serta kebijakan **Refusal** (`NEED_MANUAL_REVIEW`) bila skor *confidence* di bawah `0,70`.
- **Hard 2-Gate HITL & Rantai Audit SHA-256:** Memisahkan peran ketat di server (`COMMERCIAL_MANAGER` khusus Gate 1, `FINANCE_CONTROLLER` khusus Gate 2; lintas peran ditolak `403 Forbidden`), kunci *idempotency*, *webhook* anti-SSRF (`OWASP API7`), enkripsi Fernet, ekspor PDF Dossier monokrom, serta verifikasi integritas audit (`GET /api/v1/audit/verify`).
- **1-Klik Benchmark Sintetis (21 PO CPO, 3 Skenario Kontras):** Memuat 100% data sintetis (`SCN-01` konsolidasi hemat, `SCN-02` penolakan *DHE cliff* & penalti tunggu, `SCN-03` anomali *short-pay*, injeksi *prompt* tak langsung, & *refusal* bukti kurang).

---

## Arsitektur Singkat

SelarasNADI memisahkan **antarmuka Vite + React** (Cloudflare Pages) dari **gateway FastAPI** yang diperketat dengan kontrol RBAC (`X-Actor-Role`), kunci *idempotency*, serta mesin status **2-Gate HITL** (*fail-closed*) sebelum menyimpan keputusan atau mengirim notifikasi. **PrivacyMasker Vault** dan **Injection Scanner** lokal memastikan nol PII, NPWP, atau referensi kontrak mentah pernah keluar ke Gemini 2.5 Flash.

> Penjelajah interaktif (pan/zoom, pencarian, tab L1/L2/L3, panel detail node, ekspor PNG/SVG/PDF): [./docs/architecture-diagram.html](./docs/architecture-diagram.html)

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

  click web_ui "https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/App.tsx" "Buka React Workspace"
  click api_client "https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/lib/api.ts" "Buka API Client"
  click sec_mw "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/middleware.py" "Buka Middleware Keamanan"
  click rbac_auth "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/auth.py" "Buka Guard RBAC"
  click api_routers "https://github.com/Mufath/selaras-nadi/tree/main/backend/app/routers" "Buka REST Routers"
  click policy_guard "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/policy_guard.py" "Buka Guard HITL"
  click guardrails "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/guardrails.py" "Buka Scanner Injeksi"
  click agent_orch "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/orchestrator.py" "Buka Orkestrator"
  click agent_tools "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/tools.py" "Buka Tool Allowlist"
  click privacy_mask "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/privacy_masker.py" "Buka PrivacyMasker"
  click batch_opt "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/batch_optimizer.py" "Buka Batch Optimizer"
  click recon_eng "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/reconciler.py" "Buka 3-Way Reconciler"
  click ml_risk "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/ml_risk.py" "Buka Mesin ML Risiko"
  click crypto_svc "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/crypto.py" "Buka Modul Kripto"
  click pdf_svc "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/pdf_dossier.py" "Buka Dossier PDF"
  click db_main "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/models.py" "Buka Model SQLAlchemy"
  click audit_chain "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/audit_service.py" "Buka Rantai Audit"
  click gemini_ext "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/config.py" "Buka Konfigurasi LLM"
  click webhook_ext "https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/webhook.py" "Buka Webhook Anti-SSRF"
```

*Legenda warna: Biru Langit = Klien/Aktor, Indigo = Backend/Mesin, Hijau = Data/Audit, Kuning = Eksternal, Merah Mawar = Keamanan/Privasi, Abu = Infra/Output.*

| Node ID | Lapisan | Komponen | Path Terverifikasi | Peran |
| :--- | :--- | :--- | :--- | :--- |
| `web_ui` | Klien | React Workspace | [`frontend/src/App.tsx`](https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/App.tsx) | Beranda, pipeline, panel Gate 1/2, dan UI audit |
| `api_client` | Klien | Typed API Client | [`frontend/src/lib/api.ts`](https://github.com/Mufath/selaras-nadi/blob/main/frontend/src/lib/api.ts) | Menyisipkan header `X-Actor-Role` dan `X-Idempotency-Key` |
| `sec_mw` | Keamanan | Headers & Rate Limit | [`backend/app/security/middleware.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/middleware.py) | Batas body 1 MiB, *rate limit* 120 req/menit, CSP |
| `rbac_auth` | Keamanan | RBAC & Idempotency | [`backend/app/security/auth.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/auth.py) | Pemisahan BFLA ketat di sisi server (`403`) |
| `api_routers` | Backend | REST Routers | [`backend/app/routers`](https://github.com/Mufath/selaras-nadi/tree/main/backend/app/routers) | Skenario, agen, batch Gate 1, settlement Gate 2, audit |
| `policy_guard` | Keamanan | HITL State Guard | [`backend/app/security/policy_guard.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/policy_guard.py) | Transisi status *fail-closed* dan proteksi *replay* |
| `guardrails` | Keamanan | Injection Scanner | [`backend/app/security/guardrails.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/guardrails.py) | Memblokir *prompt injection*, *bypass* HITL, & eksfiltrasi |
| `agent_orch` | Backend | Orkestrator | [`backend/app/agent/orchestrator.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/orchestrator.py) | Loop Gemini Function Calling dengan *fallback* lokal |
| `agent_tools` | Backend | Allowlisted Tools | [`backend/app/agent/tools.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/agent/tools.py) | Tool baca/draf saja (tanpa hak *approve* Gate 1/2) |
| `privacy_mask` | Keamanan | PrivacyMasker Vault | [`backend/app/security/privacy_masker.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/privacy_masker.py) | Tokenisasi PII lokal + verifikasi nol kebocoran keluar |
| `batch_opt` | Backend | PuLP MILP & Guard | [`batch_optimizer.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/batch_optimizer.py), [`compliance_guard.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/compliance_guard.py) | Tarif PT DSI eksak, *cliff* DHE USD 250rb, pecah CBC |
| `recon_eng` | Backend | 3-Way Reconciler | [`backend/app/engines/reconciler.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/reconciler.py) | Pencocokan PEB/CoA/CoW/Bank & *refusal gate* (`< 0,70`) |
| `ml_risk` | Backend | Local ML Risk | [`backend/app/engines/ml_risk.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/engines/ml_risk.py) | `LogisticRegression` risiko telat + `IsolationForest` anomali |
| `crypto_svc` | Keamanan | Fernet & SHA-256 | [`backend/app/security/crypto.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/crypto.py) | Enkripsi referensi L3 & perhitungan *hash* rantai audit |
| `pdf_svc` | Infra | Dossier PDF | [`backend/app/services/pdf_dossier.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/pdf_dossier.py) | Dossier pra-PEB ReportLab monokrom ter-*escape* XML |
| `db_main` | Data | SQLite / Postgres | [`backend/app/models.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/models.py) | 7 tabel SQLAlchemy 2.0 dengan referensi terenkripsi |
| `audit_chain` | Data | Audit Hash Chain | [`backend/app/services/audit_service.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/services/audit_service.py) | Rantai SHA-256 *append-only* (`GET /api/v1/audit/verify`) |
| `gemini_ext` | Eksternal | Gemini 2.5 Flash | [`backend/app/config.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/config.py) | SDK Google GenAI opsional (hanya menerima token anonim) |
| `webhook_ext` | Eksternal | Webhook Sink | [`backend/app/security/webhook.py`](https://github.com/Mufath/selaras-nadi/blob/main/backend/app/security/webhook.py) | *Sink* `mock://` pasca-Gate 2 & filter IP anti-SSRF |

---

## Tech Stack & Struktur Proyek

| Lapisan | Teknologi |
| --- | --- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2 (`extra="forbid"`), SQLAlchemy 2.0, `psycopg` |
| **Optimasi & ML** | PuLP (MILP Solver), scikit-learn (`LogisticRegression`, `IsolationForest`), NumPy |
| **Orkestrator Agen** | Google GenAI SDK (`gemini-2.5-flash` Function Calling) + *deterministic fallback* |
| **Keamanan & Privasi** | Enkripsi Fernet, rantai hash SHA-256, PrivacyMasker, Guardrails, RBAC, filter SSRF |
| **PDF & Pengujian** | ReportLab (dossier monokrom ter-escape XML), pytest, httpx |
| **Frontend** | Vite, React, TypeScript, Tailwind CSS v4, Radix UI, Recharts, token W3C DTCG (`DESIGN.md`), deploy ke Cloudflare Pages |

```text
selaras-nadi/
├── .github/workflows/ci.yml        # CI otomatis pytest & cek sintaks
├── DESIGN.md                       # Sumber kebenaran visual & UI/UX
├── CONTRIBUTING.md                 # Panduan kolaborasi Git & PR tim
├── backend/
│   ├── app/
│   │   ├── agent/                  # Orkestrator Gemini Function Calling & allowlisted tools
│   │   ├── engines/                # batch_optimizer, compliance_guard, ml_risk, reconciler
│   │   ├── routers/                # scenarios, agent, batches, settlements, audit
│   │   ├── security/               # privacy_masker, guardrails, auth, crypto, policy_guard, webhook
│   │   └── services/               # audit_service, pdf_dossier, seed_scenarios
│   ├── tests/                      # 17 tes unit, keamanan, dan E2E API
│   └── Dockerfile                  # Container non-root
├── frontend/                       # SPA Vite + React + TypeScript + Tailwind v4 (Cloudflare Pages)
└── docs/                           # PRD, Kontrak API, Arsitektur Keamanan, Token Desain, Panduan AI
```

---

## Prasyarat Sistem

- **Python** `3.11+`
- **Node.js** `20+` (untuk *frontend* dan kompilator token desain)
- **Git** `2.40+`

---

## Variabel Lingkungan

Salin `.env.example` menjadi `backend/.env` (jangan pernah *commit* rahasia asli):

| Variabel | Wajib? | Default / Kegunaan |
| --- | --- | --- |
| `DATABASE_URL` | Tidak | `sqlite:///./selaras_nadi.db` (ganti ke URL PostgreSQL/Supabase di produksi) |
| `ALLOWED_ORIGINS` | Tidak | `http://localhost:5173,http://127.0.0.1:5173,https://selaras-nadi.pages.dev` |
| `DATA_ENCRYPTION_KEY` | Opsional | Kunci Fernet 32-byte base64 (buat dengan `Fernet.generate_key()`) |
| `GEMINI_API_KEY` | Opsional | API key Google AI Studio; otomatis pakai *deterministic fallback* jika kosong |
| `GEMINI_MODEL` | Tidak | `gemini-2.5-flash` |
| `ALLOW_EXTERNAL_WEBHOOKS` | Tidak | `false` (membatasi *webhook* demo ke `mock://` demi proteksi SSRF) |

---

## Menjalankan Secara Lokal

```powershell
git clone https://github.com/Mufath/selaras-nadi.git
cd selaras-nadi/backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Jalankan seluruh 17 tes unit, keamanan, dan E2E
python -m pytest -v

# Jalankan server FastAPI (Swagger UI di http://localhost:8000/docs)
uvicorn app.main:app --reload --port 8000

# Di terminal kedua, jalankan frontend Vite + React (http://localhost:5173)
cd ..\frontend
npm install
npm run dev
```

Untuk deploy produksi di Cloudflare Pages, atur `VITE_API_BASE_URL` ke URL backend aktif dan pastikan `ALLOWED_ORIGINS` di backend mencakup `https://selaras-nadi.pages.dev`.

---

## Contoh Penggunaan

```powershell
# 1. Muat 3 skenario uji sintetis (21 PO CPO + 2 settlement pasca-kirim)
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/scenarios/load" `
  -ContentType "application/json" -Body '{"scenario_id":"ALL","reset":true}'

# 2. Jalankan orkestrator agen (mengembalikan Live Trace + Privacy Payload Preview)
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/agent/run" `
  -ContentType "application/json" `
  -Headers @{"X-Actor-Role"="COMMERCIAL_MANAGER"} `
  -Body '{"instruction":"Optimalkan batch PO CPO bulan ini dan cek risiko DHE serta rekonsiliasi settlement","scenario_id":"ALL"}'

# 3. Verifikasi integritas rantai hash SHA-256 Audit Log
Invoke-RestMethod -Method Get -Uri "http://localhost:8000/api/v1/audit/verify"
```

---

## Akun Demo

SelarasNADI dirancang **tanpa hambatan *login*** bagi juri dan pemilih publik. Ganti peran demo melalui header `X-Actor-Role` (atau *Role Switcher* di antarmuka):

| Peran | Header `X-Actor-Role` | Hak Akses Eksklusif |
| --- | --- | --- |
| **Commercial Manager** | `COMMERCIAL_MANAGER` | Menyetujui/menolak **Gate 1**, jalankan **Safe MILP Split**, & unduh PDF Dossier |
| **Finance Controller** | `FINANCE_CONTROLLER` | Menyetujui/sengketa/tahan **Gate 2** & kirim *webhook* anti-SSRF |

---

## Lisensi & Ucapan Terima Kasih

- **Lisensi:** Dirilis di bawah [Lisensi MIT](./LICENSE). Pustaka pihak ketiga tetap mengikuti lisensi terbuka masing-masing.
- **Deklarasi Data Sintetis:** Seluruh entitas pembeli, NPWP, kontrak, dan mutasi bank adalah 100% data sintetis tanpa koneksi ke API pemerintah/bank.
- **Deklarasi Alat Bantu AI:** Alat bantu AI digunakan untuk *brainstorming*, perancangan arsitektur, dokumentasi, dan *debugging* serta dideklarasikan secara resmi pada Surat Pernyataan Orisinalitas dan Pitch Deck Tech League 2026.
- **Dokumentasi:** [DESIGN.md](./DESIGN.md) · [CONTRIBUTING.md](./CONTRIBUTING.md) · [PRD](./docs/PRD.md) · [Kontrak API](./docs/API_CONTRACT.md) · [Arsitektur Keamanan](./docs/SECURITY_ARCHITECTURE.md) · [Validasi & Referensi](./docs/VALIDATION_EVIDENCE.md) · [Panduan Setup AI](./docs/AI_AGENT_SETUP_GUIDE.md)
