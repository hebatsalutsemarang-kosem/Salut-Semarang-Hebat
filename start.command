#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang. Halaman unduhan akan dibuka."
  echo "Pasang versi LTS terbaru, lalu jalankan file ini lagi."
  (open https://nodejs.org/ || xdg-open https://nodejs.org/) 2>/dev/null
  read -p "Tekan Enter untuk menutup"; exit 1
fi
[ -d node_modules ] || { echo "Menyiapkan website untuk pertama kali..."; npm install; }
[ -f .env ] || printf 'ADMIN_EMAIL=admin@salut.local\nADMIN_PASSWORD=GantiSaya123\n' > .env
echo
echo "Website: http://localhost:3000   Admin: http://localhost:3000/admin"
echo "Email: admin@salut.local   Kata sandi: GantiSaya123 (segera ganti setelah masuk)"
(sleep 2; open http://localhost:3000 || xdg-open http://localhost:3000) 2>/dev/null &
node server/index.js
