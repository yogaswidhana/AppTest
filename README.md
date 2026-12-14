# SIPB — Sistem Informasi Pengajuan & Penilaian Bantuan Pendidikan Sekolah

Aplikasi web full-stack (**Next.js**, **Node.js + Express**, dan **MySQL**) untuk mengotomasi alur pengajuan, verifikasi dokumen SKTM, pemeringkatan awal berbasis bobot, hingga pencatatan survei rumah dan penetapan kelayakan program bantuan biaya pendidikan sekolah berskala **1.000+ siswa**.

---

## 1. Pemahaman terhadap Permasalahan

Sekolah dengan lebih dari 1.000 siswa menghadapi kendala operasional pada proses pengajuan bantuan pendidikan manual:
1. **Beban input & duplikasi data**: Operator sekolah harus menyalin data berkas fisik (SKTM, Kartu Keluarga, data penghasilan) ke Microsoft Excel satu per satu. Proses ini memakan waktu lama dan rawan kesalahan ketik (*human error*) serta duplikasi NISN.
2. **Inkonsistensi penilaian asesor**: Penilaian manual tanpa rubrik terstruktur berisiko menghasilkan keputusan yang berbeda antar-asesor untuk profil ekonomi siswa yang mirip.
3. **Bottleneck pra-survei**: Tanpa mekanisme penyaringan dan pemeringkatan awal yang terukur, tim survei rumah kesulitan menentukan prioritas kunjungan dari ratusan/ribuan pendaftar.
4. **Minimnya jejak audit (*audit trail*)**: Sulit melacak siapa yang memverifikasi dokumen, mengubah status, atau menetapkan kelayakan akhir siswa.

---

## 2. Pendekatan Penyelesaian Masalah

Aplikasi **SIPB Sekolah** mendigitalisasi seluruh 6 tahapan bisnis sekolah ke dalam platform berbasis peran (*Role-Based Access Control*):

1. **Portal Pengajuan Mandiri Siswa & Impor CSV Operator**:
   - Siswa dapat mendaftar/login dan mengisi data sosial-ekonomi beserta lampiran dokumen simulasi (SKTM, Kartu Keluarga), sekaligus memantau progres status secara *real-time*.
   - Operator dapat mengimpor data rekap dari Excel (`.csv`) secara massal dengan validasi skema otomatis, deteksi duplikat NISN per tahun ajaran, dan laporan baris yang bermasalah.
2. **Antrean Verifikasi Terpusat (Operator)**:
   - Operator memeriksa kelengkapan data dan status dokumen pendukung, lalu menandai `TERVERIFIKASI` atau mengembalikan ke siswa dengan status `PERLU_PERBAIKAN` beserta catatan revisi.
3. **Mesin Skoring Awal Otomatis & Transparan (Rule-Based Weighted Scoring)**:
   - Setiap pengajuan yang masuk langsung dihitung skor awalnya (skala **0–100**) secara deterministik berdasarkan 5 kriteria berbobot default:
     - **Penghasilan Orang Tua / Bulan** (35%)
     - **Kepemilikan SKTM & KIP/DTKS** (25%)
     - **Jumlah Tanggungan Keluarga** (15%)
     - **Kondisi Tempat Tinggal & Daya Listrik** (15%)
     - **Nilai Rapor & Presensi Kehadiran** (10%)
   - Sistem mengeluarkan rincian poin per kriteria (*score breakdown*) dan rekomendasi awal (`PRIORITAS_TINGGI`, `DIPERTIMBANGKAN`, `TIDAK_MEMENUHI`), sehingga asesor melihat alasan objektif di balik setiap peringkat.
4. **Seleksi & Rekomendasi Massal Pra-Survei (Asesor)**:
   - Asesor dapat menyaring 1.000+ data berdasarkan skor tertinggi, status SKTM, maupun kategori rekomendasi, lalu merekomendasikan siswa secara satuan atau massal (*bulk recommend*) ke tahap survei rumah.
5. **Pencatatan Survei Rumah & Keputusan Akhir (Kepala Sekolah)**:
   - Hasil survei lapangan (kesesuaian fakta rumah dan skor survei 0–100) digabungkan dengan skor awal (`50% skor awal + 50% skor survei`), kemudian Kepala Sekolah menetapkan keputusan akhir (`LAYAK` atau `TIDAK_LAYAK`).
   - Seluruh perubahan status tercatat otomatis di tabel `audit_logs`.

---

## 3. Asumsi dan Keputusan Teknis beserta Alasannya

| Aspek | Keputusan Teknis | Alasan |
| :--- | :--- | :--- |
| **Frontend** | Next.js (App Router, TypeScript, Tailwind CSS) | Sesuai permintaan stack; komponen terstruktur, cepat dikembangkan, dan mendukung *rendering* interaktif untuk filter/paginasi 1.000+ data. |
| **Backend** | Node.js + Express + TypeScript (`mysql2/promise`, `zod`, `jsonwebtoken`) | Memisahkan layanan API secara bersih dari frontend, validasi skema ketat (`zod`), serta query SQL terparameterisasi yang cepat untuk operasi *bulk insert* & paginasi server-side. |
| **Database** | MySQL / MariaDB (`InnoDB`) dengan indeks pada `status`, `initial_score`, `nisn` | Relasional, mendukung transaksi ACID (penting saat hitung ulang bobot atau rekomendasi massal), serta terindeks untuk pencarian ribuan baris. |
| **Simulasi Dokumen** | Metadata dokumen + lampiran simulasi lokal (`application_documents`) | Sesuai *Technical Guidelines*, verifikasi dokumen eksternal (seperti API Kelurahan/Dukcapil) tidak diperlukan dan dapat disimulasikan secara internal. |
| **Data Demonstrasi** | Generator deterministik **1.050 pengajuan sintetis siswa** | Menguji skenario nyata sekolah > 1.000 siswa, membuktikan paginasi server-side, pencarian, serta distribusi status dari pengajuan baru hingga layak. |
| **Autentikasi Demo** | JWT Bearer Token + tombol *One-Click Demo Login* | Mempermudah evaluator/penguji berpindah antar peran (`SISWA`, `OPERATOR`, `ASESOR`, `KEPALA_SEKOLAH`) tanpa hambatan. |
| **Kompatibilitas exFAT Windows** | Preload `frontend/patch-exfat.cjs` | Pada drive Windows berformat **exFAT**, Node.js `fs.readlink` mengembalikan `EISDIR` alih-alih `EINVAL` pada file biasa; *patch* kecil ini menormalkannya agar `next build` dan `next start` berjalan mulus di exFAT maupun NTFS. |

---

## 4. Cara Menjalankan Aplikasi

### Prasyarat
- **Node.js** v20+ (diuji pada v24.11.1)
- **MySQL / MariaDB** aktif di `127.0.0.1:3306` (misalnya melalui XAMPP)

### Langkah 1: Konfigurasi & Setup Database + Backend
```bash
cd backend
cp .env.example .env   # Sesuaikan DB_USER / DB_PASSWORD bila perlu (default XAMPP: root tanpa password)
npm install
npm run db:setup       # Membuat database sipb_sekolah dan seluruh tabel
npm run db:seed        # Mengisi 5 akun demo & 1.050 data sintetis siswa
npm run dev            # Berjalan di http://localhost:4000
```

### Langkah 2: Menjalankan Frontend Next.js
Buka terminal baru:
```bash
cd frontend
npm install
npm run dev            # Berjalan di http://localhost:3000
```

### Akun Demo (Password semua akun: `Demo1234!`)
- **Siswa Terdaftar**: `siswa@sekolah.sch.id`
- **Siswa Baru (belum mengajukan)**: `siswa.baru@sekolah.sch.id`
- **Operator Sekolah**: `operator@sekolah.sch.id`
- **Asesor Penilai**: `asesor@sekolah.sch.id`
- **Kepala Sekolah**: `kepsek@sekolah.sch.id`

### Menjalankan Pengujian E2E Playwright
Pastikan backend (`:4000`) dan frontend (`:3000`) sedang berjalan, lalu jalankan dari root repositori:
```bash
npm install
npx playwright install chromium
npm run test:e2e
```

---

## 5. Keterbatasan Solusi dan Potensi Pengembangan

### Keterbatasan Saat Ini
1. **Verifikasi Dokumen Masih Simulasi**: Sistem belum terhubung ke API resmi Dukcapil, DTKS Kemensos, atau tanda tangan elektronik kelurahan untuk memvalidasi keaslian nomor SKTM secara otomatis.
2. **Penyimpanan File Lokal**: Unggahan dokumen disimpan di direktori lokal server (`backend/uploads/`), belum menggunakan *object storage* seperti AWS S3 atau MinIO.
3. **Autentikasi Token di `localStorage`**: Untuk kemudahan demo SPA, JWT disimpan di `localStorage` dan belum memakai *HttpOnly Refresh Cookie* serta reset password via email.
4. **Notifikasi Pasif**: Siswa memantau status melalui portal dashboard dan belum menerima notifikasi otomatis via WhatsApp atau Email ketika status berubah menjadi `PERLU_PERBAIKAN` atau `LAYAK`.

### Potensi Pengembangan Berikutnya
- Integrasi **OCR (Optical Character Recognition)** untuk membaca penghasilan dan nomor SKTM dari PDF/foto secara otomatis saat siswa mengunggah berkas.
- Integrasi **WhatsApp Gateway / Email Notifier** untuk jadwal survei rumah dan pengumuman hasil kelayakan.
- Fitur **Upload Foto & Geotagging GPS** langsung dari perangkat seluler petugas saat melakukan survei rumah di lapangan.
- Dukungan **Multi-Tahun Ajaran & Kuota Anggaran** sehingga sekolah dapat mengatur kuota penerima bantuan berdasarkan pagu dana yang tersedia.
