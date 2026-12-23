# Panduan Kolaborasi Git & Merge | SelarasNADI

Semua anggota tim (**Mufath, Afriza, Adel, Drupadi**) bekerja di **satu repositori tunggal** (`https://github.com/Mufath/selaras-nadi`) menggunakan sistem **Branch + Pull Request (PR)** agar hasil pekerjaan tidak pernah terpisah-pisah dan tidak saling menimpa.

---

## 1. Persiapan Awal (Cukup 1 Kali per Laptop)

Pastikan Mufath sudah mengundang akun GitHub kalian di `Settings -> Collaborators` (dan kalian sudah klik **Accept Invitation** di email/notifikasi GitHub).

```powershell
# 1. Clone repo utama Mufath
git clone https://github.com/Mufath/selaras-nadi.git
cd selaras-nadi

# 2. Setup environment Python backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m pytest -v
```

*(Jika belum diundang sebagai Collaborator, kalian tetap bisa berkontribusi lewat **Fork** di GitHub lalu buka Pull Request ke `Mufath/selaras-nadi`.)*

---

## 2. Alur Kerja Harian (Wajib Ikuti Biar Tidak Bentrok!)

**ATURAN EMAS: Jangan pernah langsung coding & push ke branch `main`!** Selalu buat branch fitur sendiri:

```powershell
# 1. Sebelum mulai ngoding, selalu ambil update terbaru dari main
git checkout main
git pull origin main

# 2. Buat branch baru sesuai nama & fitur kamu
# Contoh Afriza:
git checkout -b feat/afriza-supabase-deploy
# Contoh Adel:
git checkout -b feat/adel-ml-tuning
# Contoh Mufath:
git checkout -b feat/mufath-frontend-gate1
```

Setelah selesai mengerjakan perubahan:

```powershell
# 3. Jalankan tes dulu sebelum commit
cd backend
.\.venv\Scripts\python.exe -m pytest -v
cd ..

# 4. Cek file yang berubah (pastikan TIDAK ada .env, .venv, atau *.db)
git status

# 5. Commit dengan format Conventional Commits (tanpa em-dash)
git add .
git commit -m "feat(ml): tune IsolationForest contamination threshold with Adel"

# 6. Push branch kamu ke GitHub (BUKAN ke main!)
git push -u origin feat/afriza-supabase-deploy
```

---

## 3. Cara Menggabungkan ke `main` (Pull Request)

1. Buka `https://github.com/Mufath/selaras-nadi` -> akan muncul tombol hijau **"Compare & pull request"** -> klik.
2. Pastikan target merge adalah `base: main` <- `compare: feat/<nama>-<fitur>`.
3. Isi template PR (ringkasan perubahan & centang verifikasi) -> klik **Create pull request**.
4. Tunggu **Backend CI** di bawah PR berubah **centang hijau** (otomatis menjalankan `python -m pytest -v`).
5. Mufath / Afriza me-review singkat -> klik **Squash and merge** -> hapus branch lama.
6. Di laptop masing-masing, tarik ulang `main` agar semua orang punya versi terbaru yang sama:
   ```powershell
   git checkout main
   git pull origin main
   ```

---

## 4. Kalau Terjadi Merge Conflict (Tenang, Gampang!)

Karena pembagian file di `docs/TEAM_SPLIT.md` sudah dipisah per folder (`frontend/` + `agent/` vs `engines/` + `services/`), konflik sangat jarang terjadi. Jika suatu saat muncul konflik saat PR:
```powershell
git checkout feat/<branch-kamu>
git fetch origin
git merge origin/main
# Selesaikan bagian yang ditandai <<<<<<< di VS Code, lalu:
git add .
git commit -m "chore: resolve merge conflict with main"
git push
```
