# Pembagian Kerja Tim, Alur Git, & Sinkronisasi | SelarasNADI

**Tim:** Mufath (SI 25), Afriza/Friza (SI 25), Drupadi/Dru (SI 25), Adel (SI 23 - ML)  
**Repo Utama:** https://github.com/Mufath/selaras-nadi  
**Target Selesai Proyek:** 30 Desember 2026 (*worst case*: 3 Januari 2027)  
**Checkpoint Go/No-Go (Plan A DSI vs Plan B Profit Booster):** **27 Desember 2026, 22.00 WIB**  
**Deadline Registrasi:** Maks. 2 Jan 2027 (resmi: 4 Jan 23.59 WIB)  
**Deadline Submission / Code Freeze:** 5 Jan 2027 (resmi: 6 Jan 23.59 WIB)

---

## 0. Daftar Tugas Resmi (GitHub Issues #1 - #10)

| Issue | Pemilik | Milestone | Ringkasan Tugas |
| --- | --- | --- | --- |
| [#1](https://github.com/Mufath/selaras-nadi/issues/1) | Mufath | Go/No-Go (27 Des) | Setup `backend/.env` & verifikasi live Gemini Function Calling |
| [#2](https://github.com/Mufath/selaras-nadi/issues/2) | Mufath | Target MVP (30 Des) | Build `frontend/` Vite + React + Tailwind v4 & deploy Cloudflare Pages |
| [#3](https://github.com/Mufath/selaras-nadi/issues/3) | Mufath | Submission (5 Jan) | Sinkronkan docs ke Vite/Cloudflare & bersihkan `TEAM_SPLIT.md` sebelum submit |
| [#4](https://github.com/Mufath/selaras-nadi/issues/4) | Afriza | Go/No-Go (27 Des) | Review backend engines, verifikasi math DSI/DHE, & tambah edge-case tests |
| [#5](https://github.com/Mufath/selaras-nadi/issues/5) | Afriza | Target MVP (30 Des) | Setup Supabase PostgreSQL & deploy backend ke Render/Cloud Run |
| [#6](https://github.com/Mufath/selaras-nadi/issues/6) | Mufath + Afriza | Submission (5 Jan) | Smoke test incognito, ambil 3-6 screenshot, & rekam video one-take (90s-3m) |
| [#7](https://github.com/Mufath/selaras-nadi/issues/7) | Adel | Go/No-Go (27 Des) | Review model `ml_risk.py` & siapkan metrik KPI untuk Proposal Bab F |
| [#8](https://github.com/Mufath/selaras-nadi/issues/8) | Adel | Submission (5 Jan) | Registrasi tim Tech League & bayar Rp79.000 (target maks. 2 Jan) |
| [#9](https://github.com/Mufath/selaras-nadi/issues/9) | Drupadi + Adel | Submission (5 Jan) | Finalisasi Proposal Teknis (4-3-3-3) & Surat Pernyataan Orisinalitas |
| [#10](https://github.com/Mufath/selaras-nadi/issues/10) | Drupadi + Adel | Submission (5 Jan) | Desain Poster 4:5 (1080x1350 + QR tanpa login) & edit video one-take |

**Branch kerja awal (sudah tersedia di GitHub):**
* `feat/mufath-frontend-mvp` (Mufath)
* `feat/afriza-backend-cloud` (Afriza)

---

## 1. Pembagian Kode: Mufath vs Afriza (Zero Merge-Conflict Split)

Disesuaikan dengan preferensi **Mufath** (fokus **Frontend + UI Craft** sekaligus memegang modul **AI Agent & Privacy Security** di Backend) dan **Afriza** (fokus **Backend Core, Engines Finansial/ML, PDF, Audit, & Backend Deploy**). Tidak ada file yang dikerjakan berbarengan sehingga risiko *merge conflict* nol.

### Mufath (SI 25) - *Frontend Lead + AI Agent & Privacy Security Backend*
* **Kepemilikan file/folder eksklusif:**
  * Seluruh `frontend/` (**Vite + React + TypeScript + Tailwind CSS v4**, deploy ke **Cloudflare Pages** `*.pages.dev`)
  * `DESIGN.md`, `docs/DESIGN_SYSTEM.md`, `docs/design-tokens.json`, `docs/design-tokens.css`
  * Backend AI & Privacy:
    * `backend/app/agent/orchestrator.py` (Gemini Function Calling + fallback)
    * `backend/app/agent/tools.py` (daftar *allowlisted tools*)
    * `backend/app/security/privacy_masker.py` & `backend/app/security/guardrails.py`
    * `backend/app/routers/agent.py` & `backend/app/routers/scenarios.py`
* **Tanggung jawab utama:**
  1. Membangun antarmuka **Vite + React + Tailwind v4** sesuai [DESIGN.md](../DESIGN.md) (`living-ui-craft`: kanvas hangat `#FAF8F4`, tombol primer Deep Maritime Pine `#16423C`, 3 peran tipografi `Newsreader` + `IBM Plex Sans` + `IBM Plex Mono`, 3 variasi kartu *anti-card-clone*, *custom dropdowns* `@radix-ui/react-select`, *sliding tab indicators*).
  2. Membangun 5 komponen/view inti:
     * **Top Bar:** *Role Switcher* (`Commercial Manager` / `Finance Controller`) + tombol 1-klik **`Load Sample Scenario`** (`ALL` / `SCN-01` / `SCN-02` / `SCN-03`).
     * **Workspace Tahap 1 (Optimizer & Gate 1):** Daftar PO, kartu keputusan `Batch ID` (hemat bersih vs *DHE Cliff USD 250rb* & penalti), tombol 1-klik **`Apply Safe MILP Split`** pada `SPLIT_DHE_CLIFF`, tombol *Approve / Reject* (Gate 1), dan tombol unduh **PDF Dossier**.
     * **Sticky Panel Live Agent Trace + Privacy Payload Preview:** Menampilkan langkah sub-tugas, *tool call*, status *guardrail* injeksi, serta tab payload termasking (`[BUYER_01]`, `[TAX_01]`).
     * **Workspace Tahap 2 (Reconciler & Gate 2):** Tabel *3-Way Match*, skor anomali ML (`Isolation Forest`), badge **Refusal (`NEED_MANUAL_REVIEW`)** border putus-putus, tombol *Approve / Dispute Claim / Hold* (Gate 2).
     * **Tab Audit Chain & Policy:** Tabel jejak SHA-256 + tombol **`Verify Hash Chain`** (`GET /api/v1/audit/verify`).
  3. Menghubungkan dan menguji **Google Gemini API (`gemini-2.5-flash`)** pada `orchestrator.py` serta memastikan *zero raw PII leakage*.
  4. Melakukan QA visual di `localhost` (desktop `1280px-1440px` + mobile `375px-414px`), deploy *frontend* ke **Cloudflare Pages** (`https://selaras-nadi.pages.dev`, set `VITE_API_BASE_URL`), serta membuat rekaman *screen record one-take* bersama Afriza.

### Afriza (SI 25) - *Backend Core, Financial/ML Engines, Gate Guard & Cloud Deploy*
* **Kepemilikan file/folder eksklusif:**
  * `backend/app/engines/` (`batch_optimizer.py`, `compliance_guard.py`, `reconciler.py`, `ml_risk.py` *bersama review Adel*)
  * `backend/app/services/` (`pdf_dossier.py`, `audit_service.py`, `seed_scenarios.py`)
  * `backend/app/security/` (`auth.py`, `crypto.py`, `policy_guard.py`, `webhook.py`, `middleware.py`)
  * `backend/app/routers/` (`batches.py`, `settlements.py`, `audit.py`), `models.py`, `database.py`, `schemas.py`
  * `backend/tests/` (`pytest` unit, cybersecurity, & E2E) + `backend/Dockerfile`
* **Tanggung jawab utama:**
  1. Menguasai, memverifikasi, dan menyempurnakan kalkulasi deterministik tarif DSI, *DHE Cliff* USD 250.000, *solver* PuLP MILP, *3-way matching*, dan *refusal gate* `< 0.70`.
  2. Menyinkronkan parameter model `ml_risk.py` (`LogisticRegression` + `IsolationForest`) bersama **Adel (SI 23)** dan mencatat hasil evaluasi *benchmark* untuk Proposal Bab F.
  3. Menambahkan fitur pendukung *backend* bila dibutuhkan (mis. upload CSV PO kustom atau update tabel `policy_rules` lewat UI).
  4. Menjaga seluruh suite **`pytest`** tetap 100% hijau setiap kali ada perubahan.
  5. Melakukan deploy *backend* ke **Render / Railway / Google Cloud Run** (set `ALLOWED_ORIGINS=https://selaras-nadi.pages.dev,http://localhost:5173`, `DATA_ENCRYPTION_KEY` permanen, & hubungkan PostgreSQL **Supabase** via `psycopg[binary]`), pasang uptime pinger `/health` agar bebas *cold start*, dan bantu *smoke test* + *screen record* bersama Mufath.

> **Alur Kolaborasi Mulus:** Seluruh pondasi `backend/` sudah jadi dan lulus **14/14 `pytest`** (Backend CI hijau). Jadi mulai hari ini **Mufath** bisa langsung membangun `frontend/` terhadap endpoint asli di [API_CONTRACT.md](./API_CONTRACT.md), sementara **Afriza** langsung meninjau *engines*, memperkaya *edge cases*, menghubungkan DB **Supabase**, dan men-deploy *backend*!

---

## 2. Touchpoint dengan Adel (SI 23) & Drupadi (SI 25)

| Anggota | Tugas Utama | Titik Sinkronisasi dengan Mufath & Afriza |
| --- | --- | --- |
| **Adel (SI 23 - ML)** | Daftar lomba (maks. 2 Jan), Proposal Teknis, Poster, Edit Video (*voiceover/teks* tanpa *jump-cut*), ringkasan 1 hal Plan B | **25-26 Des (~3 jam):** Review `ml_risk.py` bersama Afriza & catat metrik evaluasi untuk Tabel KPI Proposal Bab F. |
| **Drupadi (SI 25)** | Proposal Teknis (format 4-3-3-3, cover resmi, Dafpus IEEE), Poster 4:5 (1080x1350 + QR tanpa login), Edit Video | **30-31 Des:** Ambil 3-6 *screenshot* tajam dari UI Mufath + QR Code URL Cloudflare Pages aktif. |

---

## 3. Aturan Git & Konsistensi Kode (Wajib Patuh)

1. **Branching:**
   * `main`: selalu bersih, lulus `python -m pytest -v` & `npm run build`, siap deploy.
   * `feat/mufath-frontend-mvp`: branch kerja Mufath.
   * `feat/afriza-backend-cloud`: branch kerja Afriza.
2. **Conventional Commits (Zero Em-Dash):**
   * `feat(ui): build Gate 1 decision cards and live agent trace`
   * `feat(agent): verify native Gemini function calling with privacy masker`
   * `feat(optimizer): add custom CSV upload parser for CPO orders`
   * `test(security): verify BFLA role block and audit hash tamper detection`
3. **Konvensi Kode & Validasi Token:**
   * **Frontend:** Dilarang menulis warna hex hardcoded; wajib gunakan variabel CSS dari `docs/design-tokens.css`, kelas `.font-mono-num` (`tabular-nums`), dan jalankan `validate-tokens.cjs` sebelum PR.
   * **Backend:** `snake_case`, *type hints* ketat, dilarang mutasi status finansial di luar `policy_guard.py`, zero `.env`/API key di git.
4. **Panduan Merge:** Lihat [CONTRIBUTING.md](../CONTRIBUTING.md) (selalu buat Pull Request ke `main`, tunggu Backend CI hijau, lalu *Squash and merge*).

---

## 4. Kriteria Checkpoint Go/No-Go (27 Desember 2026, 22.00 WIB)

Plan A (DSI - SelarasNADI) **LANJUT 100%** jika pada 27 Des malam:
- [ ] `python -m pytest -v` seluruh modul backend **100% PASS** dan Gemini Function Calling (atau fallback) berjalan lancar.
- [ ] Backend sudah *live* (atau siap deploy) dengan Swagger `/docs` berjalan.
- [ ] Frontend Mufath minimal sudah menampilkan Top Bar, *Load Sample Scenario*, daftar PO, Gate 1 cards, dan panel *Live Agent Trace*.

Jika >= 2 poin gagal total -> evaluasi segera untuk beralih ke **Plan B (Profit Booster)** mulai 28 Des pagi.
