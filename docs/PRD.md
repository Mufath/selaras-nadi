# Product Requirements Document (PRD) - SelarasNADI

**Versi:** 1.0 (MVP Tech League GDGoC IPB 2026)  
**Tanggal:** 24 Desember 2026  
**Target Selesai MVP:** 30 Desember 2026 (*worst case*: 3 Januari 2027)  
**Target Code Freeze:** 6 Januari 2027, 23.59 WIB  
**Kategori:** Software Development - *"Agentic Era: Human-AI Collaboration in the Digital Economy"*

---

## 1. Ringkasan Eksekutif

**SelarasNADI** adalah aplikasi web *agentic AI* untuk divisi komersial dan keuangan eksportir komoditas strategis Indonesia (fokus MVP: **kelapa sawit / CPO**, Permendag 37/2026) yang mengoptimalkan konsolidasi kontrak ekspor sebelum pengapalan (**60% bobot sistem**) dan merekonsiliasi kas bersih pasca-pencairan (**40% bobot sistem**) dalam satu siklus tertutup berbasis `Batch ID`.

Latar belakang regulasi: mulai **1 Januari 2027** (PP 45/2026 & Permendag 36–38/2026), kontrak ekspor komoditas strategis wajib divalidasi melalui **Portal NADI (PT DSI)** dengan tarif layanan **Rp2.500.000 per kontrak PDF** ditambah **0,50% nilai FOB PEB** (minimum Rp10.000/PEB), sementara ekspor dengan nilai PPE ≥ **USD 250.000** terikat rezim **DHE SDA** (PP 36/2023 jo. PP 8/2025, PP 2/2026, PP 21/2026, dan **PP 44/2026** efektif 1 Des 2026: kewajiban penempatan 100% selama 12 bulan di Reksus bank Himbara; meski PP 44/2026 melonggarkan konversi ke Rupiah hingga 100% di Himbara, menembus ambang ini tetap memicu *Compliance & Treasury Cliff* berupa friksi konversi FX/hilangnya *natural USD hedge*, administrasi bermeterai, dan risiko sanksi penangguhan ekspor Bea Cukai). Seluruh parameter tarif & ambang disimpan dinamis pada tabel `policy_rules`.

---

## 2. Target Satu Pelanggan Utama & Persona

* **Target Utama:** Eksportir komoditas CPO skala menengah–besar di Indonesia.
* **Persona 1 - Commercial Manager (*Gate 1 Approver*):** Bertanggung jawab menyetujui konsolidasi PO menjadi kontrak ekspor/PEB, menjaga ketepatan pengapalan, dan memastikan kepatuhan regulasi pra-PEB.
* **Persona 2 - Finance Controller (*Gate 2 Approver*):** Bertanggung jawab mencocokkan kas bersih bank terhadap kontrak/PEB dan dokumen pasca-ekspor (CoA, CoW, *final invoice*), menangani selisih/*short-payment*, dan menjaga jejak audit keuangan.

---

## 3. Prinsip Desain Wajib (Non-Negotiable)

1. **LLM Never Computes Money:** Seluruh nominal rupiah, tarif DSI, penalti, kurs, dan dampak DHE dihitung fungsi Python deterministik yang lulus *unit test* (`pytest`).
2. **Zero Raw Contract to LLM:** Data sensitif (*buyer name*, NPWP/NITKU, nomor rekening, klausul rahasia) di-mask menjadi token anonim (`[BUYER_01]`, `[TAX_01]`) oleh `privacy_masker.py` sebelum dikirim ke LLM.
3. **Hard 2-Gate HITL (Fail-Closed):** Agen hanya boleh membuat *draf* (`PENDING_GATE1` / `PENDING_GATE2`). Penguncian status permanen & pemicu *webhook* hanya sah setelah persetujuan eksplisit peran manusia yang tepat.
4. **Refusal sebagai Fitur Resmi:** Jika bukti dokumen pasca-ekspor tidak lengkap atau *match confidence* `< 0.70`, sistem menolak menebak dan menetapkan status `NEED_MANUAL_REVIEW`.
5. **100% Synthetic Data:** Seluruh data uji di MVP adalah data sintetis (mematuhi aturan privasi guidebook hal. 13).

---

## 4. Tiga Skenario Uji Wajib (`Load Sample Scenario`)

Aplikasi wajib menyediakan tombol 1-klik yang memuat **3 skenario kontras** (total 25 PO sintetis CPO) untuk *smoke test* juri dan video demo *one-take*:

| ID Skenario | Kasus Bisnis | Perilaku yang Diharapkan |
| --- | --- | --- |
| **SCN-01: Konsolidasi Hemat Lolos** | 6 PO CPO ke buyer & pelabuhan sama (Port Klang), jendela kirim cocok, total FOB Rp1,2 M (~USD 75rb < ambang DHE USD 250rb) | Agen gabung jadi 1 `Batch ID`, hemat kotor Rp12,5 jt, hemat bersih positif, lolos compliance → masuk **Gate 1 (`PENDING_GATE1`)** → Approve mengunci batch & ekspor PDF dossier. |
| **SCN-02: Penolakan Risiko Penalti & DHE Cliff** | (a) Grup PO bernilai Rp4,6 M (~USD 287,5rb ≥ USD 250rb) memicu *DHE liquidity cliff*, dan (b) grup PO dengan risiko penalti tunggu kapal > penghematan biaya tetap | Optimizer memecah/menolak penggabungan merugikan secara transparan, menampilkan *DHE Cliff Alert* & skor risiko ML keterlambatan, merekomendasikan pemecahan aman di bawah ambang atau pengiriman terpisah. |
| **SCN-03: Rekonsiliasi Anomali & Refusal** | 2 *settlement* pasca-kirim: (a) selisih kas tak wajar (*short-pay* & anomali bobot CoW → *Isolation Forest* flag `ANOMALY_FLAGGED_GATE2`), dan (b) bukti CoA/final invoice hilang (*confidence* `0.52 < 0.70` → **REFUSAL** `NEED_MANUAL_REVIEW`) | Agen melakukan *3-way match*, menampilkan *diff table* + skor ML, menolak menebak pada kasus bukti kurang, dan menahan pengiriman *webhook* hingga **Gate 2** disetujui *Finance Controller*. |

---

## 5. Functional Requirements (FR)

| Kode | Kebutuhan Fungsional | Tahap | Pemilik |
| --- | --- | --- | --- |
| **FR-01** | Memuat 3 skenario sintetis & membaca tabel `policy_rules` dinamis (tarif DSI, kurs, ambang DHE) | Pondasi | Mufath |
| **FR-02** | Menjalankan orkestrator agen dari instruksi tingkat tinggi → dekomposisi sub-tugas → *tool calling* berurutan + **Live Agent Trace** | Agen | Mufath |
| **FR-03** | Validasi *hard constraints* (`buyer`, `hs_code`, `port_dest`, `ship_window`) + kalkulasi penghematan bersih vs penalti, biaya simpan, dan *DHE liquidity cost* | Tahap 1 | Mufath |
| **FR-04** | Prediksi probabilitas keterlambatan kapal/tangki (`ml_risk.py`) + pemeriksaan *compliance* (cegah *artificial splitting* & *under-invoicing*) | Tahap 1 | Mufath + review Adel |
| **FR-05** | **Gate 1 (`COMMERCIAL_MANAGER`)**: *Approve*, *Reject*, atau *Keep Separate*; kunci `Batch ID` dengan *idempotency key* & generate **PDF Dossier Pra-PEB** | Tahap 1 | Mufath |
| **FR-06** | *3-Way Settlement Matching* deterministik (`Contract/PEB` vs `CoA/CoW + Final Invoice` vs `Bank Credit`) + *Isolation Forest* anomaly scoring + *Confidence Gate* `0.70` | Tahap 2 | Mufath + review Adel |
| **FR-07** | **Gate 2 (`FINANCE_CONTROLLER`)**: *Approve Reconciled*, *Dispute/Short-Pay Claim*, atau *Hold Manual*; picu *SSRF-safe webhook* & kunci jurnal | Tahap 2 | Mufath |
| **FR-08** | **Privacy Masker & Prompt Injection Guardrail**: tokenisasi entitas sebelum LLM + tampilkan **Privacy Payload Preview** di trace | Keamanan | Mufath |
| **FR-09** | **Tamper-Evident SHA-256 Audit Log**: seluruh aksi & keputusan tercatat *append-only* dengan endpoint verifikasi integritas rantai hash | Keamanan | Mufath |
| **FR-10** | Antarmuka web responsif tanpa hambatan login (switcher peran demo + 1-klik skenario + trace + antrean Gate 1/2 + tombol verifikasi audit) | Frontend | Afriza |

---

## 6. Non-Functional Requirements (NFR)

* **NFR-01 (Akurasi Deterministik):** 100% *unit test* kalkulasi rupiah, tarif DSI, DHE, dan *3-way match* lulus tanpa toleransi galat pembulatan liar.
* **NFR-02 (Keamanan API - OWASP API Top 10):** RBAC ketat per gerbang (BFLA-safe), validasi input `extra="forbid"`, *rate limiting*, header keamanan HTTP, tanpa *stack trace* internal di respons error, proteksi SSRF *webhook*.
* **NFR-03 (Keamanan LLM - MITRE ATLAS):** Zero PII/NPWP/nama perusahaan asli di *payload* LLM (`AML.T0057`), pemblokiran pola *prompt injection* (`AML.T0051`).
* **NFR-04 (Stabilitas Demo):** Jika `GEMINI_API_KEY` tidak diatur atau API mengalami *timeout/rate limit*, orkestrator otomatis menggunakan *deterministic tool-planner fallback* agar *live demo* 2 menit recovery tidak pernah gagal.
* **NFR-05 (Ketersediaan):** Deployment publik aktif tanpa login minimal hingga **19 Januari 2027, 23.59 WIB** (diimbau hingga 30 Jan 2027).

---

## 7. Batasan Ruang Lingkup (*Out of Scope*)

* Tidak terhubung langsung ke API privat Portal NADI (`nadi.dsi.id`), CEISA Bea Cukai, atau API bank komersial.
* Tidak mendukung multi-komoditas penuh di MVP (batu bara & *ferroalloy* masuk *roadmap* Fase 1 pasca-lomba bersama validasi otomatis **Laporan Surveyor (LS)** yang wajib dilampirkan pada PPE kelapa sawit mulai **1 Maret 2027** serta pengecekan kuota DMO; struktur `policy_rules` sudah siap).
* Tidak memproses berkas PDF scan gambar nyata dengan OCR berat di MVP (menggunakan struktur data dokumen sintetis).
