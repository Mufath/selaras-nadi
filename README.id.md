# SelarasNADI

[English](./README.md) · **Bahasa Indonesia**

**SelarasNADI: Aplikasi agentic AI untuk optimasi konsolidasi kontrak ekspor dan rekonsiliasi kas bersih eksportir CPO Indonesia berbasis kepatuhan PP 45/2026 (Portal NADI / PT DSI), dibangun dengan FastAPI, PuLP, scikit-learn, dan Next.js.**

Dikembangkan untuk **Tech League GDGoC IPB 2026 (Cabang Software Development)** dengan tema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

---

## Fitur Utama (Key Features)

1. **Constrained Batch Optimizer & DHE Cliff Guard:** Mengelompokkan PO CPO yang memenuhi syarat keras (pembeli, HS Code, pelabuhan tujuan, dan jendela kirim kompatibel) serta menghitung penghematan bersih tarif PT DSI (`Rp2.500.000/kontrak + 0,50% FOB PEB`, min. `Rp10.000/PEB`) terhadap penalti keterlambatan, biaya simpan tangki, dan ambang likuiditas **DHE SDA USD 250.000** (PP 21/2026) memakai kalkulasi deterministik dan solver PuLP MILP.
2. **Zero-Raw-Contract Privacy Masker & Guardrails:** Mengubah nama pembeli, NPWP 16 digit/NITKU, nomor kontrak, dan nomor rekening menjadi token anonim lokal (`[BUYER_01]`, `[TAX_01]`, `[ACCT_01]`) sebelum pemanggilan LLM (`MITRE ATLAS AML.T0057`) serta menetralkan serangan *prompt injection* langsung maupun tidak langsung (`OWASP LLM01` / `AML.T0051`).
3. **3-Way Settlement Reconciler & ML Anomaly Scoring:** Mencocokkan Kontrak/PEB vs CoA/CoW + *Final Invoice* vs Mutasi Bank secara deterministik, dilengkapi model lokal `scikit-learn` (`LogisticRegression` untuk risiko telat dan `IsolationForest` untuk deteksi *short-payment*), serta kebijakan **Refusal** (`NEED_MANUAL_REVIEW`) apabila skor *confidence* dokumen di bawah `0,70`.
4. **Hard 2-Gate Human-in-the-Loop (HITL) & Rantai Audit SHA-256:** Menerapkan pemisahan peran ketat di server (`COMMERCIAL_MANAGER` khusus Gate 1, `FINANCE_CONTROLLER` khusus Gate 2), kunci *idempotency*, *webhook* anti-SSRF, enkripsi Fernet, ekspor PDF Dossier Pra-PEB monokrom, serta verifikasi integritas audit (`GET /api/v1/audit/verify`).
5. **1-Klik Skenario Uji Sintetis (3 Kasus Kontras):** Memuat data uji CPO 100% sintetis (`SCN-01` konsolidasi hemat, `SCN-02` penolakan *DHE cliff* dan penalti tunggu, `SCN-03` anomali *short-pay*, *indirect prompt injection*, dan *refusal* bukti kurang).

---

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| **Backend API** | Python 3.11+, FastAPI, Pydantic v2 (`extra="forbid"`), SQLAlchemy 2.0 |
| **Optimasi & ML** | PuLP (MILP Solver), scikit-learn (`LogisticRegression`, `IsolationForest`), NumPy |
| **Orkestrasi Agen** | Google GenAI SDK (Gemini Function Calling) + *deterministic fallback* |
| **Keamanan & Privasi** | Enkripsi Fernet, rantai hash SHA-256, PrivacyMasker, Guardrails, RBAC, filter SSRF |
| **Basis Data** | SQLite (pengembangan lokal) / PostgreSQL (Supabase untuk produksi) |
| **PDF & Pengujian** | ReportLab, pytest, httpx |
| **Frontend (tahap lanjut)** | Next.js (App Router), TypeScript, Tailwind CSS, token W3C DTCG (`DESIGN.md`) |

---

## Prasyarat Sistem (System Prerequisites)

- Python `3.11+`
- Node.js `20+` (untuk *frontend* dan kompilator token desain)
- Git `2.40+`
- Docker Desktop (opsional, untuk `docker-compose.yml`)

---

## Variabel Lingkungan (Environment Variables)

Salin `.env.example` menjadi `backend/.env` (jangan pernah *commit* kredensial asli):

| Variabel | Wajib? | Default / Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Tidak | `sqlite:///./selaras_nadi.db` (ganti ke PostgreSQL di produksi) |
| `ALLOWED_ORIGINS` | Tidak | `http://localhost:3000,http://127.0.0.1:3000` (CORS *allowlist* ketat) |
| `DATA_ENCRYPTION_KEY` | Opsional | Kunci Fernet 32-byte base64 (auto-ephemeral di lokal bila kosong) |
| `GEMINI_API_KEY` | Opsional | API key Google AI Studio; sistem tetap berjalan penuh pada *deterministic fallback* bila kosong |
| `GEMINI_MODEL` | Tidak | `gemini-2.5-flash` |
| `ALLOW_EXTERNAL_WEBHOOKS` | Tidak | `false` (membatasi *webhook* demo ke `mock://` demi proteksi SSRF) |

---

## Cara Menjalankan (Getting Started)

```powershell
# 1. Masuk ke folder backend dan aktifkan virtual environment
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Instal dependensi
pip install -r requirements.txt

# 3. Jalankan pengujian unit, keamanan, dan E2E
pytest -v

# 4. Jalankan server API FastAPI
uvicorn app.main:app --reload --port 8000
```

Dokumentasi interaktif Swagger tersedia di `http://localhost:8000/docs`.

---

## Contoh Penggunaan (Usage Example)

```powershell
# 1. Muat 3 skenario uji sintetis
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/scenarios/load" `
  -ContentType "application/json" -Body '{"scenario_id":"ALL","reset":true}'

# 2. Jalankan orkestrator agen (menampilkan Live Trace + Privacy Payload Preview)
Invoke-RestMethod -Method Post -Uri "http://localhost:8000/api/v1/agent/run" `
  -ContentType "application/json" `
  -Headers @{"X-Actor-Role"="COMMERCIAL_MANAGER"} `
  -Body '{"instruction":"Optimalkan batch PO CPO bulan ini dan cek risiko DHE serta rekonsiliasi settlement","scenario_id":"ALL"}'

# 3. Verifikasi integritas rantai hash SHA-256 Audit Log
Invoke-RestMethod -Method Get -Uri "http://localhost:8000/api/v1/audit/verify"
```

---

## Akun Demo (Demo Credentials)

SelarasNADI dirancang **tanpa hambatan *login*** bagi juri dan pemilih publik. Pergantian peran dilakukan lewat header `X-Actor-Role` (atau *Role Switcher* di antarmuka):

| Peran | Nilai `X-Actor-Role` | Hak Akses Eksklusif |
| --- | --- | --- |
| **Commercial Manager** | `COMMERCIAL_MANAGER` | Menyetujui/menolak **Gate 1** (`POST /api/v1/batches/{id}/gate1`) & unduh PDF Dossier |
| **Finance Controller** | `FINANCE_CONTROLLER` | Menyetujui/sengketa/tahan **Gate 2** (`POST /api/v1/settlements/{id}/gate2`) & picu *webhook* |

Percobaan lintas peran ditolak otomatis dengan HTTP `403 Forbidden` (perlindungan OWASP API5 BFLA).

---

## Lisensi & Ucapan Terima Kasih (License & Acknowledgments)

- **Lisensi:** [MIT License](./LICENSE). Seluruh pustaka pihak ketiga tetap mengikuti lisensi terbuka masing-masing (MIT, Apache-2.0, BSD-3, PSF).
- **Deklarasi Data Sintetis:** Seluruh entitas pembeli, NPWP, kontrak, dan mutasi bank adalah 100% data sintetis tanpa koneksi ke API pemerintah/bank.
- **Deklarasi Alat Bantu AI:** Alat bantu AI digunakan untuk *brainstorming*, perancangan arsitektur, dokumentasi, dan *debugging* serta dideklarasikan secara resmi pada Surat Pernyataan Orisinalitas dan Pitch Deck Tech League 2026.
- **Dokumentasi Proyek:** [DESIGN.md](./DESIGN.md) · [PRD](./docs/PRD.md) · [Pembagian Tim](./docs/TEAM_SPLIT.md) · [Panduan Design System](./docs/DESIGN_SYSTEM.md) · [Arsitektur Keamanan](./docs/SECURITY_ARCHITECTURE.md) · [Kontrak API](./docs/API_CONTRACT.md)
