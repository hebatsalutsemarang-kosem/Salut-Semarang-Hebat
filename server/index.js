require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const ExcelJS = require('exceljs');
const { backup: sqliteBackup } = require('node:sqlite');

const { db, all, get, run, getSetting, allSettings, setSetting, DIRS, DEFAULT_SETTINGS } = require('./db');
const chat = require('./chat');
const sync = require('./sync');

const app = express();
const PUBLIC = path.join(__dirname, '..', 'public');
const MAX_MB = Number(process.env.MAX_UPLOAD_MB || 5);
const TRACKS = { non_rpl: 'NON RPL', rpl_s1: 'RPL Lulusan S1', rpl_belum: 'RPL Belum Lulus' };
const LOCKED = ['dikirim', 'diperiksa', 'lengkap', 'ditolak'];

app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      frameSrc: ['https://www.google.com'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '1mb' }));

// ---------- util ----------
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fail = (res, code, msg, extra) => res.status(code).json({ error: msg, ...extra });
const str = (v, max = 500) => (v == null ? '' : String(v).trim().slice(0, max));
const rid = (n = 16) => crypto.randomBytes(n).toString('hex');

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setSession(req, res, userId) {
  const token = rid(32);
  const ttl = 7 * 24 * 3600;
  run('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)', token, userId, Math.floor(Date.now() / 1000) + ttl);
  const secure = process.env.COOKIE_SECURE === '1' || req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ttl}${secure}`);
}
app.use((req, res, next) => {
  const sid = parseCookies(req).sid;
  req.user = null;
  if (sid) {
    const u = get('SELECT u.id,u.name,u.email,u.role,u.phone,u.active FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', sid, Math.floor(Date.now() / 1000));
    if (u && u.active) req.user = u;
  }
  next();
});
// Tolak permintaan tulis dari situs lain
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const o = req.headers.origin;
  if (o) { try { if (new URL(o).host !== req.headers.host) return fail(res, 403, 'Permintaan ditolak'); } catch { return fail(res, 403, 'Permintaan ditolak'); } }
  next();
});

const need = (...roles) => (req, res, next) => {
  if (!req.user) return fail(res, 401, 'Silakan masuk terlebih dahulu');
  if (!roles.includes(req.user.role)) return fail(res, 403, 'Akun ini tidak memiliki akses ke fitur tersebut');
  next();
};
const INFO = ['super', 'informasi'], REG = ['super', 'pendaftaran'], ADMIN = ['super', 'pendaftaran', 'informasi'];

function audit(req, action, target, detail) {
  run('INSERT INTO audit_log(user_id,user_name,action,target,detail) VALUES(?,?,?,?,?)', req.user?.id, req.user ? `${req.user.name} (${req.user.role})` : 'sistem', action, target, detail ? String(detail).slice(0, 500) : null);
}

// ---------- unggahan ----------
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 } });
const one = (req, res, next) => upload.single('file')(req, res, (err) => {
  if (!err) return next();
  fail(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, err.code === 'LIMIT_FILE_SIZE' ? `Ukuran file maksimal ${MAX_MB} MB` : 'Unggahan gagal');
});
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf.slice(0, 5).toString() === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}
function saveUpload(req, res, dir, allowed) {
  if (!req.file) { fail(res, 400, 'Pilih file terlebih dahulu'); return null; }
  const t = sniff(req.file.buffer);
  if (!t || !allowed.includes(t.ext)) { fail(res, 400, `Format file tidak didukung. Gunakan: ${allowed.join(', ').toUpperCase()}`); return null; }
  const stored = rid() + '.' + t.ext;
  fs.writeFileSync(path.join(dir, stored), req.file.buffer);
  return { stored, ...t, size: req.file.size, original: str(Buffer.from(req.file.originalname, 'latin1').toString('utf8'), 150) };
}
const rm = (dir, name) => { if (name) fs.rm(path.join(dir, path.basename(name)), { force: true }, () => {}); };
const safeName = (s) => String(s).replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60) || 'berkas';
function sendStored(res, dir, stored, mime, name, download) {
  const file = path.join(dir, path.basename(stored));
  if (!fs.existsSync(file)) return fail(res, 404, 'File tidak ditemukan');
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${name}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(file);
}
const mimeOf = (f) => ({ pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[path.extname(f).slice(1)] || 'application/octet-stream');

// berkas publik (logo, banner, dokumen kurikulum, berkas persyaratan dari admin)
app.use('/media', express.static(DIRS.pub, { index: false, dotfiles: 'ignore', maxAge: '1h', setHeaders: (r) => r.setHeader('X-Content-Type-Options', 'nosniff') }));

// ---------- batas pemakaian ----------
const limiter = (windowMs, max, msg) => rateLimit({ windowMs, max, standardHeaders: true, legacyHeaders: false, message: { error: msg } });
app.use('/api', limiter(5 * 60 * 1000, 600, 'Terlalu banyak permintaan, coba beberapa saat lagi'));
const authLimit = limiter(15 * 60 * 1000, 20, 'Terlalu banyak percobaan masuk. Coba lagi dalam 15 menit.');
const chatLimit = limiter(60 * 1000, 15, 'Pelan-pelan ya, Kak. Coba lagi sebentar lagi.');
const contactLimit = limiter(60 * 60 * 1000, 6, 'Pesan sudah terkirim beberapa kali. Coba lagi nanti atau hubungi admin lewat WhatsApp.');

// ======================================================================
// PUBLIK
// ======================================================================
const publicSettings = (S) => {
  const keys = ['site_name', 'site_sub', 'slogan', 'hero_title', 'hero_sub', 'hero_sticker', 'logo_ut', 'logo_salut', 'hero_image', 'wa', 'wa_text', 'instagram', 'address', 'hours', 'profile_text', 'profile_services', 'ut_source_url', 'academic_calendar_pdf', 'academic_calendar_url', 'chatbot_enabled', 'chatbot_name', 'chatbot_slogan', 'chatbot_greeting', 'chatbot_closing'];
  return Object.fromEntries(keys.map((k) => [k, S[k]]));
};
const mediaUrl = (f) => (f ? '/media/' + path.basename(f) : '');

app.get('/api/public/bootstrap', (req, res) => {
  const S = allSettings();
  const s = publicSettings(S);
  for (const k of ['logo_ut', 'logo_salut', 'hero_image', 'academic_calendar_pdf']) s[k] = mediaUrl(s[k]);
  res.json({
    settings: s,
    tracks: TRACKS,
    services: all('SELECT id,slug,title,description,url FROM services ORDER BY sort,id'),
    stats: { programs: get('SELECT COUNT(*) c FROM programs WHERE active=1').c, faculties: get('SELECT COUNT(*) c FROM faculties').c },
    lastSync: getSetting('last_sync_ok') || null,
  });
});

app.get('/api/public/programs', (req, res) => {
  const { faculty, level, q } = req.query;
  let sql = `SELECT p.id,p.level,p.name,p.description,p.source_url,p.faculty_id,f.name faculty,f.code faculty_code FROM programs p LEFT JOIN faculties f ON f.id=p.faculty_id WHERE p.active=1`;
  const args = [];
  if (faculty) { sql += ' AND p.faculty_id=?'; args.push(Number(faculty)); }
  if (level) { sql += ' AND p.level=?'; args.push(String(level)); }
  if (q) { sql += ' AND p.name LIKE ?'; args.push(`%${str(q, 60)}%`); }
  sql += ' ORDER BY f.sort, p.level, p.name';
  const fees = all("SELECT name,amount_text FROM fees WHERE visible=1 AND category IN ('sipas','pgsd')");
  const rows = all(sql, ...args).map((p) => {
    const f = fees.find((x) => x.name.toLowerCase().includes(p.name.toLowerCase().replace(/\s*\(.*\)/, '')) && !/^program studi/i.test(x.name));
    return { ...p, fee: f ? f.amount_text + ' / semester' : null };
  });
  res.json({
    programs: rows,
    faculties: all('SELECT id,code,name FROM faculties ORDER BY sort,name'),
    levels: all('SELECT DISTINCT level FROM programs WHERE active=1 ORDER BY level').map((r) => r.level),
    lastSync: getSetting('last_sync_ok') || null,
  });
});

app.get('/api/public/fees', (req, res) => res.json({ fees: all('SELECT id,category,name,amount_text,note FROM fees WHERE visible=1 ORDER BY category,sort,id') }));

app.get('/api/public/requirements', (req, res) => {
  res.json({
    requirements: all('SELECT id,track,label,description FROM requirements WHERE visible=1 ORDER BY track,sort,id'),
    files: all('SELECT id,track,title,stored FROM requirement_files WHERE visible=1 ORDER BY id').map((f) => ({ ...f, url: mediaUrl(f.stored) })),
  });
});

app.get('/api/public/curriculum', (req, res) => {
  const pid = Number(req.query.prodi);
  const programs = all(`SELECT p.id,p.level,p.name,f.code faculty_code,f.name faculty,
    (SELECT COUNT(*) FROM courses c WHERE c.program_id=p.id) courses FROM programs p LEFT JOIN faculties f ON f.id=p.faculty_id WHERE p.active=1 ORDER BY f.sort,p.level,p.name`);
  const out = { programs };
  if (pid) {
    out.courses = all('SELECT code,name,sks,semester FROM courses WHERE program_id=? ORDER BY semester,code', pid);
    out.docs = all('SELECT id,title,stored,url FROM curriculum_docs WHERE program_id=? ORDER BY id', pid).map((d) => ({ id: d.id, title: d.title, url: d.stored ? mediaUrl(d.stored) : d.url }));
  }
  out.generalDocs = all('SELECT id,title,stored,url FROM curriculum_docs WHERE program_id IS NULL ORDER BY id').map((d) => ({ id: d.id, title: d.title, url: d.stored ? mediaUrl(d.stored) : d.url }));
  res.json(out);
});

app.get('/api/public/calendar', (req, res) => {
  const years = all('SELECT DISTINCT academic_year y FROM events ORDER BY y DESC').map((r) => r.y);
  const year = str(req.query.year) || years[0] || '';
  const sem = str(req.query.semester);
  let sql = 'SELECT * FROM events WHERE academic_year=?';
  const args = [year];
  if (sem) { sql += ' AND semester=?'; args.push(sem); }
  res.json({ years, year, semesters: all('SELECT DISTINCT semester s FROM events WHERE academic_year=? AND semester IS NOT NULL', year).map((r) => r.s), events: year ? all(sql + ' ORDER BY start_date', ...args) : [] });
});
app.get('/api/public/calendar.ics', (req, res) => {
  const year = str(req.query.year);
  const rows = year ? all('SELECT * FROM events WHERE academic_year=? ORDER BY start_date', year) : all('SELECT * FROM events ORDER BY start_date');
  const d8 = (s) => s.replace(/-/g, '');
  const next = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10).replace(/-/g, ''); };
  const esc = (s) => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SALUT Semarang Hebat//Kalender Akademik//ID', 'CALSCALE:GREGORIAN'];
  for (const e of rows) {
    lines.push('BEGIN:VEVENT', `UID:salut-${e.id}@salut-semarang`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
      `DTSTART;VALUE=DATE:${d8(e.start_date)}`, `DTEND;VALUE=DATE:${next(e.end_date || e.start_date)}`, `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.note || e.category || '')}`,
      'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${esc('Besok: ' + e.title)}`, 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="kalender-akademik-ut.ics"');
  res.send(lines.join('\r\n'));
});

app.post('/api/public/contact', contactLimit, wrap((req, res) => {
  const { name, email, phone, message } = req.body || {};
  if (str(name).length < 2 || str(message).length < 5) return fail(res, 400, 'Nama dan pesan wajib diisi');
  if (email && !/^\S+@\S+\.\S+$/.test(str(email))) return fail(res, 400, 'Format email belum benar');
  run('INSERT INTO contact_messages(name,email,phone,message) VALUES(?,?,?,?)', str(name, 100), str(email, 120), str(phone, 30), str(message, 2000));
  res.json({ ok: true });
}));

app.post('/api/chat/message', chatLimit, wrap(async (req, res) => {
  const { token, message } = req.body || {};
  if (!/^[a-f0-9]{16,64}$/.test(String(token || ''))) return fail(res, 400, 'Sesi tidak valid');
  const day = get("SELECT COUNT(*) c FROM chat_messages m JOIN chat_sessions s ON s.id=m.session_id WHERE s.token=? AND m.role='user' AND m.created_at>datetime('now','-1 day')", token);
  if (day && day.c > 150) return fail(res, 429, 'Batas percakapan hari ini tercapai. Silakan hubungi admin lewat WhatsApp.');
  res.json(await chat.answer(token, message));
}));

// ======================================================================
// AKUN & PENDAFTARAN
// ======================================================================
app.post('/api/auth/register', authLimit, wrap((req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (str(name).length < 3) return fail(res, 400, 'Nama lengkap minimal 3 huruf');
  if (!/^\S+@\S+\.\S+$/.test(str(email))) return fail(res, 400, 'Format email belum benar');
  if (String(password || '').length < 8) return fail(res, 400, 'Kata sandi minimal 8 karakter');
  if (get('SELECT id FROM users WHERE email=?', str(email).toLowerCase())) return fail(res, 409, 'Email ini sudah terdaftar. Silakan masuk.');
  const id = run('INSERT INTO users(name,email,phone,password_hash,role) VALUES(?,?,?,?,?)', str(name, 100), str(email).toLowerCase(), str(phone, 30), bcrypt.hashSync(password, 10), 'student').lastInsertRowid;
  setSession(req, res, id);
  res.json({ ok: true });
}));
app.post('/api/auth/login', authLimit, wrap((req, res) => {
  const { email, password } = req.body || {};
  const u = get('SELECT * FROM users WHERE email=?', str(email).toLowerCase());
  if (!u || !u.active || !bcrypt.compareSync(String(password || ''), u.password_hash)) return fail(res, 401, 'Email atau kata sandi salah');
  setSession(req, res, u.id);
  res.json({ ok: true, role: u.role });
}));
app.post('/api/auth/logout', (req, res) => {
  const sid = parseCookies(req).sid;
  if (sid) run('DELETE FROM sessions WHERE token=?', sid);
  res.setHeader('Set-Cookie', 'sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});
app.get('/api/auth/me', (req, res) => res.json({ user: req.user && { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.role } }));
app.post('/api/auth/password', need('student', ...ADMIN), wrap((req, res) => {
  const { current, next } = req.body || {};
  const u = get('SELECT * FROM users WHERE id=?', req.user.id);
  if (!bcrypt.compareSync(String(current || ''), u.password_hash)) return fail(res, 400, 'Kata sandi saat ini salah');
  if (String(next || '').length < 8) return fail(res, 400, 'Kata sandi baru minimal 8 karakter');
  run('UPDATE users SET password_hash=? WHERE id=?', bcrypt.hashSync(next, 10), req.user.id);
  res.json({ ok: true });
}));

const student = need('student');
function myApp(userId) { return get('SELECT * FROM applications WHERE user_id=?', userId); }
function appPayload(userId) {
  const a = myApp(userId);
  if (!a) return { application: null };
  const reqs = all('SELECT id,label,description FROM requirements WHERE track=? AND visible=1 ORDER BY sort,id', a.track);
  const docs = all('SELECT requirement_id,original,mime,size,status,reason,uploaded_at FROM app_docs WHERE application_id=?', a.id);
  const items = reqs.map((r) => ({ ...r, doc: docs.find((d) => d.requirement_id === r.id) || null }));
  const done = items.filter((i) => i.doc).length;
  return { application: { ...a, track_label: TRACKS[a.track], locked: LOCKED.includes(a.status) }, items, progress: { uploaded: done, accepted: items.filter((i) => i.doc?.status === 'diterima').length, total: items.length } };
}
app.get('/api/me', student, (req, res) => res.json({ user: req.user, ...appPayload(req.user.id), programs: all('SELECT id,level,name FROM programs WHERE active=1 ORDER BY level,name') }));

app.post('/api/me/application', student, wrap((req, res) => {
  const track = str(req.body?.track);
  if (!TRACKS[track]) return fail(res, 400, 'Pilih jalur pendaftaran');
  const a = myApp(req.user.id);
  if (!a) run('INSERT INTO applications(user_id,track,full_name,phone) VALUES(?,?,?,?)', req.user.id, track, req.user.name, req.user.phone);
  else {
    if (LOCKED.includes(a.status)) return fail(res, 409, 'Pendaftaran sudah dikirim, jalur tidak bisa diubah');
    if (a.track !== track) {
      for (const d of all('SELECT stored FROM app_docs WHERE application_id=?', a.id)) rm(DIRS.priv, d.stored);
      run('DELETE FROM app_docs WHERE application_id=?', a.id);
      run("UPDATE applications SET track=?, updated_at=CURRENT_TIMESTAMP WHERE id=?", track, a.id);
    }
  }
  res.json(appPayload(req.user.id));
}));
app.put('/api/me/application', student, wrap((req, res) => {
  const a = myApp(req.user.id);
  if (!a) return fail(res, 404, 'Pilih jalur pendaftaran dulu');
  if (LOCKED.includes(a.status)) return fail(res, 409, 'Pendaftaran sudah dikirim dan dikunci');
  const b = req.body || {};
  const pid = b.program_id ? Number(b.program_id) : null;
  run('UPDATE applications SET full_name=?,phone=?,program_id=?,last_education=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', str(b.full_name, 100), str(b.phone, 30), pid && get('SELECT id FROM programs WHERE id=?', pid) ? pid : null, str(b.last_education, 100), a.id);
  res.json(appPayload(req.user.id));
}));
app.post('/api/me/docs/:reqId', student, one, wrap((req, res) => {
  const a = myApp(req.user.id);
  if (!a) return fail(res, 404, 'Pilih jalur pendaftaran dulu');
  if (LOCKED.includes(a.status)) return fail(res, 409, 'Pendaftaran sudah dikirim dan dikunci');
  const r = get('SELECT id FROM requirements WHERE id=? AND track=? AND visible=1', Number(req.params.reqId), a.track);
  if (!r) return fail(res, 404, 'Jenis berkas tidak ditemukan');
  const f = saveUpload(req, res, DIRS.priv, ['pdf', 'jpg', 'png']);
  if (!f) return;
  const old = get('SELECT stored,status FROM app_docs WHERE application_id=? AND requirement_id=?', a.id, r.id);
  if (old?.status === 'diterima') { rm(DIRS.priv, f.stored); return fail(res, 409, 'Berkas ini sudah diterima admin'); }
  if (old) rm(DIRS.priv, old.stored);
  run(`INSERT INTO app_docs(application_id,requirement_id,original,stored,mime,size,status) VALUES(?,?,?,?,?,?, 'menunggu')
       ON CONFLICT(application_id,requirement_id) DO UPDATE SET original=excluded.original,stored=excluded.stored,mime=excluded.mime,size=excluded.size,status='menunggu',reason=NULL,uploaded_at=CURRENT_TIMESTAMP`,
    a.id, r.id, f.original, f.stored, f.mime, f.size);
  res.json(appPayload(req.user.id));
}));
app.delete('/api/me/docs/:reqId', student, wrap((req, res) => {
  const a = myApp(req.user.id);
  if (!a || LOCKED.includes(a.status)) return fail(res, 409, 'Pendaftaran sudah dikunci');
  const d = get('SELECT * FROM app_docs WHERE application_id=? AND requirement_id=?', a.id, Number(req.params.reqId));
  if (d && d.status !== 'diterima') { rm(DIRS.priv, d.stored); run('DELETE FROM app_docs WHERE id=?', d.id); }
  res.json(appPayload(req.user.id));
}));
app.get('/api/me/docs/:reqId/file', student, (req, res) => {
  const a = myApp(req.user.id);
  const d = a && get('SELECT * FROM app_docs WHERE application_id=? AND requirement_id=?', a.id, Number(req.params.reqId));
  if (!d) return fail(res, 404, 'Berkas tidak ditemukan');
  sendStored(res, DIRS.priv, d.stored, d.mime, safeName(d.original || 'berkas') + path.extname(d.stored), false);
});
app.post('/api/me/submit', student, wrap((req, res) => {
  const a = myApp(req.user.id);
  if (!a) return fail(res, 404, 'Belum ada pendaftaran');
  if (LOCKED.includes(a.status)) return fail(res, 409, 'Pendaftaran sudah dikirim');
  const p = appPayload(req.user.id);
  const missing = p.items.filter((i) => !i.doc).map((i) => i.label);
  const problems = [];
  if (str(a.full_name).length < 3) problems.push('Nama lengkap belum diisi');
  if (str(a.phone).length < 8) problems.push('Nomor HP belum diisi');
  if (!a.program_id) problems.push('Program studi pilihan belum dipilih');
  if (missing.length) problems.push(...missing.map((m) => `Berkas belum diunggah: ${m}`));
  if (problems.length) return fail(res, 422, 'Pendaftaran belum lengkap', { problems });
  run("UPDATE applications SET status='dikirim',submitted_at=CURRENT_TIMESTAMP,seen=0,updated_at=CURRENT_TIMESTAMP WHERE id=?", a.id);
  res.json(appPayload(req.user.id));
}));

// ======================================================================
// ADMIN
// ======================================================================
const adm = express.Router();
app.use('/api/admin', adm);
adm.use(need(...ADMIN));

adm.get('/stats', (req, res) => {
  const byStatus = Object.fromEntries(all('SELECT status,COUNT(*) c FROM applications GROUP BY status').map((r) => [r.status, r.c]));
  res.json({
    me: { name: req.user.name, role: req.user.role },
    applicants: get('SELECT COUNT(*) c FROM applications').c,
    newApplicants: get("SELECT COUNT(*) c FROM applications WHERE seen=0 AND status!='draft'").c,
    byStatus,
    byTrack: all('SELECT track,COUNT(*) c FROM applications GROUP BY track'),
    pendingDocs: get("SELECT COUNT(*) c FROM app_docs WHERE status='menunggu'").c,
    messages: get('SELECT COUNT(*) c FROM contact_messages WHERE handled=0').c,
    unanswered: get('SELECT COUNT(*) c FROM chat_messages WHERE role=\'bot\' AND answered=0 AND handoff=1').c,
    chatToday: get("SELECT COUNT(*) c FROM chat_sessions WHERE date(created_at)=date('now')").c,
    lastSync: get('SELECT * FROM sync_log ORDER BY id DESC LIMIT 1'),
    aiOn: !!process.env.ANTHROPIC_API_KEY,
  });
});

// ---- pelamar ----
const appSelect = `SELECT a.*,u.email,p.name program_name,p.level program_level,
  (SELECT COUNT(*) FROM app_docs d WHERE d.application_id=a.id) docs,
  (SELECT COUNT(*) FROM app_docs d WHERE d.application_id=a.id AND d.status='diterima') accepted,
  (SELECT COUNT(*) FROM requirements r WHERE r.track=a.track AND r.visible=1) total
  FROM applications a JOIN users u ON u.id=a.user_id LEFT JOIN programs p ON p.id=a.program_id`;
adm.get('/applicants', need(...REG), (req, res) => {
  let sql = appSelect + ' WHERE 1=1';
  const args = [];
  if (req.query.status) { sql += ' AND a.status=?'; args.push(str(req.query.status)); }
  if (req.query.track) { sql += ' AND a.track=?'; args.push(str(req.query.track)); }
  if (req.query.q) { sql += ' AND (a.full_name LIKE ? OR u.email LIKE ? OR a.phone LIKE ?)'; const q = `%${str(req.query.q, 50)}%`; args.push(q, q, q); }
  res.json({ rows: all(sql + ' ORDER BY a.seen ASC, a.updated_at DESC LIMIT 500', ...args).map((r) => ({ ...r, track_label: TRACKS[r.track] })) });
});
adm.get('/applicants/export.xlsx', need(...REG), wrap(async (req, res) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Pendaftar');
  ws.columns = [['No', 6], ['Nama', 28], ['Email', 28], ['No. HP', 16], ['Jalur', 18], ['Program studi', 32], ['Pendidikan terakhir', 20], ['Status', 16], ['Berkas diunggah', 14], ['Berkas diterima', 14], ['Wajib', 8], ['Tanggal kirim (UTC)', 20], ['Catatan admin', 36]].map(([header, width]) => ({ header, width }));
  ws.getRow(1).font = { bold: true };
  all(appSelect + ' ORDER BY a.created_at').forEach((r, i) => ws.addRow([i + 1, r.full_name, r.email, r.phone, TRACKS[r.track], r.program_name ? `${r.program_level} ${r.program_name}` : '', r.last_education, r.status, r.docs, r.accepted, r.total, r.submitted_at, r.admin_note]));
  audit(req, 'ekspor', 'pendaftar', 'Excel');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="pendaftar-salut-${new Date().toISOString().slice(0, 10)}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}));
adm.get('/applicants/:id', need(...REG), (req, res) => {
  const a = get(appSelect + ' WHERE a.id=?', Number(req.params.id));
  if (!a) return fail(res, 404, 'Data tidak ditemukan');
  run('UPDATE applications SET seen=1 WHERE id=?', a.id);
  const items = all('SELECT id,label,description FROM requirements WHERE track=? AND visible=1 ORDER BY sort,id', a.track).map((r) => ({
    ...r, doc: get('SELECT id,original,mime,size,status,reason,uploaded_at FROM app_docs WHERE application_id=? AND requirement_id=?', a.id, r.id) || null }));
  res.json({ application: { ...a, track_label: TRACKS[a.track] }, items });
});
adm.put('/applicants/:id', need(...REG), (req, res) => {
  const ok = ['draft', 'dikirim', 'diperiksa', 'perlu_perbaikan', 'lengkap', 'ditolak'];
  const s = str(req.body?.status);
  if (!ok.includes(s)) return fail(res, 400, 'Status tidak valid');
  run('UPDATE applications SET status=?,admin_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?', s, str(req.body?.admin_note, 1000), Number(req.params.id));
  audit(req, 'ubah status', 'pendaftar #' + req.params.id, s);
  res.json({ ok: true });
});
adm.put('/docs/:id', need(...REG), (req, res) => {
  const d = get('SELECT * FROM app_docs WHERE id=?', Number(req.params.id));
  if (!d) return fail(res, 404, 'Berkas tidak ditemukan');
  const s = str(req.body?.status), reason = str(req.body?.reason, 500);
  if (!['diterima', 'perlu_perbaikan', 'menunggu'].includes(s)) return fail(res, 400, 'Status berkas tidak valid');
  if (s === 'perlu_perbaikan' && reason.length < 3) return fail(res, 400, 'Tuliskan alasan agar pendaftar tahu apa yang harus diperbaiki');
  run('UPDATE app_docs SET status=?,reason=? WHERE id=?', s, s === 'perlu_perbaikan' ? reason : null, d.id);
  if (s === 'perlu_perbaikan') run("UPDATE applications SET status='perlu_perbaikan',updated_at=CURRENT_TIMESTAMP WHERE id=?", d.application_id);
  audit(req, 'periksa berkas', `berkas #${d.id} (pendaftar #${d.application_id})`, s + (reason ? ': ' + reason : ''));
  res.json({ ok: true });
});
adm.get('/docs/:id/file', need(...REG), (req, res) => {
  const d = get('SELECT d.*,a.full_name,r.label FROM app_docs d JOIN applications a ON a.id=d.application_id JOIN requirements r ON r.id=d.requirement_id WHERE d.id=?', Number(req.params.id));
  if (!d) return fail(res, 404, 'Berkas tidak ditemukan');
  audit(req, req.query.dl ? 'unduh berkas' : 'buka berkas', `berkas #${d.id}`, d.full_name);
  sendStored(res, DIRS.priv, d.stored, d.mime, `${safeName(d.full_name)}-${safeName(d.label)}${path.extname(d.stored)}`, !!req.query.dl);
});

// ---- berkas persyaratan (unduhan publik, dikelola admin pendaftaran) ----
adm.get('/reqfiles', need(...REG), (req, res) => res.json({ rows: all('SELECT * FROM requirement_files ORDER BY track,id') }));
adm.post('/reqfiles', need(...REG), one, (req, res) => {
  if (!TRACKS[str(req.body.track)]) return fail(res, 400, 'Pilih jalur');
  const f = saveUpload(req, res, DIRS.pub, ['pdf', 'jpg', 'png']);
  if (!f) return;
  const id = run('INSERT INTO requirement_files(track,title,stored,original) VALUES(?,?,?,?)', str(req.body.track), str(req.body.title, 120) || f.original, f.stored, f.original).lastInsertRowid;
  audit(req, 'unggah berkas persyaratan', '#' + id, f.original);
  res.json({ ok: true });
});
adm.post('/reqfiles/:id/replace', need(...REG), one, (req, res) => {
  const r = get('SELECT * FROM requirement_files WHERE id=?', Number(req.params.id));
  if (!r) return fail(res, 404, 'Tidak ditemukan');
  const f = saveUpload(req, res, DIRS.pub, ['pdf', 'jpg', 'png']);
  if (!f) return;
  rm(DIRS.pub, r.stored);
  run('UPDATE requirement_files SET stored=?,original=? WHERE id=?', f.stored, f.original, r.id);
  audit(req, 'ganti berkas persyaratan', '#' + r.id, f.original);
  res.json({ ok: true });
});
adm.put('/reqfiles/:id', need(...REG), (req, res) => {
  run('UPDATE requirement_files SET title=COALESCE(?,title),visible=COALESCE(?,visible),track=COALESCE(?,track) WHERE id=?', req.body.title ?? null, req.body.visible == null ? null : req.body.visible ? 1 : 0, TRACKS[req.body.track] ? req.body.track : null, Number(req.params.id));
  audit(req, 'ubah berkas persyaratan', '#' + req.params.id);
  res.json({ ok: true });
});
adm.delete('/reqfiles/:id', need(...REG), (req, res) => {
  const r = get('SELECT * FROM requirement_files WHERE id=?', Number(req.params.id));
  if (r) { rm(DIRS.pub, r.stored); run('DELETE FROM requirement_files WHERE id=?', r.id); audit(req, 'hapus berkas persyaratan', '#' + r.id, r.original); }
  res.json({ ok: true });
});

// ---- pengaturan, logo, banner ----
const EDITABLE = Object.keys(DEFAULT_SETTINGS).filter((k) => !['logo_ut', 'logo_salut', 'hero_image', 'academic_calendar_pdf'].includes(k));
adm.get('/settings', need(...INFO), (req, res) => res.json({ settings: allSettings(), aiOn: !!process.env.ANTHROPIC_API_KEY }));
adm.put('/settings', need(...INFO), (req, res) => {
  const changed = [];
  for (const [k, v] of Object.entries(req.body || {})) {
    if (!EDITABLE.includes(k)) continue;
    setSetting(k, str(v, 4000));
    changed.push(k);
  }
  chat.invalidate();
  audit(req, 'ubah pengaturan', changed.join(', '));
  res.json({ ok: true });
});
adm.post('/asset/:kind', need(...INFO), one, (req, res) => {
  const kind = req.params.kind;
  if (!['logo_ut', 'logo_salut', 'hero_image', 'academic_calendar_pdf'].includes(kind)) return fail(res, 400, 'Jenis tidak dikenal');
  const f = saveUpload(req, res, DIRS.pub, kind === 'academic_calendar_pdf' ? ['pdf'] : ['jpg', 'png', 'webp']);
  if (!f) return;
  rm(DIRS.pub, getSetting(kind));
  setSetting(kind, f.stored);
  audit(req, 'unggah ' + kind, f.original);
  res.json({ ok: true, url: mediaUrl(f.stored) });
});
adm.delete('/asset/:kind', need(...INFO), (req, res) => {
  const kind = req.params.kind;
  if (!['logo_ut', 'logo_salut', 'hero_image', 'academic_calendar_pdf'].includes(kind)) return fail(res, 400, 'Jenis tidak dikenal');
  rm(DIRS.pub, getSetting(kind));
  setSetting(kind, '');
  audit(req, 'hapus ' + kind);
  res.json({ ok: true });
});

// ---- CRUD generik ----
const RES = {
  faculties: { table: 'faculties', cols: ['code', 'name', 'source_url', 'sort'], roles: INFO, order: 'sort,name' },
  programs: { table: 'programs', cols: ['faculty_id', 'level', 'name', 'description', 'source_url', 'active', 'review_note'], roles: INFO, order: 'level,name',
    list: 'SELECT p.*,f.code faculty_code FROM programs p LEFT JOIN faculties f ON f.id=p.faculty_id', filter: { q: 'p.name LIKE ?', faculty_id: 'p.faculty_id=?' }, prefix: 'p.' },
  fees: { table: 'fees', cols: ['category', 'name', 'amount_text', 'note', 'sort', 'visible'], roles: INFO, order: 'category,sort,id' },
  requirements: { table: 'requirements', cols: ['track', 'label', 'description', 'sort', 'visible'], roles: REG, order: 'track,sort,id' },
  courses: { table: 'courses', cols: ['program_id', 'code', 'name', 'sks', 'semester'], roles: INFO, order: 'semester,code', filter: { program_id: 'program_id=?' } },
  events: { table: 'events', cols: ['academic_year', 'semester', 'title', 'category', 'start_date', 'end_date', 'important', 'note'], roles: INFO, order: 'academic_year DESC,start_date' },
  services: { table: 'services', cols: ['slug', 'title', 'description', 'url', 'sort'], roles: INFO, order: 'sort,id' },
  faqs: { table: 'faqs', cols: ['category', 'question', 'answer', 'active'], roles: INFO, order: 'category,id', touch: true },
  knowledge: { table: 'knowledge', cols: ['title', 'kind', 'content', 'url', 'active'], roles: INFO, order: 'id DESC', touch: true },
  messages: { table: 'contact_messages', cols: ['handled'], roles: ADMIN, order: 'id DESC', noCreate: true },
};
const intCols = new Set(['sort', 'active', 'visible', 'important', 'sks', 'semester', 'faculty_id', 'program_id', 'handled']);
const norm = (c, v) => (intCols.has(c) ? (v === '' || v == null ? null : typeof v === 'boolean' ? (v ? 1 : 0) : Number(v)) : v == null ? null : String(v).slice(0, 5000));
function validate(name, body) {
  if (name === 'programs' && !str(body.name)) return 'Nama program studi wajib diisi';
  if (name === 'events') { if (!/^\d{4}-\d{2}-\d{2}$/.test(str(body.start_date))) return 'Tanggal mulai wajib (format tanggal)'; if (!str(body.title) || !str(body.academic_year)) return 'Judul dan tahun akademik wajib diisi'; }
  if (name === 'fees' && (!str(body.name) || !str(body.amount_text))) return 'Nama dan nominal wajib diisi';
  if (name === 'faqs' && (!str(body.question) || !str(body.answer))) return 'Pertanyaan dan jawaban wajib diisi';
  if (name === 'requirements' && (!TRACKS[body.track] || !str(body.label))) return 'Jalur dan nama berkas wajib diisi';
  if (name === 'courses' && (!body.program_id || !str(body.name))) return 'Program studi dan nama mata kuliah wajib diisi';
  if (name === 'faculties' && !str(body.name)) return 'Nama fakultas wajib diisi';
  if (name === 'services' && !str(body.title)) return 'Judul layanan wajib diisi';
  if (name === 'knowledge' && !str(body.title)) return 'Judul wajib diisi';
  return null;
}
adm.use('/r/:res', (req, res, next) => {
  const cfg = RES[req.params.res];
  if (!cfg) return fail(res, 404, 'Sumber data tidak ditemukan');
  if (!cfg.roles.includes(req.user.role)) return fail(res, 403, 'Akun ini tidak memiliki akses ke fitur tersebut');
  req.cfg = cfg;
  next();
});
adm.get('/r/:res', (req, res) => {
  const c = req.cfg;
  let sql = (c.list || `SELECT * FROM ${c.table}`) + ' WHERE 1=1';
  const args = [];
  for (const [k, cond] of Object.entries(c.filter || {})) if (req.query[k] !== undefined && req.query[k] !== '') { sql += ' AND ' + cond; args.push(k === 'q' ? `%${str(req.query[k], 60)}%` : req.query[k]); }
  if (req.params.res === 'faqs' && req.query.q) { sql += ' AND (question LIKE ? OR answer LIKE ?)'; args.push(`%${str(req.query.q)}%`, `%${str(req.query.q)}%`); }
  res.json({ rows: all(sql + ` ORDER BY ${c.order} LIMIT 2000`, ...args) });
});
adm.post('/r/:res', (req, res) => {
  const c = req.cfg;
  if (c.noCreate) return fail(res, 405, 'Tidak didukung');
  const err = validate(req.params.res, req.body || {});
  if (err) return fail(res, 400, err);
  const cols = c.cols.filter((k) => k in req.body);
  try {
    const id = run(`INSERT INTO ${c.table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`, ...cols.map((k) => norm(k, req.body[k]))).lastInsertRowid;
    if (req.params.res === 'knowledge') run("UPDATE knowledge SET status=CASE WHEN kind='link' THEN 'menunggu' ELSE 'aktif' END WHERE id=?", id);
    chat.invalidate();
    audit(req, 'tambah', `${req.params.res} #${id}`, req.body.name || req.body.title || req.body.label || req.body.question);
    res.json({ ok: true, id });
  } catch (e) { fail(res, 409, /UNIQUE/.test(e.message) ? 'Data dengan nama yang sama sudah ada' : 'Gagal menyimpan'); }
});
adm.put('/r/:res/:id', (req, res) => {
  const c = req.cfg;
  const err = validate(req.params.res, { ...get(`SELECT * FROM ${c.table} WHERE id=?`, Number(req.params.id)), ...req.body });
  if (err) return fail(res, 400, err);
  const cols = c.cols.filter((k) => k in req.body);
  if (!cols.length) return fail(res, 400, 'Tidak ada perubahan');
  try {
    run(`UPDATE ${c.table} SET ${cols.map((k) => k + '=?').join(',')}${c.touch ? ',updated_at=CURRENT_TIMESTAMP' : ''} WHERE id=?`, ...cols.map((k) => norm(k, req.body[k])), Number(req.params.id));
    if (req.params.res === 'knowledge') run("UPDATE knowledge SET status=CASE WHEN kind='link' AND status!='berhasil' THEN 'menunggu' WHEN kind='text' THEN 'aktif' ELSE status END WHERE id=?", Number(req.params.id));
  } catch (e) { return fail(res, 409, 'Gagal menyimpan (nama sudah dipakai?)'); }
  chat.invalidate();
  audit(req, 'ubah', `${req.params.res} #${req.params.id}`, req.body.name || req.body.title || req.body.label || req.body.question);
  res.json({ ok: true });
});
adm.delete('/r/:res/:id', (req, res) => {
  const c = req.cfg;
  if (req.params.res === 'knowledge') { const k = get('SELECT stored FROM knowledge WHERE id=?', Number(req.params.id)); if (k?.stored) rm(DIRS.priv, k.stored); }
  run(`DELETE FROM ${c.table} WHERE id=?`, Number(req.params.id));
  chat.invalidate();
  audit(req, 'hapus', `${req.params.res} #${req.params.id}`);
  res.json({ ok: true });
});

// ---- impor mata kuliah ----
adm.post('/courses/import', need(...INFO), (req, res) => {
  const pid = Number(req.body?.program_id);
  if (!get('SELECT id FROM programs WHERE id=?', pid)) return fail(res, 400, 'Pilih program studi');
  let n = 0;
  for (const line of String(req.body?.text || '').split(/\r?\n/)) {
    const [code, name, sks, sem] = line.split(/[;\t]/).map((s) => s.trim());
    if (!name) continue;
    run('INSERT INTO courses(program_id,code,name,sks,semester) VALUES(?,?,?,?,?)', pid, code || null, name.slice(0, 200), Number(sks) || null, Number(sem) || null);
    n++;
  }
  chat.invalidate();
  audit(req, 'impor mata kuliah', 'prodi #' + pid, n + ' baris');
  res.json({ ok: true, imported: n });
});

// ---- dokumen kurikulum ----
adm.get('/curdocs', need(...INFO), (req, res) => res.json({ rows: all('SELECT c.*,p.name program_name FROM curriculum_docs c LEFT JOIN programs p ON p.id=c.program_id ORDER BY c.id DESC') }));
adm.post('/curdocs', need(...INFO), one, (req, res) => {
  const pid = req.body.program_id ? Number(req.body.program_id) : null;
  const title = str(req.body.title, 150);
  if (!title) return fail(res, 400, 'Judul dokumen wajib diisi');
  let stored = null, url = str(req.body.url, 500);
  if (req.file) { const f = saveUpload(req, res, DIRS.pub, ['pdf']); if (!f) return; stored = f.stored; }
  else if (!/^https?:\/\//.test(url)) return fail(res, 400, 'Unggah PDF atau isi tautan resmi (diawali https://)');
  const id = run('INSERT INTO curriculum_docs(program_id,title,stored,url) VALUES(?,?,?,?)', pid, title, stored, stored ? null : url).lastInsertRowid;
  audit(req, 'tambah dokumen kurikulum', '#' + id, title);
  res.json({ ok: true });
});
adm.delete('/curdocs/:id', need(...INFO), (req, res) => {
  const d = get('SELECT * FROM curriculum_docs WHERE id=?', Number(req.params.id));
  if (d) { rm(DIRS.pub, d.stored); run('DELETE FROM curriculum_docs WHERE id=?', d.id); audit(req, 'hapus dokumen kurikulum', '#' + d.id, d.title); }
  res.json({ ok: true });
});

// ---- sinkronisasi ----
adm.get('/sync', need(...INFO), (req, res) => res.json({ log: all('SELECT * FROM sync_log ORDER BY id DESC LIMIT 20'), urls: getSetting('sync_source_urls'), enabled: getSetting('sync_enabled') === '1', lastOk: getSetting('last_sync_ok') }));
adm.post('/sync/run', need(...INFO), wrap(async (req, res) => {
  const r = await sync.runSync('manual oleh ' + req.user.name);
  chat.invalidate();
  audit(req, 'sinkronisasi manual', 'program studi', r.message);
  res.json(r);
}));

// ---- chatbot: pengetahuan PDF & tautan ----
async function processKnowledge(id) {
  const k = get('SELECT * FROM knowledge WHERE id=?', id);
  if (!k) return;
  run("UPDATE knowledge SET status='menunggu',status_note=NULL WHERE id=?", id);
  try {
    let text = '';
    if (k.kind === 'pdf') text = await sync.pdfText(fs.readFileSync(path.join(DIRS.priv, path.basename(k.stored))));
    else if (k.kind === 'link') {
      const r = await fetch(k.url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'SALUT-Semarang-Chatbot/1.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      text = /pdf/i.test(r.headers.get('content-type') || '') ? await sync.pdfText(buf) : buf.toString('utf8').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
    } else return;
    text = text.replace(/\s+/g, ' ').trim().slice(0, 60000);
    if (text.length < 40) throw new Error('Tidak ada teks yang dapat dibaca');
    run("UPDATE knowledge SET content=?,status='berhasil',status_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", text, `${text.length} karakter terbaca`, id);
  } catch (e) {
    run("UPDATE knowledge SET status='gagal',status_note=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", String(e.message).slice(0, 200), id);
  }
  chat.invalidate();
}
adm.post('/knowledge/pdf', need(...INFO), one, wrap(async (req, res) => {
  const f = saveUpload(req, res, DIRS.priv, ['pdf']);
  if (!f) return;
  const id = run("INSERT INTO knowledge(title,kind,stored,status) VALUES(?,?,?,'menunggu')", str(req.body.title, 150) || f.original, 'pdf', f.stored).lastInsertRowid;
  audit(req, 'unggah referensi chatbot', '#' + id, f.original);
  res.json({ ok: true, id });
  processKnowledge(id);
}));
adm.post('/knowledge/:id/process', need(...INFO), wrap(async (req, res) => {
  await processKnowledge(Number(req.params.id));
  audit(req, 'proses ulang pengetahuan', '#' + req.params.id);
  res.json({ ok: true });
}));
adm.post('/knowledge/process-all', need(...INFO), wrap(async (req, res) => {
  for (const k of all("SELECT id FROM knowledge WHERE kind IN ('pdf','link') AND active=1")) await processKnowledge(k.id);
  chat.invalidate();
  audit(req, 'perbarui semua sumber pengetahuan chatbot');
  res.json({ ok: true });
}));

// ---- chatbot: riwayat & analisis ----
function range(q) {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : '1970-01-01';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(q.to || '') ? q.to : '2999-12-31';
  return [from, to];
}
adm.get('/chat/analytics', need(...INFO), (req, res) => {
  const [from, to] = range(req.query);
  const W = "date(created_at) BETWEEN ? AND ?";
  res.json({
    visitors: get(`SELECT COUNT(DISTINCT id) c FROM chat_sessions WHERE ${W}`, from, to).c,
    conversations: get(`SELECT COUNT(*) c FROM chat_sessions WHERE ${W} AND id IN (SELECT session_id FROM chat_messages)`, from, to).c,
    answered: get(`SELECT COUNT(*) c FROM chat_messages WHERE role='bot' AND answered=1 AND ${W}`, from, to).c,
    unanswered: get(`SELECT COUNT(*) c FROM chat_messages WHERE role='bot' AND answered=0 AND ${W}`, from, to).c,
    topQuestions: all(`SELECT lower(content) q,COUNT(*) n FROM chat_messages WHERE role='user' AND ${W} GROUP BY lower(content) ORDER BY n DESC,id DESC LIMIT 10`, from, to),
    categories: all(`SELECT category c,COUNT(*) n FROM chat_messages WHERE role='bot' AND category IS NOT NULL AND ${W} GROUP BY category ORDER BY n DESC`, from, to),
    perDay: all(`SELECT date(created_at) d,COUNT(*) n FROM chat_sessions WHERE ${W} GROUP BY d ORDER BY d DESC LIMIT 31`, from, to),
    aiOn: !!process.env.ANTHROPIC_API_KEY,
  });
});
adm.get('/chat/sessions', need(...INFO), (req, res) => {
  const [from, to] = range(req.query);
  let sql = `SELECT s.id,s.created_at,s.last_at,(SELECT COUNT(*) FROM chat_messages m WHERE m.session_id=s.id) n,
    (SELECT content FROM chat_messages m WHERE m.session_id=s.id AND role='user' ORDER BY id LIMIT 1) first_q,
    (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id=s.id AND role='bot' AND answered=0) unanswered
    FROM chat_sessions s WHERE date(s.created_at) BETWEEN ? AND ? AND EXISTS(SELECT 1 FROM chat_messages m WHERE m.session_id=s.id)`;
  const args = [from, to];
  if (req.query.q) { sql += ' AND EXISTS(SELECT 1 FROM chat_messages m WHERE m.session_id=s.id AND m.content LIKE ?)'; args.push(`%${str(req.query.q, 60)}%`); }
  res.json({ rows: all(sql + ' ORDER BY s.id DESC LIMIT 300', ...args) });
});
adm.get('/chat/sessions/:id', need(...INFO), (req, res) => res.json({ messages: all('SELECT role,content,answered,category,handoff,created_at FROM chat_messages WHERE session_id=? ORDER BY id', Number(req.params.id)) }));
adm.delete('/chat/sessions/:id', need(...INFO), (req, res) => { run('DELETE FROM chat_sessions WHERE id=?', Number(req.params.id)); audit(req, 'hapus percakapan', '#' + req.params.id); res.json({ ok: true }); });
adm.post('/chat/purge', need('super'), (req, res) => {
  const days = Math.max(0, Number(req.body?.days) || 0);
  const r = run("DELETE FROM chat_sessions WHERE last_at < datetime('now', ?)", `-${days} days`);
  audit(req, 'bersihkan riwayat chatbot', `lebih dari ${days} hari`, r.changes + ' sesi');
  res.json({ ok: true, deleted: r.changes });
});
adm.get('/chat/unanswered', need(...INFO), (req, res) => res.json({ rows: all(`SELECT b.id,b.created_at,
  (SELECT content FROM chat_messages u WHERE u.session_id=b.session_id AND u.role='user' AND u.id<b.id ORDER BY u.id DESC LIMIT 1) question
  FROM chat_messages b WHERE b.role='bot' AND b.answered=0 ORDER BY b.id DESC LIMIT 200`) }));

// ---- pengguna admin (hanya super admin) ----
adm.get('/users', need('super'), (req, res) => res.json({ rows: all("SELECT id,name,email,phone,role,active,created_at FROM users WHERE role!='student' ORDER BY id") }));
adm.post('/users', need('super'), (req, res) => {
  const { name, email, password, role } = req.body || {};
  if (!['super', 'pendaftaran', 'informasi'].includes(role)) return fail(res, 400, 'Pilih peran');
  if (str(name).length < 3 || !/^\S+@\S+\.\S+$/.test(str(email))) return fail(res, 400, 'Nama dan email wajib diisi');
  if (String(password || '').length < 10) return fail(res, 400, 'Kata sandi admin minimal 10 karakter');
  try { run('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)', str(name, 100), str(email).toLowerCase(), bcrypt.hashSync(password, 10), role); } catch { return fail(res, 409, 'Email sudah dipakai'); }
  audit(req, 'tambah admin', email, role);
  res.json({ ok: true });
});
adm.put('/users/:id', need('super'), (req, res) => {
  const id = Number(req.params.id), b = req.body || {};
  if (id === req.user.id && (b.active === false || (b.role && b.role !== 'super'))) return fail(res, 400, 'Tidak bisa menurunkan atau menonaktifkan akun sendiri');
  if (b.role && ['super', 'pendaftaran', 'informasi'].includes(b.role)) run('UPDATE users SET role=? WHERE id=? AND role!=\'student\'', b.role, id);
  if (b.active != null) { run('UPDATE users SET active=? WHERE id=? AND role!=\'student\'', b.active ? 1 : 0, id); if (!b.active) run('DELETE FROM sessions WHERE user_id=?', id); }
  if (b.password) { if (String(b.password).length < 10) return fail(res, 400, 'Kata sandi admin minimal 10 karakter'); run('UPDATE users SET password_hash=? WHERE id=? AND role!=\'student\'', bcrypt.hashSync(b.password, 10), id); run('DELETE FROM sessions WHERE user_id=?', id); }
  audit(req, 'ubah admin', '#' + id);
  res.json({ ok: true });
});

adm.get('/audit', need('super'), (req, res) => res.json({ rows: all('SELECT * FROM audit_log ORDER BY id DESC LIMIT 300') }));
adm.get('/backup', need('super'), wrap(async (req, res) => {
  const name = `salut-${new Date().toISOString().slice(0, 10)}.db`;
  const file = path.join(DIRS.backup, name);
  await sqliteBackup(db, file);
  audit(req, 'unduh backup database');
  res.download(file, name);
}));

// ======================================================================
// HALAMAN
// ======================================================================
const META = {
  '/': ['SALUT Semarang Hebat — Sentra Layanan Universitas Terbuka', 'Kuliah fleksibel di Universitas Terbuka bersama SALUT Kota Semarang Hebat. Pendaftaran, program studi, biaya, dan pendampingan mahasiswa.'],
  '/profil': ['Profil SALUT Semarang Hebat', 'Mengenal SALUT Kota Semarang Hebat, sentra layanan Universitas Terbuka di Kota Semarang.'],
  '/prodi': ['Fakultas & Program Studi Universitas Terbuka', 'Daftar fakultas dan program studi Universitas Terbuka yang dapat dipilih.'],
  '/daftar': ['Pendaftaran Mahasiswa Baru UT', 'Jalur NON RPL, RPL Lulusan S1, dan RPL Belum Lulus: persyaratan dan unggah berkas online.'],
  '/biaya': ['Biaya Pendaftaran & Pendidikan UT', 'Rincian biaya pendaftaran, layanan SALUT, dan biaya kuliah per semester.'],
  '/kurikulum': ['Katalog Kurikulum Universitas Terbuka', 'Mata kuliah, SKS, dan dokumen kurikulum per program studi.'],
  '/kalender': ['Kalender Akademik Universitas Terbuka', 'Jadwal registrasi, pembayaran, tutorial, ujian, dan pengumuman nilai.'],
  '/layanan': ['Layanan Universitas Terbuka', 'Perpustakaan Digital, E-Learning, dan MyUT.'],
  '/kontak': ['Kontak & Lokasi SALUT Semarang Hebat', 'WhatsApp, Instagram, alamat, dan jam operasional admin SALUT Kota Semarang Hebat.'],
  '/akun': ['Akun Pendaftar', 'Masuk atau buat akun untuk memantau pendaftaran.'],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let tpl = null;
const pageHtml = (p) => {
  if (!tpl || process.env.NODE_ENV !== 'production') tpl = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  const [t, d] = META[p] || META['/'];
  const S = allSettings();
  const ico = S.logo_salut ? `<link rel="icon" href="/media/${esc(path.basename(S.logo_salut))}">` : '';
  return tpl.replace('<!--META-->', `<title>${esc(t)}</title><meta name="description" content="${esc(d)}"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}">${ico}`);
};

app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${req.protocol}://${req.get('host')}/sitemap.xml\n`));
app.get('/sitemap.xml', (req, res) => {
  const base = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(META).filter((p) => p !== '/akun').map((p) => `<url><loc>${base}${p}</loc></url>`).join('')}</urlset>`);
});
app.use('/admin', (req, res, next) => { res.setHeader('X-Robots-Tag', 'noindex, nofollow'); next(); });
app.use(express.static(PUBLIC, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.get('/admin', (req, res) => res.sendFile(path.join(PUBLIC, 'admin', 'index.html')));
app.get(/^\/(?!api\/|media\/).*/, (req, res) => {
  const p = req.path.replace(/\/+$/, '') || '/';
  res.status(META[p] ? 200 : 404).type('html').send(pageHtml(META[p] ? p : '/'));
});
app.use('/api', (req, res) => fail(res, 404, 'Alamat tidak ditemukan'));
app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.url, err.message);
  if (res.headersSent) return;
  fail(res, 500, 'Terjadi kesalahan di server. Coba lagi sebentar.');
});

// ---------- bootstrap admin, pencadangan, pembersihan ----------
function ensureSuperAdmin() {
  if (get("SELECT id FROM users WHERE role='super' LIMIT 1")) return;
  const email = (process.env.ADMIN_EMAIL || 'admin@salut.local').toLowerCase();
  const pass = process.env.ADMIN_PASSWORD || rid(8);
  run('INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,?)', 'Administrator', email, bcrypt.hashSync(pass, 10), 'super');
  console.log('\n=== AKUN SUPER ADMIN DIBUAT ===');
  console.log('Email    :', email);
  console.log('Kata sandi:', process.env.ADMIN_PASSWORD ? '(sesuai ADMIN_PASSWORD di .env)' : pass);
  console.log('Segera ganti kata sandi setelah masuk di /admin\n');
}
async function nightly() {
  try {
    const f = path.join(DIRS.backup, `auto-${new Date().toISOString().slice(0, 10)}.db`);
    if (!fs.existsSync(f)) await sqliteBackup(db, f);
    fs.readdirSync(DIRS.backup).filter((n) => n.startsWith('auto-')).sort().reverse().slice(14).forEach((n) => fs.rmSync(path.join(DIRS.backup, n), { force: true }));
    run('DELETE FROM sessions WHERE expires<?', Math.floor(Date.now() / 1000));
    run("DELETE FROM chat_sessions WHERE last_at < datetime('now', ?)", `-${Number(getSetting('chatbot_retention_days')) || 90} days`);
  } catch (e) { console.error('[nightly]', e.message); }
}

ensureSuperAdmin();
const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => console.log(`SALUT Semarang Hebat berjalan di http://localhost:${PORT}  (admin: /admin)`));
  sync.startScheduler();
  nightly();
  setInterval(nightly, 6 * 3600 * 1000).unref();
}
module.exports = app;
