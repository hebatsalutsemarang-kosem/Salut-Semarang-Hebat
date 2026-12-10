// Mesin chatbot Tanya SALUT KOSEM
// Alur: pesan -> cari di basis pengetahuan (database) -> jika kunci AI tersedia, AI menyusun jawaban dari
// konteks itu; jika tidak/ada gangguan, jawaban disusun langsung dari data yang sama.
const { all, get, run, allSettings } = require('./db');

const STOP = new Set(('yang dan di ke dari untuk dengan atau ini itu saya aku kak kakak mau ingin tanya nanya apa apakah bagaimana gimana ' +
  'bisa nggak gak tidak ga kalau kalo jika adalah ada itu ya dong deh sih nih tolong mohon dulu lagi sudah udah akan pada oleh karena bila saja aja ' +
  'berapa kapan dimana mana siapa kenapa boleh harus perlu cara').split(' '));

const CANON = [
  [/daftar|mendaftar|pendaftaran|registrasi ulang|calon mahasiswa|maba/, 'daftar'],
  [/biaya|bayar|harga|ukt|spp|tarif|uang|murah|mahal|cicil/, 'biaya'],
  [/jurusan|prodi|program|studi|fakultas|fkip|feb|fst|fhisip|fisip/, 'prodi'],
  [/syarat|berkas|dokumen|persyaratan|ktp|ijazah|transkrip|legalisir|foto/, 'syarat'],
  [/jadwal|kalender|tanggal|semester|akademik/, 'jadwal'],
  [/ujian|uas|uts|ujian/, 'ujian'],
  [/nilai|hasil/, 'nilai'],
  [/kurikulum|katalog|matkul|sks|mata/, 'kurikulum'],
  [/admin|whatsapp|kontak|hubungi|alamat|lokasi|jam|buka|instagram|telepon/, 'kontak'],
  [/rpl|pindah|transfer|konversi|lanjut/, 'rpl'],
  [/perpustakaan|pustaka|elearning|e-learning|myut|tutorial|online/, 'layanan'],
  [/salut|kosem|semarang/, 'salut'],
];

function stem(w) {
  let x = w;
  x = x.replace(/(kan|an|i)$/, (m) => (x.length - m.length >= 4 ? '' : m));
  x = x.replace(/^(per|pen|pem|mem|men|meng|ber|ter|di|me)/, (m) => (x.length - m.length >= 4 ? '' : m));
  return x;
}

function tokens(text) {
  const raw = String(text || '').toLowerCase().replace(/[^a-z0-9À-ɏ\s-]/g, ' ').split(/\s+/).filter(Boolean);
  const out = [];
  for (let w of raw) {
    w = w.replace(/(nya|lah|kah)$/, '');
    if (w.length < 2 || STOP.has(w)) continue;
    if (/^(salut|kosem|semarang|hebat)$/.test(w)) { out.push('#salut'); continue; }
    out.push(w);
    const st = stem(w);
    if (st !== w) out.push(st);
    for (const [re, c] of CANON) if (re.test(w)) out.push('#' + c);
  }
  return out;
}

// ---------- basis pengetahuan ----------
let cache = null, cacheAt = 0;
const invalidate = () => { cache = null; };

const rp = (n) => String(n || '');
function buildChunks() {
  const S = allSettings();
  const chunks = [];
  const add = (cat, title, text, link, weight = 1) => chunks.push({ cat, title, text, link, weight, tk: new Set(tokens(title + ' ' + text)), tt: new Set(tokens(title)) });

  // profil dan kontak
  add('SALUT', 'Profil SALUT Kota Semarang Hebat', `${S.profile_text}\nLayanan: ${S.profile_services.split('\n').filter(Boolean).join('; ')}.`, { label: 'Profil SALUT', href: '/profil' });
  add('Kontak', 'Kontak, alamat, jam operasional admin SALUT',
    `WhatsApp admin: ${S.wa}. Instagram: @${S.instagram}. Alamat: ${S.address}. Jam operasional: ${S.hours}.`, { label: 'Kontak SALUT', href: '/kontak' });

  // fakultas dan prodi
  const facs = all('SELECT * FROM faculties ORDER BY sort,name');
  for (const f of facs) {
    const ps = all('SELECT level,name FROM programs WHERE faculty_id=? AND active=1 ORDER BY level,name', f.id);
    if (ps.length) add('Program Studi', `${f.name} (${f.code || ''}) daftar program studi`, ps.map((p) => `${p.level} ${p.name}`).join('; ') + '.', { label: 'Fakultas & Program Studi', href: '/prodi' });
  }
  for (const p of all('SELECT p.*, f.name fname, f.code fcode FROM programs p LEFT JOIN faculties f ON f.id=p.faculty_id WHERE p.active=1')) {
    add('Program Studi', `${p.level} ${p.name}`,
      `Program studi ${p.level} ${p.name}${p.fname ? ' di ' + p.fname + ' (' + p.fcode + ')' : ''}. ${p.description || ''}`.trim(),
      { label: `Lihat ${p.name}`, href: '/prodi?q=' + encodeURIComponent(p.name) });
  }

  // biaya
  const catName = { admin: 'Biaya pendaftaran dan layanan SALUT', sipas: 'Biaya kuliah paket SIPAS NON TTM (tanpa tutorial tatap muka) per semester',
    nonsistem: 'Biaya kuliah Non-Sistem Paket', pgsd: 'Biaya kuliah S1 PGSD dan PGPAUD FKIP per semester' };
  for (const [k, title] of Object.entries(catName)) {
    const rows = all('SELECT * FROM fees WHERE category=? AND visible=1 ORDER BY sort', k);
    if (rows.length) add('Biaya', title, rows.map((r) => `${r.name}: ${r.amount_text}${r.note ? ' (' + r.note + ')' : ''}`).join('\n'), { label: 'Rincian biaya', href: k === 'admin' ? '/biaya#pendaftaran' : '/biaya' });
  }

  // persyaratan
  const trackName = { non_rpl: 'NON RPL', rpl_s1: 'RPL Lulusan S1', rpl_belum: 'RPL Belum Lulus' };
  for (const [k, n] of Object.entries(trackName)) {
    const rows = all('SELECT * FROM requirements WHERE track=? AND visible=1 ORDER BY sort', k);
    if (rows.length) add('Pendaftaran', `Persyaratan berkas pendaftaran ${n}`, rows.map((r, i) => `${i + 1}. ${r.label}${r.description ? ' — ' + r.description : ''}`).join('\n'), { label: `Pendaftaran ${n}`, href: '/daftar?jalur=' + k });
  }
  add('Pendaftaran', 'Cara mendaftar dan alur pendaftaran mahasiswa baru',
    'Alur: 1) buat akun di website, 2) pilih jalur (NON RPL, RPL Lulusan S1, atau RPL Belum Lulus), 3) isi data, 4) unggah semua berkas persyaratan (PDF/JPG/JPEG/PNG), 5) kirim pendaftaran, 6) admin memeriksa berkas dan status bisa dipantau dari akun. Berkas yang perlu diperbaiki akan diberi catatan dan bisa diunggah ulang.',
    { label: 'Mulai pendaftaran', href: '/daftar' });

  // kalender
  const evs = all('SELECT * FROM events ORDER BY start_date');
  const byGroup = {};
  for (const e of evs) (byGroup[`${e.academic_year}${e.semester ? ' ' + e.semester : ''}`] ||= []).push(e);
  for (const [g, list] of Object.entries(byGroup)) {
    add('Akademik', `Kalender akademik ${g}`, list.map((e) => `${e.start_date}${e.end_date ? ' s.d. ' + e.end_date : ''}: ${e.title}${e.category ? ' [' + e.category + ']' : ''}`).join('\n'), { label: 'Kalender akademik', href: '/kalender' });
  }
  if (!evs.length) add('Akademik', 'Kalender akademik jadwal ujian registrasi', 'Jadwal kegiatan akademik belum dimasukkan ke website. Kakak dapat melihat kalender resmi di situs Universitas Terbuka atau menanyakan ke admin.', { label: 'Kalender akademik', href: '/kalender' });

  // kurikulum
  for (const p of all('SELECT p.id,p.name,p.level,(SELECT COUNT(*) FROM courses c WHERE c.program_id=p.id) n FROM programs p WHERE p.active=1')) {
    if (p.n) {
      const cs = all('SELECT code,name,sks,semester FROM courses WHERE program_id=? ORDER BY semester,code LIMIT 40', p.id);
      add('Kurikulum', `Kurikulum ${p.level} ${p.name}`, cs.map((c) => `${c.code || ''} ${c.name} (${c.sks || '?'} SKS${c.semester ? ', smt ' + c.semester : ''})`).join('; '), { label: 'Katalog kurikulum', href: '/kurikulum?prodi=' + p.id });
    }
  }

  // layanan
  for (const s of all('SELECT * FROM services ORDER BY sort')) add('Layanan UT', s.title, `${s.description || ''} Tautan resmi: ${s.url || '-'}`, { label: s.title, href: s.url || '/layanan', external: true });

  // FAQ (bobot lebih tinggi)
  for (const f of all('SELECT * FROM faqs WHERE active=1')) add(f.category || 'FAQ', f.question, f.answer, null, 1.3);

  // sumber pengetahuan tambahan
  for (const k of all("SELECT * FROM knowledge WHERE active=1 AND status IN ('aktif','berhasil')")) {
    const body = (k.content || '').trim();
    if (!body && k.url) { add('Sumber resmi', k.title, `Sumber informasi: ${k.url}`, { label: k.title, href: k.url, external: true }); continue; }
    for (let i = 0; i < body.length; i += 700) {
      add('Sumber resmi', k.title, body.slice(i, i + 800), k.url ? { label: k.title, href: k.url, external: true } : null, 1.2);
    }
  }
  return chunks;
}

function chunksNow() {
  if (!cache || Date.now() - cacheAt > 30000) { cache = buildChunks(); cacheAt = Date.now(); }
  return cache;
}

function search(query, k = 5) {
  const q = tokens(query);
  if (!q.length) return [];
  const qs = new Set(q);
  const df = new Map();
  const cs = chunksNow();
  for (const c of cs) for (const t of c.tk) df.set(t, (df.get(t) || 0) + 1);
  const scored = cs.map((c) => {
    let s = 0, real = 0, concept = 0;
    for (const t of qs) {
      if (!c.tk.has(t)) continue;
      const idf = Math.log(1 + cs.length / (df.get(t) || 1));
      const isC = t[0] === '#';
      if (isC) concept++; else if (idf > 0.9) real++;
      s += idf * (isC ? 0.6 : 1) * (c.tt.has(t) ? 2 : 1);
    }
    // satu kata konsep saja (mis. "harga") tidak cukup untuk dianggap relevan
    const queryHasReal = [...qs].some((t) => t[0] !== '#');
    const ok = real >= 1 || concept >= 2 || (!queryHasReal && concept >= 1);
    const demote = qs.has('#biaya') && c.cat === 'Program Studi' ? 0.45 : 1;
    return { c, ok, s: ok ? (s * c.weight * demote) / Math.sqrt(qs.size) : 0 };
  }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  return scored.slice(0, k);
}

// ---------- fallback tanpa AI ----------
const SUGG = {
  Pendaftaran: ['Apa bedanya NON RPL dan RPL?', 'Berapa biaya pendaftaran?', 'Jam operasional admin'],
  Biaya: ['Syarat pendaftaran NON RPL', 'Apa saja layanan SALUT?', 'Hubungi admin'],
  'Program Studi': ['Berapa biaya kuliahnya?', 'Bagaimana cara mendaftar?', 'Katalog kurikulum'],
  Akademik: ['Layanan Universitas Terbuka', 'Bagaimana cara mendaftar?'],
  Kontak: ['Bagaimana cara mendaftar?', 'Biaya pendaftaran'],
};
const DEFAULT_SUGG = ['Bagaimana cara mendaftar?', 'Biaya kuliah', 'Program studi apa saja?'];

function composeFallback(msg, hits, S) {
  const top = hits[0];
  const faq = hits.find((h) => h.c.weight > 1.25 && h.c.weight < 1.4 && h.s >= top.s * 0.95);
  const pick = faq || top;
  let text;
  if (pick.c.weight > 1.25 && pick.c.weight < 1.4) text = pick.c.text;
  else {
    const extra = hits.slice(1, 3).filter((h) => h.c.cat === pick.c.cat && h.c.title !== pick.c.title && h.s >= pick.s * 0.7 && h.c.cat !== 'Program Studi');
    text = `${pick.c.title}:\n${pick.c.text}` + extra.map((e) => `\n\n${e.c.title}:\n${e.c.text}`).join('');
  }
  if (text.length > 560) {
    const keep = [];
    let n = 0;
    for (const line of text.split('\n')) { if (n + line.length > 520 && keep.length >= 3) break; keep.push(line); n += line.length + 1; }
    text = keep.join('\n') + '\n…selengkapnya ada di halaman terkait.';
  }
  const links = [];
  for (const h of [pick, ...hits.slice(1, 3)]) if (h.c.link && !links.some((l) => l.href === h.c.link.href || l.label === h.c.link.label)) links.push(h.c.link);
  return { text: `Berikut yang aku temukan ya, Kak.\n\n${text}`, links: links.slice(0, 2), cat: pick.c.cat };
}

const rx = {
  greet: /^(halo|hai|hi|hello|assalamualaikum|selamat (pagi|siang|sore|malam)|permisi|p)\b[\s!.]*$/i,
  thanks: /\b(terima ?kasih|makasih|thanks|thx|oke makasih|sip)\b/i,
  human: /(\b(hubungi|bicara|ngobrol|chat|telepon|telpon|minta)\b.*\b(admin|petugas|manusia|cs|operator)\b)|\b(customer service|orang asli|manusia asli|bicara langsung)\b|^\s*(admin|cs)\s*[?!.]*$/i,
};

// ---------- panggilan AI ----------
async function askAI(S, history, msg, hits) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const ctx = hits.map((h, i) => `[${i + 1}] (${h.c.cat}) ${h.c.title}\n${h.c.text.slice(0, 900)}`).join('\n\n') || '(tidak ada data yang cocok)';
  const system = `Kamu adalah "${S.chatbot_name}", asisten virtual AI milik SALUT Kota Semarang Hebat (Sentra Layanan Universitas Terbuka). Kamu BUKAN admin manusia dan harus jujur kalau ditanya.
Aturan:
- Jawab hanya dari KONTEKS di bawah. Jangan mengarang biaya, jadwal, program studi, atau persyaratan.
- Jika konteks tidak cukup, katakan informasinya belum dapat dipastikan, sarankan menghubungi admin, dan akhiri jawaban dengan penanda [[ADMIN]].
- Bedakan informasi resmi UT dengan layanan internal SALUT bila relevan.
- Bahasa Indonesia yang ramah dan natural, sapaan "Kak" secukupnya, ringkas (maksimal sekitar 120 kata), boleh pakai daftar singkat.
- Jangan pernah meminta KTP, ijazah, transkrip, atau data pribadi lewat chat; arahkan mengunggah lewat formulir pendaftaran di akun.
- Jangan menampilkan data pribadi mahasiswa atau dokumen pengguna lain.
- Bila sesuai, ajukan satu pertanyaan lanjutan yang relevan.

KONTEKS:
${ctx}`;
  const messages = [...history.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content })), { role: 'user', content: msg }];
  // pesan harus diawali "user" dan bergantian
  while (messages.length && messages[0].role !== 'user') messages.shift();
  const clean = [];
  for (const m of messages) if (!clean.length || clean[clean.length - 1].role !== m.role) clean.push(m); else clean[clean.length - 1].content += '\n' + m.content;
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: process.env.CHAT_MODEL || 'claude-haiku-5-5', max_tokens: 600, system, messages: clean }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error('AI ' + res.status);
  const data = await res.json();
  return (data.content || []).map((b) => b.text || '').join('').trim() || null;
}

function redact(t) {
  return String(t).replace(/\d[\d\s.-]{8,}\d/g, '[nomor disembunyikan]').slice(0, 500);
}

async function answer(token, rawText) {
  const S = allSettings();
  if (S.chatbot_enabled !== '1') return { reply: 'Chatbot sedang tidak aktif. Silakan hubungi admin lewat WhatsApp ya, Kak.', handoff: true, links: [], suggestions: [] };
  const text = String(rawText || '').trim().slice(0, 500);
  if (!text) return { reply: 'Ketik pertanyaanmu dulu ya, Kak.', links: [], suggestions: DEFAULT_SUGG };

  let sess = get('SELECT * FROM chat_sessions WHERE token=?', token);
  if (!sess) { run('INSERT INTO chat_sessions(token) VALUES(?)', token); sess = get('SELECT * FROM chat_sessions WHERE token=?', token); }
  run('UPDATE chat_sessions SET last_at=CURRENT_TIMESTAMP WHERE id=?', sess.id);
  const history = all('SELECT role,content FROM chat_messages WHERE session_id=? ORDER BY id DESC LIMIT 8', sess.id).reverse();
  const personal = /\d{16}/.test(text.replace(/[\s.-]/g, ''));
  run('INSERT INTO chat_messages(session_id,role,content) VALUES(?,?,?)', sess.id, 'user', redact(text));

  let out;
  if (personal) {
    out = { reply: 'Eits, jangan kirim nomor KTP atau data pribadi lewat chat ya, Kak. Dokumen dan data pribadi cukup diunggah lewat formulir pendaftaran di akunmu supaya aman.', answered: true, cat: 'Keamanan', links: [{ label: 'Pendaftaran', href: '/daftar' }] };
  } else if (rx.greet.test(text)) {
    out = { reply: 'Halo, Kak! Mau tanya soal pendaftaran, biaya, atau program studi? Tinggal ketik aja.', answered: true, cat: 'Sapaan', links: [] };
  } else if (rx.thanks.test(text) && text.length < 40) {
    out = { reply: S.chatbot_closing, answered: true, cat: 'Sapaan', links: [] };
  } else if (rx.human.test(text) && text.length < 80) {
    out = { reply: S.chatbot_handoff_text, answered: true, cat: 'Kontak', handoff: true, links: [] };
  } else {
    let query = text;
    if (tokens(text).length < 3) {
      const prevUser = [...history].reverse().find((m) => m.role === 'user');
      if (prevUser) query = prevUser.content + ' ' + text;
    }
    const hits = search(query);
    const confident = hits.length && hits[0].s >= 2.2;
    let reply = null, handoff = false, answered = !!confident, cat = hits[0]?.c.cat || null;
    try { reply = await askAI(S, history, text, hits.slice(0, 6)); } catch (e) { console.error('[chat] AI gagal, pakai jawaban dari data:', e.message); }
    if (reply) {
      if (/\[\[ADMIN\]\]/.test(reply)) { handoff = true; answered = false; }
      else answered = true;
      reply = reply.replace(/\[\[ADMIN\]\]/g, '').trim();
      out = { reply, answered, handoff, cat, links: hits.slice(0, 2).map((h) => h.c.link).filter(Boolean).filter((l, i, a) => a.findIndex((x) => x.href === l.href) === i) };
    } else if (confident) {
      const f = composeFallback(text, hits, S);
      out = { reply: f.text, answered: true, cat: f.cat, links: f.links };
    } else {
      out = { reply: `Untuk pertanyaan ini aku belum bisa memastikan jawabannya, Kak, dan aku tidak mau asal menjawab. ${S.chatbot_handoff_text}`, answered: false, handoff: true, cat, links: [] };
    }
  }
  run('INSERT INTO chat_messages(session_id,role,content,answered,category,handoff) VALUES(?,?,?,?,?,?)', sess.id, 'bot', out.reply, out.answered ? 1 : 0, out.cat || null, out.handoff ? 1 : 0);
  return {
    reply: out.reply, links: out.links || [], handoff: !!out.handoff,
    suggestions: out.handoff ? [] : SUGG[out.cat] || DEFAULT_SUGG,
  };
}

module.exports = { answer, invalidate, search, tokens };
