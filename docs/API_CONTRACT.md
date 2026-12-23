# API Contract - SelarasNADI Backend (v1)

**Base URL (Lokal):** `http://localhost:8000`  
**Interactive Docs (Swagger):** `http://localhost:8000/docs`  
**Format:** JSON (`application/json`), UTF-8, semua nilai rupiah dalam `integer` (satuan Rupiah penuh - **bukan float**!).

---

## 1. Header Standar & Keamanan

| Header | Wajib? | Nilai Contoh | Keterangan |
| --- | --- | --- | --- |
| `X-Actor-Role` | Wajib pada endpoint Gate 1/2 & Agent | `COMMERCIAL_MANAGER` atau `FINANCE_CONTROLLER` | Divariasi oleh *Role Switcher* di UI demo; diverifikasi ketat di server (BFLA protection). |
| `X-Actor-Name` | Opsional | `Budi (Commercial Mgr)` | Dicatat di `hitl_approvals` & `audit_logs`. |
| `X-Idempotency-Key` | **Wajib** pada Gate 1 & Gate 2 | `gate1-BATCH-001-v1` | Mencegah penguncian ganda atau pengiriman *webhook* berulang. |

---

## 2. Daftar Endpoint

### A. Health & Policy
* `GET /health` → `{ "status": "ok", "service": "selaras-nadi-api", "llm_mode": "gemini|deterministic_fallback" }`
* `GET /api/v1/policy` → Mengembalikan aturan aktif dari `policy_rules` (`fixed_fee_idr`, `var_fee_pct`, `min_var_fee_idr`, `dhe_threshold_usd`, `fx_rate_idr`, `dhe_opp_cost_rate`, `confidence_threshold`).

### B. Scenarios & Orders
* `POST /api/v1/scenarios/load`
  * Body: `{ "scenario_id": "ALL" | "SCN-01" | "SCN-02" | "SCN-03", "reset": true }`
  * Response `200`: ringkasan jumlah PO, *batch* awal, dan *settlement* sintetis yang dimuat.
* `GET /api/v1/orders?scenario_id=SCN-01` → Daftar PO CPO (nama pembeli yang ditampilkan ke UI berasal dari data sintetis lokal, sedangkan field terenkripsi tetap aman).

### C. Agent Orchestrator & Live Trace
* `POST /api/v1/agent/run`
  * Body: `{ "instruction": "Optimalkan batch PO CPO bulan ini dan cek risiko DHE serta rekonsiliasi settlement", "scenario_id": "ALL" }`
  * Response `200`:
    ```json
    {
      "run_id": "RUN-...",
      "mode": "gemini | deterministic_fallback",
      "guardrail_status": "CLEAN | SANITIZED",
      "privacy_redactions_count": 14,
      "masked_llm_payload_preview": { "...": "[BUYER_01], [TAX_01]" },
      "steps": [
        { "step_no": 1, "tool_name": "fetch_open_orders", "status": "OK", "duration_ms": 4, "summary": "..." }
      ],
      "batches_created": ["BATCH-..."],
      "settlements_evaluated": ["SET-..."],
      "executive_summary": "..."
    }
    ```
* `GET /api/v1/agent/runs` / `GET /api/v1/agent/runs/{run_id}` → Riwayat trace agen & *Privacy Payload Preview*.

### D. Stage 1 - Batches & Gate 1 (Commercial Manager)
* `GET /api/v1/batches` → Daftar seluruh draf & *batch* terkunci lengkap dengan rincian biaya DSI terpisah vs gabungan, penalti, biaya simpan, `dhe_lock_flag`, `ml_delay_risk_score`, `compliance_flags`, dan `net_saving_idr`.
* `POST /api/v1/batches/{batch_id}/gate1` *(Wajib `X-Actor-Role: COMMERCIAL_MANAGER` + `X-Idempotency-Key`)*
  * Body: `{ "decision": "APPROVED" | "REJECTED", "note": "Disetujui sesuai jendela kapal minggu ke-2" }`
  * Response `200`: status berubah ke `LOCKED_GATE1` (jika *APPROVED*) atau `REJECTED_GATE1`, tercatat di `hitl_approvals` & `audit_logs`.
  * Jika dipanggil oleh `FINANCE_CONTROLLER` → **`403 Forbidden` (BFLA blocked)**.
* `POST /api/v1/batches/{batch_id}/apply-safe-split` *(Wajib `X-Actor-Role: COMMERCIAL_MANAGER` + `X-Idempotency-Key`)*
  * Khusus batch berstatus `SPLIT_RECOMMENDED` (mis. *DHE Cliff* USD 250.000 pada `SCN-02A`). Menjalankan solver **PuLP MILP** untuk memecah menjadi sub-batch aman `PENDING_GATE1` (`{batch_id}-SAFE`) dan melepas sisa PO ke status `OPEN`.
  * Response `200`: `{ "parent_batch_id", "safe_batch", "released_order_ids" }`.
* `GET /api/v1/batches/{batch_id}/dossier.pdf` → Mengunduh **PDF Dossier Pra-PEB & Ringkasan Audit** (hanya tersedia setelah `LOCKED_GATE1` atau status lanjut!).

### E. Stage 2 - Settlements & Gate 2 (Finance Controller)
* `GET /api/v1/settlements` → Daftar rekonsiliasi *3-way match* (`expected_net_idr`, `received_net_idr`, `variance_idr`, `fx_variance_idr`, `bank_fee_idr`, `cow_weight_adj_idr`, `unexplained_variance_idr`, `ml_anomaly_score`, `match_confidence`, `classification`, `status`).
* `POST /api/v1/settlements/{settlement_id}/gate2` *(Wajib `X-Actor-Role: FINANCE_CONTROLLER` + `X-Idempotency-Key`)*
  * Body: `{ "decision": "APPROVED" | "DISPUTE_CLAIM" | "HOLD_MANUAL", "note": "Diverifikasi terhadap mutasi Himbara", "webhook_url": "mock://finance-alerts" }`
  * Response `200`: mengunci status (`RECONCILED` / `DISPUTE_OPENED` / `MANUAL_HOLD`), memicu *SSRF-safe webhook*, mencatat *audit log*.
  * Jika dipanggil oleh `COMMERCIAL_MANAGER` → **`403 Forbidden` (BFLA blocked)**.

### F. Tamper-Evident Audit Chain
* `GET /api/v1/audit` → Daftar *immutable audit log* terbaru (`log_id`, `batch_id`, `event_type`, `actor_role`, `payload_hash`, `prev_hash`, `entry_hash`, `created_at`).
* `GET /api/v1/audit/verify` → Memverifikasi seluruh rantai hash SHA-256 di DB: `{ "valid": true, "checked_records": 18, "broken_at_log_id": null }`.
