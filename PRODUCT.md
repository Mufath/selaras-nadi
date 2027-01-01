# PRODUCT.md - SelarasNADI

Dokumen ringkas ini menjelaskan **untuk siapa SelarasNADI dibuat**, **masalah apa yang diselesaikan**, **bahasa apa yang dipakai di layar**, dan **batasan jujur MVP**. Dokumen ini terpisah dari [DESIGN.md](./DESIGN.md) yang khusus mengatur tampilan visual.

---

## 1. Tujuan & Pengguna Utama

**Satu kalimat penjelasan:**
SelarasNADI membantu perusahaan eksportir minyak sawit (CPO) menggabungkan pesanan ekspor secara aman sebelum dikirim dan mencocokkan uang masuk bank sesudah dikirim, dengan bantuan AI yang menjaga privasi kontrak dan selalu meminta persetujuan manusia.

**Kenapa masalah ini penting:**
Mulai **1 Januari 2027**, setiap kontrak ekspor sawit wajib lewat Portal NADI (PT DSI) dengan biaya tetap **Rp2,5 juta per kontrak + 0,50% nilai kiriman** (min. Rp10.000/PEB), serta ketentuan **DHE SDA** (PP 36/2023 jo. PP 8/2025–PP 44/2026) jika satu dokumen ekspor mencapai **USD 250.000** (~Rp4 miliar). Meski PP 44/2026 (berlaku 1 Des 2026) melonggarkan konversi ke Rupiah di bank Himbara hingga 100%, menembus ambang USD 250.000 tetap memicu **Compliance & Treasury Cliff** (kewajiban Reksus Himbara 12 bulan, *FX conversion spread*/hilangnya *natural USD hedge*, administrasi bermeterai, serta risiko sanksi penangguhan ekspor Bea Cukai). Bagi eksportir menengah jalur kontainer (*flexibag*), biaya tetap dan selisih pembayaran bank langsung memakan margin usaha.

**Dua peran pengguna:**
1. **Manajer Komersial (`2. Cek Sebelum Kirim / Gate 1`):** Memutuskan pesanan mana yang layak digabung menjadi satu kontrak, mana yang harus dipisah agar tidak melewati batas tahan dana DHE atau jadwal kapal mepet, dan mengunduh PDF ringkasan resmi.
2. **Tim Keuangan (`3. Cek Uang Masuk / Gate 2`):** Memeriksa kesesuaian uang transfer bank terhadap kontrak, dokumen mutu/berat, dan tagihan akhir, lalu menyetujui, menahan transaksi yang dokumennya kurang, atau membuka klaim kurang bayar.

---

## 2. Alur Kerja Sederhana (Bahasa Sehari-hari)

1. **Ringkasan:** Melihat angka utama dan daftar tugas yang menunggu keputusan.
2. **1. Pesanan & AI:** Memilih contoh pesanan atau menambah pesanan baru, lalu menjalankan AI untuk menghitung dan memeriksa dokumen.
3. **2. Cek Sebelum Kirim (Gate 1):** Manajer Komersial menyetujui, menolak, atau memecah otomatis batch agar aman dari batas tahan dana.
4. **3. Cek Uang Masuk (Gate 2):** Tim Keuangan memeriksa selisih pembayaran dan dokumen yang belum lengkap.
5. **4. Audit & Privasi:** Memeriksa keaslian riwayat keputusan (SHA-256), melihat data sensitif yang disamarkan sebelum ke AI, dan melihat aturan tarif aktif.

---

## 3. Kamus Bahasa di Layar

Agar mudah dipahami oleh tim bisnis, juri, dan pengunjung umum, utamakan istilah sehari-hari berikut di antarmuka:

| Istilah Teknis / Regulasi | Padanan Mudah di Layar |
| --- | --- |
| `PEB / FOB` | Nilai Kiriman |
| `DHE Cliff (USD 250k)` | Batas Tahan Dana (USD 250.000 / ~Rp4 Miliar) |
| `Gate 1` | Cek Sebelum Kirim (Manajer Komersial) |
| `Gate 2` | Cek Uang Masuk (Tim Keuangan) |
| `Refusal (< 70%)` | Dokumen Kurang, Perlu Cek Manual |
| `Deterministic Fallback` | Mode Cadangan Lokal Otomatis |
| `Zero-Raw-Contract Masking` | Identitas Pembeli & NPWP Disamarkan |
| `BFLA 403` | Peran Tidak Sesuai (Diblokir Server) |

*Aturan copy:* hindari menampilkan nama file kode (`orchestrator.py`), nama variabel `.env`, atau istilah developer lain di halaman utama bisnis. Detail teknis cukup ditampilkan di laci **Trace & Privasi AI** dan tab **4. Audit & Privasi**.

---

## 4. Kejujuran & Batasan MVP

- **100% Data Sintetis:** Seluruh nama pembeli, NPWP, nomor kontrak, dan mutasi bank adalah data simulasi. Tidak terhubung ke Portal NADI asli, Bea Cukai, atau bank mana pun.
- **Model ML Baseline Simulasi:** Prediksi risiko keterlambatan (`LogisticRegression`) dan deteksi anomali kurang bayar (`IsolationForest`) dilatih di memori menggunakan data sintetis simulasi untuk menunjukkan alur kerja; untuk produksi nyata perlu pelatihan ulang menggunakan data historis perusahaan.
- **Mode AI Ganda:** Jika kunci API Gemini tersedia, orkestrator menggunakan *Gemini Function Calling* dengan batas waktu (*timeout*) dan *retry* terbatas. Jika tidak tersedia atau sedang lambat, sistem otomatis berpindah ke mode cadangan lokal deterministik.
- **Guardrail Berlapis Awal:** Penyaringan kalimat jebakan (*prompt injection*) menggunakan pola regex sebagai lapis pertama, didukung daftar alat terbatas (*allowlist*) tanpa izin menyetujui Gate 1 atau Gate 2, serta pemisahan peran di server.
- **Bukan Alat Penghindaran Aturan:** Fitur pemecahan otomatis (MILP) dimaksudkan untuk menjaga arus kas saat menggabungkan pesanan berbeda, bukan untuk memecah satu kontrak secara buatan (*artificial splitting* tetap diberi peringatan oleh `compliance_guard.py`).
- **Akses Demo Tanpa Login:** Perpindahan peran demo dilakukan lewat pemilih peran (`X-Actor-Role`) untuk memudahkan pengujian juri; deployment produksi wajib memakai autentikasi penuh (SSO/OAuth + sesi server) dan pemisahan `organization_id` per perusahaan.
