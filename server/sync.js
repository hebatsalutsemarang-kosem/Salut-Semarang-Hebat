// Sinkronisasi fakultas & program studi dari sumber resmi UT.
// Prinsip: data valid terakhir tidak pernah dihapus otomatis. Program baru ditambahkan, program yang tidak
// lagi ditemukan hanya diberi tanda untuk ditinjau admin, dan kegagalan hanya dicatat + diberitahukan.
const { all, get, run, getSetting, setSetting } = require('./db');

const LEVEL = /^(D[1-4]|S[1-3])$/i;

function parsePrograms(text) {
  const lines = String(text).split(/\r?\n/).map((l) => l.replace(/^[\s\-•*·\d.)]+/, '').trim()).filter(Boolean);
  const facs = all('SELECT id,code,name FROM faculties');
  let currentFaculty = null;
  const found = new Map();
  for (const line of lines) {
    const f = facs.find((x) => line.toLowerCase().includes(x.name.toLowerCase()) || new RegExp(`^(fakultas\\s+)?${x.code}\\b`, 'i').test(line));
    if (f && line.length < 120) { currentFaculty = f.id; continue; }
    let m = line.match(/^(D[1-4]|S[1-3])\s+(?:PJJ\s+)?([A-Za-z][A-Za-z ,&()\/-]{3,80})$/i);
    let level, name;
    if (m) { level = m[1].toUpperCase(); name = m[2].trim(); }
    else if ((m = line.match(/^([A-Za-z][A-Za-z ,&\/-]{3,80})\s*\((D[1-4]|S[1-3])\)$/i))) { name = m[1].trim(); level = m[2].toUpperCase(); }
    else continue;
    if (!LEVEL.test(level) || /^(program|semester|tahun|jumlah|biaya)/i.test(name)) continue;
    found.set(level + '|' + name.toLowerCase(), { level, name, faculty_id: currentFaculty });
  }
  return [...found.values()];
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'SALUT-Semarang-Sync/1.0 (+sinkronisasi data publik UT)' }, signal: AbortSignal.timeout(25000), redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} dari ${url}`);
  const type = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  if (/pdf/i.test(type) || url.toLowerCase().endsWith('.pdf')) return { kind: 'text', text: await pdfText(buf) };
  if (/json/i.test(type)) return { kind: 'json', data: JSON.parse(buf.toString('utf8')) };
  const html = buf.toString('utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h\d|br|td|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ');
  return { kind: 'text', text: html };
}

async function pdfText(buf) {
  const mod = require('pdf-parse');
  if (typeof mod === 'function') return (await mod(buf)).text;
  if (mod.PDFParse) { const p = new mod.PDFParse({ data: buf }); const r = await p.getText(); return r.text; }
  throw new Error('Pustaka pembaca PDF tidak dikenali');
}

function fromJson(data) {
  // bentuk yang didukung: {faculties:[{code,name,programs:[{level,name,description,url}]}]}
  const out = [];
  for (const f of data.faculties || []) {
    let row = get('SELECT id FROM faculties WHERE lower(name)=lower(?)', f.name);
    if (!row) row = { id: run('INSERT INTO faculties(code,name,sort) VALUES(?,?,99)', f.code || null, f.name).lastInsertRowid };
    for (const p of f.programs || []) out.push({ level: String(p.level || 'S1').toUpperCase(), name: p.name, faculty_id: row.id, description: p.description, source_url: p.url });
  }
  return out;
}

let running = false;
async function runSync(trigger = 'jadwal') {
  if (running) return { ok: false, message: 'Sinkronisasi sedang berjalan' };
  running = true;
  const urls = getSetting('sync_source_urls').split(/\s+/).filter(Boolean);
  let list = [], error = null;
  try {
    if (!urls.length) throw new Error('Belum ada alamat sumber untuk disinkronkan');
    for (const u of urls) {
      const r = await fetchText(u);
      list.push(...(r.kind === 'json' ? fromJson(r.data) : parsePrograms(r.text)));
    }
    if (list.length < 3) throw new Error('Sumber tidak memuat daftar program studi yang dapat dibaca — data lama dipertahankan');
  } catch (e) {
    error = e.cause ? `Tidak dapat menjangkau sumber (${e.cause.code || e.cause.message}). Data terakhir tetap dipakai.` : (e.message || String(e));
  }
  let added = 0, missing = 0;
  if (!error) {
    const seenIds = new Set();
    for (const p of list) {
      const ex = get('SELECT id,faculty_id FROM programs WHERE level=? AND lower(name)=lower(?)', p.level, p.name);
      if (ex) {
        run('UPDATE programs SET last_seen=CURRENT_TIMESTAMP, faculty_id=COALESCE(faculty_id,?), review_note=CASE WHEN review_note LIKE ? THEN NULL ELSE review_note END WHERE id=?', p.faculty_id || null, 'Tidak ditemukan%', ex.id);
        seenIds.add(ex.id);
      } else {
        const id = run('INSERT INTO programs(faculty_id,level,name,description,source_url,origin,review_note,last_seen) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP)',
          p.faculty_id || null, p.level, p.name, p.description || null, p.source_url || urls[0], 'sync', 'Baru dari sinkronisasi — periksa deskripsi dan fakultas.').lastInsertRowid;
        seenIds.add(id); added++;
      }
    }
    if (list.length >= 10) {
      for (const r of all("SELECT id FROM programs WHERE active=1 AND origin IN ('sync','pedoman-2026')")) {
        if (!seenIds.has(r.id)) { run("UPDATE programs SET review_note='Tidak ditemukan di sumber sinkronisasi terakhir — tinjau.' WHERE id=?", r.id); missing++; }
      }
    }
  }
  run('INSERT INTO sync_log(ok,added,missing,message,source) VALUES(?,?,?,?,?)', error ? 0 : 1, added, missing,
    error || `Berhasil: ${list.length} program terbaca, ${added} baru, ${missing} perlu ditinjau (${trigger})`, urls.join(' '));
  if (!error) setSetting('last_sync_ok', new Date().toISOString());
  running = false;
  return { ok: !error, added, missing, message: error || 'Sinkronisasi selesai' };
}

function startScheduler() {
  const tick = () => {
    if (getSetting('sync_enabled') !== '1') return;
    const last = getSetting('last_sync_ok');
    if (!last || Date.now() - new Date(last).getTime() > 24 * 3600 * 1000) {
      const lastTry = get('SELECT started_at FROM sync_log ORDER BY id DESC LIMIT 1');
      if (!lastTry || Date.now() - new Date(lastTry.started_at + 'Z').getTime() > 6 * 3600 * 1000) runSync('jadwal').catch(() => {});
    }
  };
  setTimeout(tick, 15000);
  setInterval(tick, 3600 * 1000).unref();
}

module.exports = { runSync, startScheduler, parsePrograms, pdfText };
