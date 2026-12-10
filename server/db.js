// Database SQLite (modul bawaan Node 22+) dan data awal
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
const DIRS = {
  data: DATA,
  priv: path.join(DATA, 'uploads', 'private'),
  pub: path.join(DATA, 'uploads', 'public'),
  backup: path.join(DATA, 'backups'),
};
Object.values(DIRS).forEach((d) => fs.mkdirSync(d, { recursive: true }));

const db = new DatabaseSync(path.join(DATA, 'salut.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');

const clean = (p) => p.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
const all = (sql, ...p) => db.prepare(sql).all(...clean(p));
const get = (sql, ...p) => db.prepare(sql).get(...clean(p));
const run = (sql, ...p) => db.prepare(sql).run(...clean(p));

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT,
  password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS faculties(
  id INTEGER PRIMARY KEY, code TEXT, name TEXT NOT NULL UNIQUE, source_url TEXT, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS programs(
  id INTEGER PRIMARY KEY, faculty_id INTEGER REFERENCES faculties(id) ON DELETE SET NULL,
  level TEXT NOT NULL DEFAULT 'S1', name TEXT NOT NULL, description TEXT, source_url TEXT,
  active INTEGER NOT NULL DEFAULT 1, origin TEXT DEFAULT 'manual', review_note TEXT,
  last_seen TEXT, UNIQUE(level,name));
CREATE TABLE IF NOT EXISTS fees(
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL, amount_text TEXT NOT NULL,
  note TEXT, sort INTEGER DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS requirements(
  id INTEGER PRIMARY KEY, track TEXT NOT NULL, label TEXT NOT NULL, description TEXT,
  sort INTEGER DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS requirement_files(
  id INTEGER PRIMARY KEY, track TEXT NOT NULL, title TEXT NOT NULL, stored TEXT NOT NULL,
  original TEXT, visible INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS applications(
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  track TEXT NOT NULL, full_name TEXT, phone TEXT, program_id INTEGER REFERENCES programs(id) ON DELETE SET NULL,
  last_education TEXT, status TEXT NOT NULL DEFAULT 'draft', admin_note TEXT, seen INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, submitted_at TEXT, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS app_docs(
  id INTEGER PRIMARY KEY, application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  requirement_id INTEGER NOT NULL REFERENCES requirements(id) ON DELETE CASCADE,
  original TEXT, stored TEXT, mime TEXT, size INTEGER, status TEXT NOT NULL DEFAULT 'menunggu',
  reason TEXT, uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(application_id, requirement_id));
CREATE TABLE IF NOT EXISTS courses(
  id INTEGER PRIMARY KEY, program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
  code TEXT, name TEXT NOT NULL, sks INTEGER, semester INTEGER);
CREATE TABLE IF NOT EXISTS curriculum_docs(
  id INTEGER PRIMARY KEY, program_id INTEGER REFERENCES programs(id) ON DELETE CASCADE,
  title TEXT NOT NULL, stored TEXT, url TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS events(
  id INTEGER PRIMARY KEY, academic_year TEXT NOT NULL, semester TEXT, title TEXT NOT NULL, category TEXT,
  start_date TEXT NOT NULL, end_date TEXT, important INTEGER NOT NULL DEFAULT 0, note TEXT);
CREATE TABLE IF NOT EXISTS services(
  id INTEGER PRIMARY KEY, slug TEXT, title TEXT NOT NULL, description TEXT, url TEXT, sort INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS faqs(
  id INTEGER PRIMARY KEY, category TEXT, question TEXT NOT NULL, answer TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS knowledge(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'text', content TEXT,
  url TEXT, stored TEXT, status TEXT NOT NULL DEFAULT 'aktif', status_note TEXT, active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS chat_sessions(
  id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP, last_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS chat_messages(
  id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, answered INTEGER, category TEXT, handoff INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS contact_messages(
  id INTEGER PRIMARY KEY, name TEXT, email TEXT, phone TEXT, message TEXT, handled INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS audit_log(
  id INTEGER PRIMARY KEY, user_id INTEGER, user_name TEXT, action TEXT, target TEXT, detail TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sync_log(
  id INTEGER PRIMARY KEY, started_at TEXT DEFAULT CURRENT_TIMESTAMP, ok INTEGER, added INTEGER DEFAULT 0,
  missing INTEGER DEFAULT 0, message TEXT, source TEXT);
CREATE INDEX IF NOT EXISTS idx_msg_session ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_docs_app ON app_docs(application_id);
`);

// ---------- pengaturan ----------
const DEFAULT_SETTINGS = {
  site_name: 'SALUT Semarang Hebat',
  site_sub: 'Sentra Layanan Universitas Terbuka',
  slogan: 'Fleksibel, Terjangkau, Berkualitas.',
  hero_title: 'Kuliah Fleksibel, Masa Depan Lebih Cerah!',
  hero_sub:
    'Bersama SALUT Kota Semarang Hebat, wujudkan pendidikan tinggi yang fleksibel, terjangkau, dan berkualitas. Kami siap mendampingi perjalanan kuliahmu di Universitas Terbuka.',
  hero_sticker: 'Kuliah Fleksibel, SALUT Siap Mendampingi!',
  logo_ut: '',
  logo_salut: '',
  hero_image: '',
  wa: '085640847263',
  wa_text: 'Halo Admin SALUT Kota Semarang Hebat, saya ingin bertanya mengenai informasi Universitas Terbuka.',
  instagram: 'salutsemaranghebat',
  address:
    'Jl. Beruang Dalam Barat VIII No. 11, RT 08/RW 01, Kelurahan Gayamsari, Kecamatan Gayamsari, Kota Semarang, Jawa Tengah',
  hours: 'Senin–Jumat, pukul 10.00–16.00 WIB',
  profile_text:
    'SALUT Kota Semarang Hebat adalah Sentra Layanan Universitas Terbuka di Kota Semarang. Kami mendampingi calon mahasiswa dan mahasiswa UT, mulai dari memilih program studi, mengurus pendaftaran dan berkas, sampai registrasi dan konsultasi perkuliahan.',
  profile_services:
    'Pendampingan pendaftaran mahasiswa baru\nPemeriksaan kelengkapan berkas\nKonsultasi pilihan program studi dan biaya\nPendampingan registrasi dan layanan akademik\nInformasi kalender akademik',
  ut_source_url: 'https://www.ut.ac.id/',
  sync_source_urls: 'https://www.ut.ac.id/',
  sync_enabled: '1',
  academic_calendar_pdf: '',
  academic_calendar_url: '',
  chatbot_enabled: '1',
  chatbot_name: 'Tanya SALUT KOSEM',
  chatbot_slogan: 'Teman Tanya Kuliahmu, Siap Bantu Kapan Saja!',
  chatbot_greeting:
    'Halo! Selamat datang di SALUT Kota Semarang Hebat.\n\nAku Tanya SALUT KOSEM, asisten virtual AI yang siap membantu kamu mendapatkan informasi seputar kuliah di Universitas Terbuka.\n\nAda yang ingin kamu tanyakan hari ini? Yuk, tanya aja!',
  chatbot_closing: 'Terima kasih sudah menghubungi SALUT Kota Semarang Hebat! Semangat kuliah dan jangan ragu untuk bertanya kembali.',
  chatbot_retention_days: '90',
  chatbot_handoff_text: 'Untuk hal ini, Kakak bisa langsung ngobrol dengan admin kami ya.',
};
const getSetting = (k) => {
  const r = get('SELECT value FROM settings WHERE key=?', k);
  return r ? r.value : DEFAULT_SETTINGS[k] ?? '';
};
const allSettings = () => {
  const out = { ...DEFAULT_SETTINGS };
  for (const r of all('SELECT key,value FROM settings')) out[r.key] = r.value;
  return out;
};
const setSetting = (k, v) =>
  run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v ?? ''));

// ---------- data awal (hanya saat database masih kosong) ----------
function seed() {
  if (get('SELECT COUNT(*) c FROM faculties').c > 0) return;
  const SRC = 'https://www.ut.ac.id/wp-content/uploads/2026/06/PEDOMAN-PENYELENGGARAAN-UT-2026-2027-050626.pdf';
  const fac = {};
  [
    ['FEB', 'Fakultas Ekonomi dan Bisnis'],
    ['FHISIP', 'Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik'],
    ['FKIP', 'Fakultas Keguruan dan Ilmu Pendidikan'],
    ['FST', 'Fakultas Sains dan Teknologi'],
  ].forEach(([code, name], i) => {
    fac[code] = run('INSERT INTO faculties(code,name,source_url,sort) VALUES(?,?,?,?)', code, name, SRC, i).lastInsertRowid;
  });
  // Daftar S1 dari Pedoman Penyelenggaraan UT 2026/2027. Pemetaan fakultas yang belum pasti dikosongkan
  // agar ditinjau admin (atau diisi lewat sinkronisasi), bukan ditebak.
  const S1 = {
    FEB: ['Manajemen', 'Ekonomi Pembangunan', 'Ekonomi Syariah', 'Akuntansi', 'Akuntansi Keuangan Publik'],
    FHISIP: ['Ilmu Hukum', 'Ilmu Administrasi Negara', 'Ilmu Administrasi Bisnis', 'Ilmu Pemerintahan', 'Ilmu Komunikasi', 'Ilmu Perpustakaan', 'Sosiologi', 'Sastra Inggris'],
    FKIP: [
      'Pendidikan Agama Islam', 'Pendidikan Bahasa dan Sastra Indonesia', 'Pendidikan Bahasa Inggris', 'Pendidikan Biologi',
      'Pendidikan Fisika', 'Pendidikan Kimia', 'Pendidikan Matematika', 'Pendidikan Ekonomi',
      'Pendidikan Pancasila dan Kewarganegaraan', 'Teknologi Pendidikan', 'Pendidikan Guru Sekolah Dasar (PGSD)',
      'Pendidikan Guru Pendidikan Anak Usia Dini (PGPAUD)',
    ],
    FST: ['Statistika', 'Matematika', 'Biologi', 'Teknologi Pangan', 'Agribisnis', 'Perencanaan Wilayah dan Kota', 'Sistem Informasi', 'Sains Data'],
    _: ['Pariwisata', 'Perpajakan', 'Kewirausahaan'],
  };
  for (const [code, list] of Object.entries(S1)) {
    for (const name of list) {
      run(
        'INSERT INTO programs(faculty_id,level,name,source_url,origin,review_note,last_seen) VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)',
        code === '_' ? null : fac[code], 'S1', name, SRC, 'pedoman-2026',
        code === '_' ? 'Fakultas belum dipetakan — cek di situs resmi UT lalu tetapkan.' : 'Pemetaan fakultas belum diverifikasi dengan sumber resmi — cek lalu kosongkan catatan ini.'
      );
    }
  }

  const fee = (category, name, amount_text, note, sort) =>
    run('INSERT INTO fees(category,name,amount_text,note,sort) VALUES(?,?,?,?,?)', category, name, amount_text, note || null, sort);
  fee('admin', 'Administrasi NON RPL', 'Rp100.000', 'Sekali bayar saat pendaftaran', 1);
  fee('admin', 'Administrasi RPL', 'Rp400.000', 'Sekali bayar saat pendaftaran', 2);
  fee('admin', 'Layanan SALUT', 'Rp500.000/semester', 'Pendampingan layanan SALUT', 3);
  [
    ['Program Studi Diploma', 'Rp1.150.000'], ['Program Studi Sarjana', 'Rp1.300.000'],
    ['S1 Perencanaan Wilayah dan Kota', 'Rp1.750.000'], ['S1 Sistem Informasi', 'Rp1.800.000'],
    ['S1 Pariwisata', 'Rp1.900.000'], ['S1 Agama Islam', 'Rp1.500.000'],
    ['S1 Perpajakan', 'Rp1.800.000'], ['S1 Sains Data', 'Rp1.900.000'],
  ].forEach(([n, a], i) => fee('sipas', n, a, 'Per semester · tanpa tutorial tatap muka', i + 1));
  fee('nonsistem', 'UKT Non-Sistem Paket', 'Rp40.000–Rp115.000 per SKS', 'Dibayar sesuai SKS yang diambil per semester', 1);
  [
    ['S1 PGSD Inservice (sudah mengajar)', 'Rp1.600.000'], ['S1 PGSD Preservice (belum pernah mengajar)', 'Rp1.900.000'],
    ['S1 PGPAUD Inservice (sudah mengajar)', 'Rp2.000.000'], ['S1 PGPAUD Preservice (belum pernah mengajar)', 'Rp2.400.000'],
  ].forEach(([n, a], i) => fee('pgsd', n, a, 'Per semester', i + 1));

  const req = (track, label, description, sort) =>
    run('INSERT INTO requirements(track,label,description,sort) VALUES(?,?,?,?)', track, label, description || null, sort);
  const KTP = ['Foto KTP asli', 'Foto KTP yang jelas dan terbaca.'];
  const FOTO = ['Pas foto 3x4 (soft file)', 'Latar belakang bebas. Unggah dalam bentuk file digital.'];
  req('non_rpl', ...KTP, 1);
  req('non_rpl', 'Fotokopi ijazah terakhir (legalisir cap basah)', 'Pindai atau foto fotokopi yang sudah dilegalisir dengan cap basah.', 2);
  req('non_rpl', ...FOTO, 3);
  req('rpl_s1', ...KTP, 1);
  req('rpl_s1', 'Fotokopi ijazah D1/D2/D3/D4/S1 (legalisir cap basah)', 'Pindai atau foto fotokopi yang sudah dilegalisir dengan cap basah.', 2);
  req('rpl_s1', ...FOTO, 3);
  req('rpl_s1', 'Transkrip nilai (legalisir cap basah)', 'Transkrip yang sudah dilegalisir dengan cap basah.', 4);
  req('rpl_s1', 'Ijazah SMA asli', 'Foto atau pindai ijazah SMA asli.', 5);
  req('rpl_s1', 'Surat keterangan lulusan dari kampus asal', 'Khusus lulusan sebelum tahun 2012. Lulusan 2012 ke atas dapat melewati berkas ini.', 6);
  req('rpl_belum', ...KTP, 1);
  req('rpl_belum', 'Fotokopi ijazah terakhir (legalisir cap basah)', 'Pindai atau foto fotokopi yang sudah dilegalisir dengan cap basah.', 2);
  req('rpl_belum', ...FOTO, 3);
  req('rpl_belum', 'Transkrip nilai sementara', 'Transkrip sementara dari kampus sebelumnya.', 4);
  req('rpl_belum', 'Surat keterangan pindah atau pengunduran diri', 'Dari kampus sebelumnya.', 5);

  run('INSERT INTO services(slug,title,description,url,sort) VALUES(?,?,?,?,?)', 'pustaka', 'Perpustakaan Digital',
    'Akses koleksi buku, jurnal, dan referensi digital UT kapan saja untuk menunjang belajar dan tugas akhir.', 'https://pustaka.ut.ac.id/', 1);
  run('INSERT INTO services(slug,title,description,url,sort) VALUES(?,?,?,?,?)', 'elearning', 'E-Learning',
    'Ruang belajar online UT: materi, tutorial online, dan diskusi dengan tutor tanpa harus datang ke kelas.', 'https://elearning.ut.ac.id/', 2);
  run('INSERT INTO services(slug,title,description,url,sort) VALUES(?,?,?,?,?)', 'myut', 'MyUT',
    'Layanan mandiri untuk mahasiswa: registrasi, jadwal, nilai, dan informasi akademik dalam satu akun.', 'https://myut.ut.ac.id/', 3);

  const faq = (category, q, a) => run('INSERT INTO faqs(category,question,answer) VALUES(?,?,?)', category, q, a);
  faq('Pendaftaran', 'Apa bedanya NON RPL dan RPL?',
    'NON RPL untuk calon mahasiswa baru yang mendaftar dengan ijazah terakhirnya. RPL (Rekognisi Pembelajaran Lampau) untuk calon mahasiswa yang sudah punya pendidikan tinggi sebelumnya, baik sudah lulus (RPL Lulusan S1) maupun belum lulus (RPL Belum Lulus). Berkas yang diminta berbeda di tiap jalur.');
  faq('Pendaftaran', 'Boleh kirim KTP atau ijazah lewat chat?',
    'Sebaiknya jangan ya, Kak. Dokumen pribadi diunggah lewat formulir pendaftaran di akun Kakak, supaya tersimpan privat dan hanya bisa diperiksa admin berwenang.');

  faq('Pendaftaran', 'Kalau lulusan SMA mau daftar bagaimana?',
    'Lulusan SMA/SMK/sederajat mendaftar lewat jalur NON RPL. Berkas yang disiapkan: foto KTP asli, fotokopi ijazah terakhir yang sudah dilegalisir (cap basah), dan pas foto 3x4 dalam bentuk soft file. Buat akun di website, pilih jalur NON RPL, lalu unggah berkasnya.');
  faq('Pendaftaran', 'Kalau saya sudah kuliah di kampus lain bisa pindah?',
    'Bisa lewat jalur RPL Belum Lulus. Berkas yang diminta: KTP, ijazah terakhir (legalisir cap basah), pas foto 3x4, transkrip nilai sementara, dan surat keterangan pindah atau surat pengunduran diri dari kampus sebelumnya.');
  faq('Pendaftaran', 'Bagaimana cara mengunggah ijazah atau berkas lainnya?',
    'Buat akun di menu Pendaftaran, pilih jalur, lalu unggah tiap berkas di kolomnya masing-masing (format PDF, JPG, JPEG, atau PNG). Berkas bisa diganti sebelum pendaftaran dikirim. Jangan kirim KTP atau ijazah lewat chat.');
  faq('Pendaftaran', 'Pendaftaran masih dibuka nggak?',
    'Jadwal pendaftaran mengikuti kalender akademik UT. Aku belum bisa memastikan apakah pendaftaran sedang dibuka saat ini, jadi cek halaman Kalender Akademik atau tanyakan langsung ke admin supaya infonya pasti.');
  faq('Akademik', 'Bagaimana cara melihat nilai?',
    'Nilai dan hasil studi mahasiswa UT dilihat lewat layanan mandiri resmi UT (MyUT) memakai akun mahasiswa. Tanggal pengumuman nilai ada di halaman Kalender Akademik.');
  faq('Umum', 'Kuliah sambil kerja bisa nggak?',
    'Bisa. Universitas Terbuka memakai sistem belajar jarak jauh yang fleksibel, jadi cocok untuk yang bekerja maupun lulusan baru. Waktu belajarnya bisa diatur sendiri.');
  setSetting('seeded', '1');
}
seed();

module.exports = { db, all, get, run, getSetting, allSettings, setSetting, DIRS, DEFAULT_SETTINGS };
