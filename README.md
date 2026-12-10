# Website SALUT Kota Semarang Hebat

Website, backend, database, dashboard admin, dan chatbot Tanya SALUT KOSEM dalam satu aplikasi Node.js.

## Buka di laptop (paling mudah)

1. Pasang Node.js versi LTS dari nodejs.org (sekali saja).
2. Ekstrak zip ini.
3. **Windows**: klik dua kali `start.bat`. **Mac**: klik dua kali `start.command` (kalau diblokir, klik kanan lalu Open).

Browser terbuka sendiri ke `http://localhost:3000`. Admin: `/admin`, email `admin@salut.local`, kata sandi awal `GantiSaya123` (ganti setelah masuk). Website hanya bisa dibuka selama jendela itu terbuka; agar bisa dibuka orang lain lewat internet, lihat bagian "Pasang di internet".

## Menjalankan manual

Butuh Node.js 22.13 atau lebih baru.

```bash
npm install
cp .env.example .env      # lalu isi ADMIN_EMAIL dan ADMIN_PASSWORD
npm start
```

Buka `http://localhost:3000`. Dashboard admin ada di `/admin`.
Saat pertama kali jalan, akun Super Admin dibuat otomatis dari `ADMIN_EMAIL` dan `ADMIN_PASSWORD`.
Kalau `ADMIN_PASSWORD` dikosongkan, kata sandi acak dicetak di terminal satu kali. Ganti segera lewat menu **Backup & akun**.

## Logo dan foto banner

Masuk ke `/admin`, buka **Beranda & logo**, lalu unggah:
- Logo Universitas Terbuka
- Logo SALUT Kota Semarang Hebat
- Foto banner beranda (foto pendidikan asli; tanpa foto, tampil ilustrasi bawaan)

Logo langsung muncul di header dan footer. PNG berlatar transparan paling rapi.

## Chatbot AI

Chatbot selalu mengambil jawaban dari database website (FAQ, biaya, persyaratan, program studi, kalender, layanan, profil, dan sumber tambahan dari admin).

- **Tanpa API key**: chatbot menjawab langsung dari data tersebut. Pertanyaan yang tidak ada datanya dialihkan ke admin, tidak dijawab asal.
- **Dengan API key**: isi `ANTHROPIC_API_KEY` di `.env`, restart server. AI menyusun jawaban natural dari data yang sama dan memahami bahasa sehari-hari serta konteks percakapan. Kunci hanya dibaca server, tidak pernah dikirim ke browser. Kalau layanan AI gangguan, chatbot otomatis kembali ke mode data.

## Peran admin

| Peran | Akses |
|---|---|
| Super Admin | Semua, termasuk pengguna admin, riwayat perubahan, backup |
| Admin Pendaftaran | Data pendaftar, pemeriksaan berkas, persyaratan, ekspor Excel |
| Admin Informasi | Program studi, biaya, kurikulum, kalender, layanan, konten, chatbot |

## Pasang di internet

Aplikasi ini perlu server yang bisa menjalankan Node.js (VPS, atau layanan seperti Railway/Render dengan disk persisten). Hosting cPanel biasa yang hanya mendukung PHP tidak bisa menjalankannya, kecuali ada fitur "Setup Node.js App" dengan Node 22+.

Untuk produksi, taruh di belakang HTTPS (Nginx/Caddy) dan isi di `.env`:
```
NODE_ENV=production
COOKIE_SECURE=1
TRUST_PROXY=1
BASE_URL=https://alamat-website-anda.id
```

Jalankan terus-menerus dengan `pm2 start server/index.js --name salut`.
Layout di HP, tablet, dan komputer sama-sama responsif.

## Data dan backup

Semua data ada di folder `data/`:
- `data/salut.db` database
- `data/uploads/private` berkas KTP, ijazah, transkrip, dan PDF referensi chatbot. Tidak pernah disajikan publik; hanya admin berwenang dan pemilik berkas yang bisa membuka lewat login.
- `data/uploads/public` logo, banner, dokumen kurikulum, berkas unduhan
- `data/backups` salinan database otomatis harian (14 terakhir)

Cadangkan seluruh folder `data/` secara berkala. Unduhan backup manual ada di menu **Backup & akun**.

## Yang perlu diisi atau diverifikasi admin

- **Kalender akademik**: belum diisi, karena jadwal resmi UT belum bisa dibaca otomatis. Isi lewat menu Kalender akademik, atau unggah PDF resminya di Tautan & kalender PDF.
- **Fakultas pada program studi**: daftar nama S1 berasal dari Pedoman Penyelenggaraan UT 2026/2027, tetapi dokumen itu tidak memetakan prodi ke fakultas. Pemetaan awal perlu dicek; program bertanda "Perlu ditinjau" di dashboard.
- **Program Diploma, S2, S3, dan PPG** belum ada namanya di data awal. Tambahkan manual atau lewat sinkronisasi.
- **Biaya**: nominal sesuai yang Kakak berikan. Verifikasi dengan ketentuan resmi UT sebelum dipublikasikan.
- **Sinkronisasi**: atur alamat sumber di menu Sinkronisasi UT. Sistem hanya menambah program baru dan menandai yang hilang, tidak menghapus data. Parser membaca halaman web, PDF, atau JSON dengan format `{"faculties":[{"code","name","programs":[{"level","name"}]}]}`.
- **Kurikulum**: daftar mata kuliah diisi lewat Katalog kurikulum (ada impor banyak baris), atau tautkan/unggah PDF katalog resmi.
