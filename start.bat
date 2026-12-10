@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Halaman unduhan akan dibuka.
  echo Pasang versi LTS terbaru, lalu jalankan file ini lagi.
  start "" https://nodejs.org/
  pause
  exit /b
)
if not exist node_modules (
  echo Menyiapkan website untuk pertama kali, tunggu sebentar...
  call npm install
)
if not exist .env (
  echo ADMIN_EMAIL=admin@salut.local> .env
  echo ADMIN_PASSWORD=GantiSaya123>> .env
)
echo.
echo Website berjalan di http://localhost:3000
echo Dashboard admin: http://localhost:3000/admin
echo Email: admin@salut.local   Kata sandi: GantiSaya123  (segera ganti setelah masuk)
echo Tutup jendela ini untuk menghentikan website.
echo.
start "" http://localhost:3000
node server\index.js
pause
