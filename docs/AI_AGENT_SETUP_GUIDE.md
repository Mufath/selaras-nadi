# Tutorial Lengkap AI Agent, API Key, & Deployment | SelarasNADI

Panduan langkah demi langkah untuk Mufath dan Afriza agar memahami **AI & API apa yang dipakai**, **bagaimana alur tool calling + privasi bekerja**, serta **cara mengaktifkan hingga deploy gratis**.

---

## 1. AI & API Apa yang Dipakai? (Dan Kenapa Dipilih)

SelarasNADI menggunakan arsitektur **Hybrid AI (LLM Cloud untuk Orkestrasi + ML & Solver 100% Lokal)**:

| Komponen | Teknologi / API | Biaya | Tugas Utama |
| --- | --- | --- | --- |
| **Orkestrator Agen AI (LLM)** | **Google Gemini API (`gemini-2.5-flash`)** via SDK resmi `google-genai` | **Gratis (*Free Tier*)** di Google AI Studio | Memecah instruksi tingkat tinggi menjadi rangkaian *function calling* dan menulis ringkasan eksekutif. Sangat cepat (1-2 detik) dan selaras dengan ekosistem **GDGoC (Google Developer Group)**! |
| **Fallback Anti-Gagal Demo** | *Deterministic Planner* bawaan di `orchestrator.py` | **Rp 0 (Lokal)** | Jika `GEMINI_API_KEY` belum diisi atau kuota/internet terganggu saat Final Zoom (toleransi recovery cuma 2 menit!), sistem tetap menyelesaikan 7 langkah + *Privacy Masking* tanpa error. |
| **Machine Learning (Lokal)** | `scikit-learn` (`LogisticRegression` + `IsolationForest`) | **Rp 0 (Lokal)** | Prediksi risiko keterlambatan kapal/tangki (*Delay Risk*) dan deteksi anomali *short-payment* pada *settlement*. **Data tidak keluar ke cloud!** |
| **Optimization Solver (Lokal)** | `PuLP` (MILP) + Python deterministik | **Rp 0 (Lokal)** | Menghitung tarif DSI (`Rp2,5 jt + 0,50% FOB`), *DHE Cliff* USD 250.000, dan memilih *sub-batch* optimal secara eksak. |
| **Opsi Produksi Enterprise** | Google Cloud Vertex AI (ZDR) atau **Ollama / vLLM lokal** | Opsional pasca-lomba | Karena orkestrator memakai *provider abstraction* (`LLM_PROVIDER`), perusahaan bisa pindah ke LLM internal (*on-premise*) tanpa mengubah mesin bisnis. |

> **Aturan penting:** Gemini **TIDAK PERNAH** menghitung uang rupiah dan **TIDAK PERNAH** menerima nama pembeli, NPWP, atau nomor rekening asli. Setiap respons *tool* dicegat dan ditokenisasi oleh `PrivacyMasker` sebelum dikembalikan ke Gemini (`[BUYER_01]`, `[TAX_01]`).

---

## 2. Tutorial Step 1: Ambil `GEMINI_API_KEY` Gratis (3 Menit)

1. Buka browser dan kunjungi **Google AI Studio**: `https://aistudio.google.com/apikey`
2. Login menggunakan akun Google biasa (disarankan akun khusus tim atau ketua agar mudah dipantau kuotanya hingga 30 Januari 2027).
3. Klik tombol **"Create API Key"**, pilih project baru (atau default), lalu salin kunci yang muncul.
4. **PERINGATAN KEAMANAN:** Jangan pernah kirim kunci ini ke grup publik atau *commit* ke GitHub! Simpan hanya di file `backend/.env` (yang sudah masuk `.gitignore`).

---

## 3. Tutorial Step 2: Generate Kunci Enkripsi & Setup `backend/.env`

Buka PowerShell di folder `selaras-nadi`:

```powershell
# 1. Salin template .env.example ke backend/.env
Copy-Item ".env.example" "backend\.env"

# 2. Generate kunci enkripsi Fernet (32-byte aman) secara acak
cd backend
.\.venv\Scripts\python.exe -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

Buka `backend/.env` lalu isi 2 baris penting ini:
```env
DATA_ENCRYPTION_KEY=<tempel_hasil_fernet_di_sini>
GEMINI_API_KEY=<tempel_api_key_gemini_di_sini>
GEMINI_MODEL=gemini-2.5-flash
```

*(Jika ingin tes tanpa internet atau tanpa API key, cukup biarkan `GEMINI_API_KEY=` kosong - backend otomatis jalan di mode `deterministic_fallback`.)*

---

## 4. Tutorial Step 3: Memahami Alur Gemini Function Calling di Kode

Buka [orchestrator.py](../backend/app/agent/orchestrator.py). Alur kerjanya persis memenuhi **4 Syarat Wajib Agentic AI** guidebook:

1. **Input Guardrail:** `scan_and_sanitize_untrusted_text()` menyaring instruksi pengguna dari pola *prompt injection*.
2. **Tool Declarations (`types.FunctionDeclaration`):** Backend hanya mendaftarkan **4 *allowlisted tools*** (`get_active_policy`, `fetch_and_sanitize_pipeline`, `run_batch_optimizer_and_propose_gate1`, `run_3way_reconcile_and_ml`). **Tidak ada tool untuk menyetujui Gate 1 atau Gate 2**, sehingga mustahil AI membypass persetujuan manusia!
3. **Intersepsi Privasi (`automatic_function_calling=disable`):**
   * Gemini memutuskan *tool* mana yang dipanggil (`response.function_calls`).
   * Backend lokal menjalankan *tool* deterministik tersebut.
   * Output *tool* dilewatkan ke `masker.mask_payload()` -> diverifikasi `masker.verify_no_leakage()` -> baru dikirim balik ke Gemini lewat `Part.from_function_response()`.
4. **Re-hydration & HITL Pause:** Setelah Gemini menulis ringkasan eksekutif dengan token `[BUYER_01]`, `masker.rehydrate_text()` mengembalikan nama tampilan lokal di *backend*, menyimpan seluruh trace ke tabel `agent_runs`, dan **berhenti menunggu klik manusia di Gate 1 & Gate 2**.

---

## 5. Tutorial Step 4: Jalankan & Uji Lokal (Swagger + PowerShell)

```powershell
# Jalankan backend FastAPI
cd "d:\Mufath\Lomba\League GDGOC IPB 2026\selaras-nadi\backend"
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

Buka **`http://localhost:8000/docs`** lalu ikuti urutan demo ini:
1. **`GET /health`**: Pastikan `status: "ok"`. Lihat field `llm_mode` (`"gemini"` jika API key terisi, atau `"deterministic_fallback"` jika kosong).
2. **`POST /api/v1/scenarios/load`**: Klik *Try it out* -> Execute dengan `{"scenario_id": "ALL", "reset": true}`. Ini memuat 21 PO CPO + 2 *settlement* sintetis (`SCN-01`, `SCN-02`, `SCN-03`).
3. **`POST /api/v1/agent/run`**: Klik *Try it out* -> Execute. Perhatikan hasil JSON:
   * `mode`: `"gemini_function_calling"` (bila key terisi!)
   * `guardrail_status`: `"SANITIZED"` (injeksi tersembunyi di catatan bank `SET-SCN03-ANOM` tertangkap!)
   * `masked_llm_payload_preview`: **0% nama perusahaan/NPWP asli**, semuanya `[BUYER_01]`, `[BUYER_02]`, dst.!
   * `steps`: urutan lengkap setiap *tool call* beserta durasi ms.
4. **`POST /api/v1/batches/{batch_id}/gate1`**:
   * Uji BFLA: isi header `X-Actor-Role: FINANCE_CONTROLLER` -> **pasti ditolak `403 Forbidden`**!
   * Ganti ke `X-Actor-Role: COMMERCIAL_MANAGER` + `X-Idempotency-Key: demo-g1-001` -> **`200 OK` (`LOCKED_GATE1`)**.
5. **`GET /api/v1/batches/{batch_id}/dossier.pdf`**: Unduh PDF Dossier Pra-PEB monokrom.
6. **`POST /api/v1/settlements/SET-SCN03-ANOM/gate2`**:
   * Isi `X-Actor-Role: FINANCE_CONTROLLER` + `X-Idempotency-Key: demo-g2-001` + `webhook_url: "mock://finance-alerts"` -> **`200 OK` (`DISPUTE_OPENED`)**.
   * Coba ganti `webhook_url` ke `"http://169.254.169.254/latest/meta-data/"` -> **diblokir SSRF Guard (`400`)**!
7. **`GET /api/v1/audit/verify`**: Pastikan mengembalikan `{"valid": true, "checked_records": ...}`.

---

## 6. Tutorial Step 5: Checklist Deploy Gratis (Aktif Minimal s.d. 19 Jan 2027)

1. **Database (Supabase - Gratis):**
   * Buat project baru di `supabase.com` -> salin *Connection String* PostgreSQL (`postgresql+psycopg://...` atau `postgresql://...`, dan tambahkan `psycopg[binary]` ke `requirements.txt` saat pindah ke Postgres).
   * *(Atau untuk MVP cepat tanpa migrasi driver, Render/Cloud Run dapat langsung menjalankan SQLite di volume atau `/tmp` dengan auto-seed saat klik `Load Sample Scenario`.)*
2. **Backend (Render.com - Free Web Service / Google Cloud Run):**
   * Hubungkan repo GitHub publik -> Root Directory: `backend` -> Runtime: Docker (otomatis memakai `backend/Dockerfile`).
   * Masukkan Environment Variables di dashboard Render:
     * `GEMINI_API_KEY` (dari AI Studio)
     * `DATA_ENCRYPTION_KEY` (hasil Fernet)
     * `ALLOWED_ORIGINS=https://selaras-nadi.pages.dev,http://localhost:5173,http://127.0.0.1:5173`
     * `ALLOW_EXTERNAL_WEBHOOKS=false`
3. **Frontend (Cloudflare Pages - Gratis, `*.pages.dev`):**
   * Hubungkan repo GitHub -> Root Directory: `frontend` -> Build command: `npm run build` -> Build output directory: `dist`.
   * Tambahkan Environment Variable: `VITE_API_BASE_URL=https://<url-backend-render>.onrender.com`.
4. **Cek Wajib Setelah Deploy:** Buka `https://selaras-nadi.pages.dev` di browser **Incognito** tanpa login, klik `Muat Skenario` -> `Jalankan Agen` -> `Setujui Gate 1` -> `Unduh PDF` -> `Verifikasi Audit Chain`.
