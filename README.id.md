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

```mermaid
flowchart LR
    UI["Antarmuka Vite + React<br/>(Cloudflare Pages · Token DESIGN.md)"] <--> GW["FastAPI Gateway<br/>RBAC · Rate Limit · Pydantic"]
    GW --> OPT["Mesin Deterministik<br/>PuLP MILP · 3-Way Match · scikit-learn"]
    GW --> MASK["PrivacyMasker & Guardrails<br/>Tokenisasi PII · Anti Prompt Injection"]
    MASK <--> LLM["Gemini 2.5 Flash<br/>Native Function Calling<br/>(atau Deterministic Fallback)"]
    GW --> HITL["2-Gate HITL Policy Guard<br/>Gate 1 Commercial · Gate 2 Finance"]
    HITL --> DB[("SQLite / PostgreSQL<br/>Referensi Terenkripsi Fernet")]
    HITL --> AUD["Immutable Audit Log<br/>Rantai Hash SHA-256"]
    HITL --> OUT["Dossier PDF &<br/>Webhook Anti-SSRF"]
```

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
