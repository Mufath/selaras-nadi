# Bukti Validasi Regulasi, Literatur Ilmiah, Bisnis, & *Red-Team* — SelarasNADI

Dokumen ini merangkum hasil audit fakta 5 pilar yang mendasari desain, regulasi, arsitektur keamanan, dan model bisnis **SelarasNADI** untuk **Tech League GDGoC IPB 2026**. Seluruh referensi akademik dalam [references.bib](./references.bib) telah dibaca pada tingkat abstrak dan lolos gerbang verifikasi otomatis lintas CrossRef, DataCite, OpenAlex, dan Retraction Watch (`22/22 verified`, `0 mismatch`, `0 retracted` — lihat [citation-gate.json](./citation-gate.json)).

---

## 1. Validasi Regulasi & Konteks Pasar CPO Indonesia (2023–2027)

### A. Kerangka Hukum Terverifikasi
| Regulasi / Ketentuan | Status | Substansi Kunci yang Diimplementasikan di SelarasNADI |
| --- | --- | --- |
| **PP 45/2026** (ubah PP 24/2026) & **Permendag 36–38/2026** (fokus CPO: **Permendag 37/2026**, ubah Permendag 16/2026) | **Terverifikasi Penuh** (berlaku penuh **1 Jan 2027**, uji coba gratis Rp0 pada 15–31 Des 2026) | Menetapkan **PT Danantara Sumberdaya Indonesia (Persero) / PT DSI** dan **Portal NADI (`nadi.dsi.id`)** sebagai *single gateway* verifikasi kontrak & PEB sebelum diteruskan ke CEISA Bea Cukai dan INSW. Paket turunan mencakup batu bara (Permendag 36/2026), kelapa sawit (Permendag 37/2026), dan paduan besi/*ferroalloy* (Permendag 38/2026). |
| **Tarif Layanan Portal NADI (PT DSI)** | **Terverifikasi Penuh** | **Contract Fee = Rp2.500.000** per unggah/validasi kontrak + **Variable Fee = 0,50% x FOB PEB** (minimum **Rp10.000/PEB**). Seluruh parameter disimpan dinamis pada tabel `policy_rules`. |
| **DHE SDA:** Rantai lengkap **PP 36/2023 -> PP 8/2025 -> PP 2/2026 -> PP 21/2026 -> PP 44/2026** (efektif **1 Des 2026**) | **Dimutakhirkan hingga PP 44/2026** | Ambang PPE `>= USD 250.000` memicu kewajiban penempatan nonmigas 100% selama 12 bulan di Rekening Khusus (Reksus) **bank Himbara** (PP 8/2025 & PP 2/2026; PP 21/2026 menambahkan pengecualian Pasal 18A sektor tambang tertentu). Meski **PP 44/2026** melonggarkan konversi ke Rupiah di Himbara hingga **100%** (plus 4 pos penggunaan valas bermeterai), menembus USD 250.000 tetap menciptakan **Compliance & Treasury Cliff**: *FX conversion spread*/hilangnya *natural USD hedge*, administrasi bermeterai & pelaporan BI/OJK, serta risiko sanksi **Penangguhan Pelayanan Ekspor** oleh Bea Cukai. |
| **Laporan Surveyor (LS) & DMO** | **Terverifikasi** (*Roadmap* Fase 1) | Permendag 37/2026 menegaskan kewajiban **DMO** tetap berlaku sebagai basis hak ekspor, dan **Laporan Surveyor (LS)** menjadi dokumen wajib pada PPE kelapa sawit mulai **1 Maret 2027**. |
| **UU PDP (UU No. 27/2022)** & **UU Rahasia Dagang (UU No. 30/2000)** | **Presisi Hukum Ganda** | Pasal 1 UU PDP melindungi **data pribadi orang perseorangan** (PIC/direktur/penandatangan di kontrak), **Pasal 10** mewajibkan peninjauan manusia (*human oversight* -> **2-Gate HITL**), dan **Pasal 56** mengatur transfer data lintas batas ke server LLM luar negeri (-> **Privacy Masker**). Sementara rahasia komersial & klausul badan hukum (PT) dilindungi **UU No. 30/2000 tentang Rahasia Dagang** dan kontrol **MITRE ATLAS AML.T0057**. |

### B. Data Pasar CPO Resmi (GAPKI & BPS) & Bukti Segmen *Flexibag*
- **Full Year 2025 (GAPKI):** Produksi CPO+PKO **56,55 juta ton** (CPO 51,66 juta ton); volume ekspor **32,34 juta ton** (+9,51% YoY); nilai ekspor **USD 35,87 miliar (~Rp590 triliun, +29,23% YoY)**; harga rata-rata CIF Rotterdam **USD 1.221/ton**.
- **2026 Berjalan (BPS & GAPKI):** Jan–Feb 2026 (BPS) **4,54 juta ton / USD 4,69 miliar**; Jan–Sep 2026 (GAPKI) **27,29 juta ton**, harga rata-rata **USD 1.144/ton**. Simulasi awal GAPKI memperkirakan tambahan beban variabel 0,5% DSI berpotensi menekan harga **TBS petani sekitar Rp18/kg**.
- **Pembuktian Matematis Segmen Eksportir Menengah (*Flexibag*):**
  - 1 kontainer 20ft *flexibag* = **20–24 MT** (titik tengah **22 MT**). Pada harga **USD 1.144/ton** (kurs Rp16.000/USD), FOB 1 kontainer = **`Rp402,69 juta`**.
  - Jika dibuat kontrak terpisah (1 kontainer/kontrak), biaya tetap PT DSI `Rp2,5 juta` setara **0,62% FOB** (lebih mahal daripada biaya variabel 0,50% itu sendiri).
  - Sebaliknya, jika 10+ kontainer asal digabung ke 1 PEB, nilainya langsung menembus **USD 250.000** (*DHE Cliff*). Di pelabuhan utama (**Belawan & Dumai**), keterlambatan pengapalan juga memicu denda *demurrage/detention* **USD 35–55/kontainer/hari** dan risiko oksidasi/kenaikan kadar **FFA** di atas standar **FOSFA/PORAM** yang berujung klaim mutu & *short payment*.

---

## 2. Landasan Ilmiah (22 Paper *Peer-Reviewed* Terverifikasi — `22/22 PASS`)

Seluruh 22 rujukan pada [references.bib](./references.bib) dipetakan langsung ke 5 komponen inti SelarasNADI:

### A. Optimasi MILP Konsolidasi Pengiriman & Biaya Bertingkat
1. **Hanbazazah et al. (2019)**, *European Journal of Operational Research* (Q1) — [10.1016/j.ejor.2018.12.043](https://doi.org/10.1016/j.ejor.2018.12.043): Formulasi MIP untuk konsolidasi muatan ke kontainer penuh dengan pengiriman dapat dipartisi, *delivery time windows*, dan fungsi biaya bertingkat (*piecewise transportation costs*) — padanan matematis langsung `batch_optimizer.py` & *MILP Safe Split*.
2. **Archetti, Peirano, & Speranza (2022)**, *European Journal of Operational Research* (Q1) — [10.1016/j.ejor.2021.07.031](https://doi.org/10.1016/j.ejor.2021.07.031): Survei optimasi *Operations Research* untuk transportasi angkutan multimoda internasional.
3. **Song (2021)**, *Logistics* — [10.3390/logistics5020041](https://doi.org/10.3390/logistics5020041): Memetakan fragmentasi ekstrem pada rantai pasok kontainer sebagai akar inefisiensi dan menekankan digitalisasi proses lintas segmen (`Batch ID` ujung-ke-ujung).

### B. Deteksi Anomali Keuangan, *Isolation Forest*, & Audit Pasca-Kirim
4. **Liu, Ting, & Zhou (2008)**, *IEEE ICDM* (CORE A*) — [10.1109/icdm.2008.17](https://doi.org/10.1109/icdm.2008.17): Memperkenalkan **Isolation Forest** dengan kompleksitas linear, memori rendah, dan mampu bekerja tanpa label anomali pada data latih — cocok bagi eksportir menengah.
5. **Hilal, Gadsden, & Yawney (2022)**, *Expert Systems with Applications* (Q1) — [10.1016/j.eswa.2021.116429](https://doi.org/10.1016/j.eswa.2021.116429): Tinjauan deteksi anomali kecurangan finansial & komoditas yang menyoroti keunggulan metode *unsupervised/semi-supervised*.
6. **Paoletti et al. (2025)**, *ACM SIGKDD* (CORE A*) — [10.1145/3711896.3737244](https://doi.org/10.1145/3711896.3737244): Studi produksi pada >2 miliar transaksi bank (Intesa Sanpaolo): penggabungan deteksi anomali *unsupervised ML* di atas aturan statis meningkatkan presisi & recall **6x lipat** dan menangkap 200+ kasus yang lolos dari aturan kaku.
7. **Zhang & Duan (2025)**, *Frontiers in Applied Math & Statistics* — [10.3389/fams.2025.1628652](https://doi.org/10.3389/fams.2025.1628652): Kerangka *self-supervised learning* (HFSL, F1 = 0,820) untuk *roadmap* upgrade model ML setelah data historis perusahaan terkumpul.

### C. *Agentic AI*, *Tool Calling*, Kalibrasi Keyakinan, & *Refusal / Abstention*
8. **Yao et al. (2022/2023)**, *ICLR / arXiv:2210.03629* (CORE A*) — [10.48550/arXiv.2210.03629](https://doi.org/10.48550/arXiv.2210.03629): **ReAct** membuktikan penyilangan *reasoning traces* dan *external tool actions* menekan halusinasi serta meningkatkan keterbacaan manusia (*Live Agent Trace*).
9. **Schick et al. (2023)**, *NeurIPS* (CORE A*) — [10.52202/075280-2997](https://doi.org/10.52202/075280-2997): **Toolformer** membuktikan LLM lemah pada aritmetika dasar sehingga kalkulasi wajib didelegasikan ke API deterministik (*LLM Never Computes Money*).
10. **Geng et al. (2024)**, *NAACL-HLT* — [10.18653/v1/2024.naacl-long.366](https://doi.org/10.18653/v1/2024.naacl-long.366): Survei estimasi & kalibrasi *confidence* LLM untuk mitigasi risiko kesalahan faktual.
11. **Wen et al. (2025)**, *TACL* (Q1) — [10.1162/tacl_a_00754](https://doi.org/10.1162/tacl_a_00754): *"Know Your Limits"* memformalkan **abstention / refusal** sebagai pilar utama keselamatan AI — memvalidasi status resmi `NEED_MANUAL_REVIEW` saat *confidence* `< 0,70`.

### D. Keamanan & Privasi *Agentic AI* (*Indirect Prompt Injection*, *PII*, & *TRiSM*)
12. **Greshake et al. (2023)**, *ACM AISec* — [10.1145/3605764.3623985](https://doi.org/10.1145/3605764.3623985): Memaparkan bahaya *Indirect Prompt Injection* (IPI) dari konten eksternal yang diproses LLM (dimodelkan pada catatan *invoice* `SCN-03`).
13. **Zhan et al. (2024)**, *Findings of ACL* — [10.18653/v1/2024.findings-acl.624](https://doi.org/10.18653/v1/2024.findings-acl.624): *InjecAgent* menemukan agen ReAct GPT-4 rentan terhadap IPI pada **24% kasus**.
14. **Zhan et al. (2025)**, *Findings of NAACL* — [10.18653/v1/2025.findings-naacl.395](https://doi.org/10.18653/v1/2025.findings-naacl.395): Serangan adaptif menembus **seluruh 8 pertahanan teks IPI (>50% ASR)** — membuktikan mengapa pertahanan utama SelarasNADI harus bersifat **struktural (*fail-closed*)**: LLM tidak diberi tool persetujuan Gate 1/2 dan seluruh komit dikunci RBAC + 2-Gate HITL.
15. **Yan et al. (2024)**, *IEEE ICMC* — [10.1109/icmc60390.2024.00008](https://doi.org/10.1109/icmc60390.2024.00008): Survei kebocoran privasi & mekanisme perlindungan data LLM (*Zero-Raw-Contract Privacy Masker*).
16. **Raza et al. (2026)**, *AI Open / Elsevier* — [10.1016/j.aiopen.2026.02.006](https://doi.org/10.1016/j.aiopen.2026.02.006) & **Wang et al. (2025)**, *IEEE COMST* — [10.1109/comst.2025.3576176](https://doi.org/10.1109/comst.2025.3576176): Kerangka **TRiSM for Agentic AI** (*Explainability, Security, Privacy, Encryption, Lifecycle Governance*).

### E. Ekonomi Ekspor Sawit Indonesia, Kinerja Logistik, & Retensi DHE SDA
17. **Suroso (2022)**, *Economies* (IPB University) — [10.3390/economies10100261](https://doi.org/10.3390/economies10100261): Membuktikan dua indikator *Logistics Performance Index* paling kritis bagi ekspor sawit Indonesia adalah ***timeliness*** dan ***tracking and tracing***.
18. **Sipayung & Elisabeth (2023)**, *Economics and Finance in Indonesia* — [10.47291/efi.2023.08](https://doi.org/10.47291/efi.2023.08): Biaya kepatuhan *Export-Related Measures* pada CPO Indonesia relatif tinggi (~38,36%), sehingga penguatan kapasitas kepatuhan eksportir sangat dibutuhkan.
19. **Dermoredjo et al. (2025)**, *Journal of Agriculture and Food Research* (Q1) — [10.1016/j.jafr.2025.102064](https://doi.org/10.1016/j.jafr.2025.102064): Adopsi teknologi & investasi pada rantai pasok sawit Indonesia berpotensi meningkatkan neraca perdagangan hingga **USD 3,2 miliar** (simulasi GTAP).
20. **Panggabean et al. (2025)**, *Economies* — [10.3390/economies13060180](https://doi.org/10.3390/economies13060180): Dampak repatriasi DHE terhadap volatilitas kurs bersifat *time-varying*, menjelaskan dinamika revisi PP DHE yang cepat dan pentingnya tabel dinamis `policy_rules`.
21. **Siringoringo & Sadiawati (2026)**, *AL-MANHAJ* — [10.37680/almanhaj.v8i1.9728](https://doi.org/10.37680/almanhaj.v8i1.9728): Simulasi sektor komoditas (PP 8/2025, sebelum relaksasi PP 44/2026) menunjukkan retensi DHE ketat menciptakan asimetri beban yang menggerus margin **9%–27%** dan jauh lebih menekan perusahaan skala menengah dibanding konglomerasi besar.

---

## 3. Validasi Bisnis, Peta Kompetitor, & Simulasi ROI Deterministik

### A. Posisi Unik vs Solusi Eksisting
- **Portal NADI (`nadi.dsi.id`) + CEISA/INSW:** Infrastruktur wajib verifikasi PDF->CEISA (bukan kompetitor). Tidak menyediakan optimasi MILP pra-kirim, simulasi *DHE Cliff*, maupun rekonsiliasi bank 3-arah internal.
- **Enterprise CTRM (SAP Commodity Mgmt, ION Openlink, Eka, Enuit):** Lisensi & jasa SI mahal (implementasi 4–18+ bulan), ditujukan bagi konglomerasi raksasa, dan tidak *out-of-the-box* untuk tarif PT DSI 2027 & DHE PP 44/2026.
- **ERP Akuntansi Lokal (Accurate, Mekari Jurnal, Odoo, HashMicro):** Terjangkau untuk pembukuan umum (`Rp300rb–Rp5jt/bln`), namun buta terhadap optimasi konsolidasi *flexibag*, kontrak FOSFA/PORAM (FFA/CoA/CoW), dan *DHE USD 250k cliff*.
- **SelarasNADI:** *Compliance companion* khusus eksportir CPO menengah (SAM awal ~50–250 eksportir aktif CPO/turunan; SOM Tahun 1: 5–15 eksportir koridor Belawan–Dumai; ekspansi Fase 1 ke batu bara & *ferroalloy*).

### B. Model *Unit Economics* & ROI Konservatif (Simulasi Berbasis Data Riil)
Profil simulasi eksportir menengah: **24 PO/bulan** @ 2 kontainer *flexibag* (44 MT/PO @ USD 1.144/ton = `USD 50.336` / `Rp805,38 juta` per PO; total ~12.672 MT/tahun):
- **Harga Langganan SaaS (*Mid-Market*):** `Rp7.500.000/bulan` (titik impas cukup menghemat **3 kontrak PT DSI/bulan** -> balik modal di **Bulan ke-1**).
- **Skenario Konservatif (50% PO bisa dikonsolidasi -> hemat 8 kontrak/bulan = `Rp20 juta/bln`):** Manfaat bersih **+Rp12,5 juta/bulan** (**ROI 166,7%**), meningkat menjadi **ROI 269,1%** jika ditambah pencegahan 1 insiden *demurrage* (8 kontainer x 3 hari @ USD 40/hari = `Rp15,36 juta`) setiap 2 bulan.
- **Estimasi Gross Margin SaaS:** **~88,7%** (estimasi COGS cloud + token LLM ter-masking ~`Rp850rb/tenant/bulan`).

---

## 4. Transparansi Keterbatasan MVP & Mitigasi *Red-Team*
1. **Data Sintetis & ML Baseline:** Seluruh data uji 100% sintetis; `LogisticRegression` (Bernoulli DGP) dan `IsolationForest` dilatih *in-memory* untuk demonstrasi arsitektur dan dirancang untuk *retraining* pada data historis 12–24 bulan saat pilot produksi.
2. **Guardrail Berlapis:** `guardrails.py` memindai pola injeksi Bahasa Inggris & Bahasa Indonesia (`17/17 pytest passed`), namun pertahanan utamanya bersifat **struktural (*fail-closed*)** karena LLM tidak memiliki tool persetujuan Gate 1/2.
3. **Autentikasi Demo & Integrasi Hari ke-1:** Header `X-Actor-Role` khusus demo tanpa *login wall* (diganti SSO/OIDC JWT + `organization_id` di produksi). Untuk produksi tanpa API privat pemerintah/bank, adopsi Hari ke-1 memakai impor CSV/MT940 -> ekspor PDF Dossier siap unggah Portal NADI + *webhook* anti-SSRF ke ERP, dengan dukungan *self-hosting* via Docker non-root di VPC eksportir.
