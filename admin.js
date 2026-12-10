(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = async (url, opts = {}) => {
  const r = await fetch(url, { credentials: 'same-origin', ...opts });
  let d = {};
  try { d = await r.json(); } catch { /* bukan JSON */ }
  if (!r.ok) throw Object.assign(new Error(d.error || 'Terjadi kesalahan'), { data: d, status: r.status });
  return d;
};
const send = (url, body, method = 'POST') => api(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
const toast = (m, err) => { const d = document.createElement('div'); d.textContent = m; if (err) d.className = 'err'; $('#toast').appendChild(d); setTimeout(() => d.remove(), 3600); };
const fail = (er) => toast(er.message || 'Terjadi kesalahan', true);
const fmtDT = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
const TRACKS = { non_rpl: 'NON RPL', rpl_s1: 'RPL Lulusan S1', rpl_belum: 'RPL Belum Lulus' };
const ST = { draft: ['Draft', ''], dikirim: ['Menunggu pemeriksaan', 'y'], diperiksa: ['Sedang diperiksa', 'b'], perlu_perbaikan: ['Perlu perbaikan', 'bad'], lengkap: ['Berkas lengkap', 'ok'], ditolak: ['Ditolak', 'bad'] };
const DST = { menunggu: ['Menunggu pemeriksaan', 'y'], perlu_perbaikan: ['Perlu perbaikan', 'bad'], diterima: ['Diterima', 'ok'] };
const chip = (map, k) => `<span class="chip ${(map[k] || ['', ''])[1]}">${e((map[k] || [k])[0])}</span>`;
const ROLE = { super: 'Super Admin', pendaftaran: 'Admin Pendaftaran', informasi: 'Admin Informasi' };

let me = null, stats = null, page = 'home';

// ---------------------------------------------------------------- dialog
function modal(title, bodyHtml, { wide, foot = '' } = {}) {
  const d = document.createElement('dialog');
  if (wide) d.className = 'wide';
  d.innerHTML = `<div class="dh"><h2>${e(title)}</h2><button class="xbtn" aria-label="Tutup" data-x>✕</button></div><div class="db">${bodyHtml}</div>${foot ? `<div class="df">${foot}</div>` : ''}`;
  document.body.appendChild(d);
  d.querySelector('[data-x]').onclick = () => d.close();
  d.addEventListener('close', () => d.remove());
  d.showModal();
  return d;
}
const confirmBox = (msg) => confirm(msg);

// ---------------------------------------------------------------- form generik
function fieldHtml(f, v) {
  const val = v ?? f.def ?? '';
  const id = 'f_' + f.k;
  const lab = (inner) => `<label class="f" for="${id}">${e(f.l)}${f.help ? ` <small>${e(f.help)}</small>` : ''}${inner}</label>`;
  if (f.t === 'textarea') return lab(`<textarea id="${id}" name="${f.k}" ${f.req ? 'required' : ''} rows="${f.rows || 4}">${e(val)}</textarea>`);
  if (f.t === 'select') return lab(`<select id="${id}" name="${f.k}" ${f.req ? 'required' : ''}>${f.nullable ? '<option value="">—</option>' : ''}${(typeof f.opts === 'function' ? f.opts() : f.opts).map(([a, b]) => `<option value="${e(a)}" ${String(a) === String(val) ? 'selected' : ''}>${e(b)}</option>`).join('')}</select>`);
  if (f.t === 'bool') return `<label class="f" style="display:flex;gap:.6rem;align-items:center"><input type="checkbox" name="${f.k}" style="width:auto;margin:0" ${(v ?? f.def ?? 1) ? 'checked' : ''}> ${e(f.l)}${f.help ? ` <small>${e(f.help)}</small>` : ''}</label>`;
  return lab(`<input id="${id}" name="${f.k}" type="${f.t || 'text'}" value="${e(val)}" ${f.req ? 'required' : ''} ${f.t === 'number' ? 'step="1"' : ''}>`);
}
function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.k];
    if (!el) continue;
    out[f.k] = f.t === 'bool' ? el.checked : el.value;
  }
  return out;
}

// ---------------------------------------------------------------- halaman daftar (CRUD generik)
function crudPage(main, cfg) {
  let rows = [], filter = {};
  main.innerHTML = `<div class="top"><div><h1>${e(cfg.title)}</h1><p>${e(cfg.desc || '')}</p></div><div class="btns">${cfg.extra || ''}<button class="btn y" id="add">Tambah</button></div></div>
    ${cfg.filters ? `<div class="filters">${cfg.filters.map((f) => `<label class="f" style="margin:0">${e(f.l)}${f.t === 'select' ? `<select data-fk="${f.k}"><option value="">Semua</option>${(typeof f.opts === 'function' ? f.opts() : f.opts).map(([a, b]) => `<option value="${e(a)}">${e(b)}</option>`).join('')}</select>` : `<input data-fk="${f.k}" type="search" placeholder="Cari…">`}</label>`).join('')}</div>` : ''}
    <div class="panel" style="padding:0;overflow:auto"><div id="tbl"></div></div>${cfg.after ? '<div id="after"></div>' : ''}`;
  const load = async () => {
    const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    try { rows = (await api(`/api/admin/r/${cfg.res}?${qs}`)).rows; } catch (er) { return fail(er); }
    $('#tbl').innerHTML = rows.length ? `<table class="dt"><thead><tr>${cfg.cols.map((c) => `<th>${e(c.l)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r) => `<tr>${cfg.cols.map((c) => `<td>${c.f ? c.f(r) : e(r[c.k])}</td>`).join('')}<td class="act"><button class="btn sm ghost" data-ed="${r.id}">Ubah</button> <button class="btn sm danger" data-del="${r.id}">Hapus</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="margin:1rem"><b>Belum ada data</b>Klik “Tambah” untuk mulai mengisi.</div>';
    $$('[data-ed]').forEach((b) => (b.onclick = () => edit(rows.find((r) => r.id === Number(b.dataset.ed)))));
    $$('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirmBox('Hapus data ini? Tindakan ini tidak bisa dibatalkan.')) return; try { await api(`/api/admin/r/${cfg.res}/${b.dataset.del}`, { method: 'DELETE' }); toast('Data dihapus'); load(); } catch (er) { fail(er); } }));
    cfg.onLoad && cfg.onLoad(rows);
  };
  const edit = (row) => {
    const d = modal(row ? 'Ubah data' : 'Tambah data', `<form id="cf" novalidate><div id="cferr"></div>${cfg.fields.map((f) => fieldHtml(f, row ? row[f.k] : (filter[f.k] || undefined))).join('')}</form>`, { foot: '<button class="btn ghost" data-x2>Batal</button><button class="btn b" id="save">Simpan</button>' });
    d.querySelector('[data-x2]').onclick = () => d.close();
    d.querySelector('#save').onclick = async () => {
      const body = readForm(d.querySelector('#cf'), cfg.fields);
      try { await send(row ? `/api/admin/r/${cfg.res}/${row.id}` : `/api/admin/r/${cfg.res}`, body, row ? 'PUT' : 'POST'); d.close(); toast('Tersimpan'); load(); } catch (er) { d.querySelector('#cferr').innerHTML = `<div class="alert err">${e(er.message)}</div>`; }
    };
  };
  $('#add').onclick = () => edit(null);
  $$('[data-fk]').forEach((el) => (el[el.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { filter[el.dataset.fk] = el.value; clearTimeout(load.t); load.t = setTimeout(load, 200); }));
  load();
  if (cfg.after) cfg.after($('#after'), load);
  return { load, edit };
}

// ---------------------------------------------------------------- unggah aset
function assetBox(label, kind, current, accept, hint) {
  const isPdf = kind === 'academic_calendar_pdf';
  return `<div class="assetbox" data-asset="${kind}"><b style="color:var(--ink)">${e(label)}</b>${current ? (isPdf ? `<a href="/media/${e(current)}" target="_blank" rel="noopener">Lihat berkas saat ini</a>` : `<img src="/media/${e(current)}" alt="${e(label)}">`) : '<span class="muted small">Belum diunggah</span>'}
    <div class="acts" style="display:flex;gap:.5rem;flex-wrap:wrap"><label class="btn sm y" style="cursor:pointer">${current ? 'Ganti' : 'Unggah'}<input class="hid" type="file" accept="${accept}"></label>${current ? '<button class="btn sm danger" data-rm>Hapus</button>' : ''}</div><span class="small muted">${e(hint)}</span></div>`;
}
function bindAssets(root, reload) {
  $$('[data-asset]', root).forEach((box) => {
    const kind = box.dataset.asset;
    box.querySelector('input[type=file]').onchange = async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      const fd = new FormData(); fd.append('file', f);
      try { await api('/api/admin/asset/' + kind, { method: 'POST', body: fd }); toast('Berkas diunggah'); reload(); } catch (er) { fail(er); }
    };
    const rm = box.querySelector('[data-rm]');
    if (rm) rm.onclick = async () => { if (!confirmBox('Hapus berkas ini?')) return; try { await api('/api/admin/asset/' + kind, { method: 'DELETE' }); toast('Dihapus'); reload(); } catch (er) { fail(er); } };
  });
}

// ---------------------------------------------------------------- halaman pengaturan (formulir)
function settingsPage(main, title, desc, groups, assets = []) {
  const draw = async () => {
    const { settings: s } = await api('/api/admin/settings');
    main.innerHTML = `<div class="top"><div><h1>${e(title)}</h1><p>${e(desc)}</p></div></div>
      ${assets.length ? `<div class="panel"><h2>Gambar dan berkas</h2><div class="grid g2">${assets.map((a) => assetBox(a[0], a[1], s[a[1]], a[2], a[3])).join('')}</div></div>` : ''}
      <form id="sf" class="panel" novalidate>${groups.map((f) => fieldHtml(f, s[f.k])).join('')}<button class="btn b" type="submit">Simpan perubahan</button></form>`;
    bindAssets(main, draw);
    $('#sf').onsubmit = async (ev) => {
      ev.preventDefault();
      const body = {};
      for (const f of groups) { const el = ev.target.elements[f.k]; body[f.k] = f.t === 'bool' ? (el.checked ? '1' : '0') : el.value; }
      try { await send('/api/admin/settings', body, 'PUT'); toast('Perubahan disimpan'); } catch (er) { fail(er); }
    };
  };
  draw();
}

// ---------------------------------------------------------------- halaman
const pages = {};

pages.home = async (main) => {
  stats = await api('/api/admin/stats');
  const s = stats;
  const isReg = ['super', 'pendaftaran'].includes(me.role), isInfo = ['super', 'informasi'].includes(me.role);
  main.innerHTML = `<div class="top"><div><h1>Halo, ${e(me.name)}</h1><p>${e(ROLE[me.role])} · ringkasan hari ini</p></div></div>
    <div class="stats">${isReg ? `<div class="stat ${s.newApplicants ? 'hot' : ''}"><b>${s.newApplicants}</b><span>Pendaftaran baru belum dibuka</span></div><div class="stat"><b>${s.applicants}</b><span>Total calon mahasiswa</span></div><div class="stat"><b>${s.pendingDocs}</b><span>Berkas menunggu pemeriksaan</span></div>` : ''}
    <div class="stat"><b>${s.messages}</b><span>Pesan kontak belum ditangani</span></div>${isInfo ? `<div class="stat"><b>${s.chatToday}</b><span>Percakapan chatbot hari ini</span></div><div class="stat ${s.unanswered ? 'hot' : ''}"><b>${s.unanswered}</b><span>Pertanyaan chatbot belum terjawab</span></div>` : ''}</div>
    ${isReg ? `<div class="panel"><h2>Status pendaftaran</h2><div class="btns">${Object.entries(ST).map(([k, v]) => `<span class="chip ${v[1]}">${v[0]}: <b>${s.byStatus[k] || 0}</b></span>`).join('')}</div>
      <div class="btns" style="margin-top:.8rem">${s.byTrack.map((t) => `<span class="chip b">${TRACKS[t.track]}: <b>${t.c}</b></span>`).join('') || '<span class="muted small">Belum ada pendaftar.</span>'}</div></div>` : ''}
    ${isInfo ? `<div class="panel"><h2>Sinkronisasi program studi</h2>${s.lastSync ? `<p class="small">${s.lastSync.ok ? '<span class="chip ok">Berhasil</span>' : '<span class="chip bad">Gagal</span>'} ${fmtDT(s.lastSync.started_at)}: ${e(s.lastSync.message)}</p>` : '<p class="small muted">Belum pernah dijalankan.</p>'}<button class="btn sm" data-go="sync">Buka sinkronisasi</button></div>
      <div class="panel"><h2>Mode chatbot</h2><p class="small" style="margin:0">${s.aiOn ? '<span class="chip ok">AI aktif</span> Jawaban disusun oleh AI dari basis pengetahuan website.' : '<span class="chip y">Mode data</span> Kunci API AI belum diisi di server. Chatbot tetap menjawab dari data website (FAQ, biaya, persyaratan, dan lainnya). Isi <code>ANTHROPIC_API_KEY</code> di file <code>.env</code> untuk mengaktifkan AI.'}</p></div>` : ''}`;
  $$('[data-go]', main).forEach((b) => (b.onclick = () => nav(b.dataset.go)));
};

pages.applicants = async (main) => {
  let filt = { status: '', track: '', q: '' };
  main.innerHTML = `<div class="top"><div><h1>Data pendaftar</h1><p>Periksa berkas dan ubah status pendaftaran.</p></div><a class="btn" href="/api/admin/applicants/export.xlsx">Ekspor ke Excel</a></div>
    <div class="filters"><label class="f" style="margin:0">Status<select data-f="status"><option value="">Semua</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
    <label class="f" style="margin:0">Jalur<select data-f="track"><option value="">Semua</option>${Object.entries(TRACKS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label class="f" style="margin:0">Cari<input data-f="q" type="search" placeholder="Nama, email, atau HP"></label></div><div class="panel" style="padding:0;overflow:auto" id="tbl"></div>`;
  const load = async () => {
    const { rows } = await api('/api/admin/applicants?' + new URLSearchParams(Object.entries(filt).filter(([, v]) => v)));
    $('#tbl').innerHTML = rows.length ? `<table class="dt"><thead><tr><th>Nama</th><th>Jalur</th><th>Program studi</th><th>Berkas</th><th>Status</th><th>Dikirim</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr class="${!r.seen && r.status !== 'draft' ? 'new' : ''}"><td><b>${e(r.full_name || '-')}</b><br><span class="small muted">${e(r.email)}${r.phone ? ' · ' + e(r.phone) : ''}</span></td><td>${e(r.track_label)}</td><td>${r.program_name ? e(r.program_level + ' ' + r.program_name) : '-'}</td><td>${r.docs}/${r.total} <span class="small muted">(${r.accepted} diterima)</span></td><td>${chip(ST, r.status)}</td><td class="small">${fmtDT(r.submitted_at)}</td><td class="act"><button class="btn sm" data-open="${r.id}">Periksa</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="margin:1rem"><b>Belum ada pendaftar</b>Data akan muncul setelah calon mahasiswa membuat akun dan memilih jalur.</div>';
    $$('[data-open]').forEach((b) => (b.onclick = () => detail(Number(b.dataset.open), load)));
  };
  $$('[data-f]').forEach((el) => (el[el.tagName === 'SELECT' ? 'onchange' : 'oninput'] = () => { filt[el.dataset.f] = el.value; clearTimeout(load.t); load.t = setTimeout(load, 200); }));
  load();
};
async function detail(id, after) {
  const d = modal('Pemeriksaan pendaftaran', '<div class="boot">Memuat…</div>', { wide: true });
  const draw = async () => {
    const { application: a, items } = await api('/api/admin/applicants/' + id);
    d.querySelector('.db').innerHTML = `<dl class="kv"><dt>Nama</dt><dd>${e(a.full_name || '-')}</dd><dt>Email</dt><dd>${e(a.email)}</dd><dt>No. HP</dt><dd>${e(a.phone || '-')}</dd><dt>Jalur</dt><dd>${e(a.track_label)}</dd><dt>Program studi</dt><dd>${a.program_name ? e(a.program_level + ' ' + a.program_name) : '-'}</dd><dt>Pendidikan terakhir</dt><dd>${e(a.last_education || '-')}</dd><dt>Status</dt><dd>${chip(ST, a.status)}</dd></dl>
      <h3 style="margin:1.2rem 0 .6rem">Berkas</h3><div class="grid">${items.map((i) => `<div class="doc ${i.doc?.status === 'perlu_perbaikan' ? 'bad' : i.doc?.status === 'diterima' ? 'ok' : ''}"><div class="top" style="margin:0"><b style="color:var(--ink)">${e(i.label)}</b>${i.doc ? chip(DST, i.doc.status) : '<span class="chip mute">Belum diunggah</span>'}</div>
        ${i.doc ? `<div class="small">${e(i.doc.original)} · ${Math.round(i.doc.size / 1024)} KB · ${fmtDT(i.doc.uploaded_at)}</div>${i.doc.reason ? `<div class="alert err" style="margin:0">Alasan: ${e(i.doc.reason)}</div>` : ''}
          <div class="acts"><a class="btn sm" href="/api/admin/docs/${i.doc.id}/file" target="_blank" rel="noopener">Buka</a><a class="btn sm ghost" href="/api/admin/docs/${i.doc.id}/file?dl=1">Unduh</a><button class="btn sm b" data-ok="${i.doc.id}">Setujui</button><button class="btn sm danger" data-no="${i.doc.id}">Tolak / minta unggah ulang</button></div><div data-reason="${i.doc.id}"></div>` : ''}</div>`).join('')}</div>
      <h3 style="margin:1.5rem 0 .6rem">Status pendaftaran</h3><div class="row c2"><label class="f">Ubah status<select id="st">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label class="f">Catatan untuk pendaftar<input id="nt" value="${e(a.admin_note || '')}" maxlength="1000"></label></div><button class="btn b" id="sv">Simpan status</button>`;
    $$('[data-ok]', d).forEach((b) => (b.onclick = async () => { try { await send('/api/admin/docs/' + b.dataset.ok, { status: 'diterima' }, 'PUT'); toast('Berkas disetujui'); draw(); } catch (er) { fail(er); } }));
    $$('[data-no]', d).forEach((b) => (b.onclick = () => {
      const box = d.querySelector(`[data-reason="${b.dataset.no}"]`);
      box.innerHTML = '<label class="f" style="margin:.4rem 0">Alasan penolakan<input id="rs" placeholder="Misalnya: foto buram, mohon unggah ulang"></label><button class="btn sm danger" id="rsb">Kirim penolakan</button>';
      box.querySelector('#rsb').onclick = async () => { try { await send('/api/admin/docs/' + b.dataset.no, { status: 'perlu_perbaikan', reason: box.querySelector('#rs').value }, 'PUT'); toast('Pendaftar diminta mengunggah ulang'); draw(); } catch (er) { fail(er); } };
    }));
    d.querySelector('#sv').onclick = async () => { try { await send('/api/admin/applicants/' + id, { status: d.querySelector('#st').value, admin_note: d.querySelector('#nt').value }, 'PUT'); toast('Status disimpan'); draw(); } catch (er) { fail(er); } };
  };
  d.addEventListener('close', () => after && after());
  try { await draw(); } catch (er) { d.close(); fail(er); }
}

pages.requirements = (main) => {
  crudPage(main, { title: 'Persyaratan berkas', desc: 'Daftar berkas yang harus diunggah calon mahasiswa untuk tiap jalur.', res: 'requirements',
    cols: [{ k: 'track', l: 'Jalur', f: (r) => TRACKS[r.track] }, { k: 'label', l: 'Berkas' }, { k: 'description', l: 'Keterangan' }, { k: 'sort', l: 'Urutan' }, { k: 'visible', l: 'Tampil', f: (r) => (r.visible ? 'Ya' : 'Disembunyikan') }],
    fields: [{ k: 'track', l: 'Jalur', t: 'select', opts: Object.entries(TRACKS), req: 1 }, { k: 'label', l: 'Nama berkas', req: 1 }, { k: 'description', l: 'Keterangan', t: 'textarea', rows: 3 }, { k: 'sort', l: 'Urutan', t: 'number', def: 0 }, { k: 'visible', l: 'Tampilkan', t: 'bool' }],
    filters: [], after: (box) => reqFiles(box) });
};
async function reqFiles(box) {
  const draw = async () => {
    const { rows } = await api('/api/admin/reqfiles');
    box.innerHTML = `<div class="panel" style="margin-top:1.5rem"><h2>Berkas pendukung untuk diunduh publik</h2><p class="small muted">Contoh: formulir, template surat, atau panduan. Tampil di halaman Pendaftaran sesuai jalurnya.</p>
      <form id="rf" class="row c2" style="align-items:end"><label class="f">Jalur<select name="track">${Object.entries(TRACKS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label class="f">Judul<input name="title" placeholder="Nama berkas"></label><label class="f">File (PDF/JPG/PNG)<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" required></label><div><button class="btn b" style="margin-bottom:1rem">Unggah berkas</button></div></form>
      ${rows.length ? `<table class="dt"><thead><tr><th>Jalur</th><th>Judul</th><th>File</th><th>Tampil</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td>${TRACKS[r.track]}</td><td>${e(r.title)}</td><td><a href="/media/${e(r.stored)}" target="_blank" rel="noopener">${e(r.original || r.stored)}</a></td><td><input type="checkbox" data-vis="${r.id}" style="width:auto;margin:0" ${r.visible ? 'checked' : ''}></td><td class="act"><label class="btn sm ghost" style="cursor:pointer">Ganti<input class="hid" type="file" data-rep="${r.id}" accept=".pdf,.jpg,.jpeg,.png"></label> <button class="btn sm danger" data-del="${r.id}">Hapus</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Belum ada berkas.</p>'}</div>`;
    box.querySelector('#rf').onsubmit = async (ev) => { ev.preventDefault(); try { await api('/api/admin/reqfiles', { method: 'POST', body: new FormData(ev.target) }); toast('Berkas diunggah'); draw(); } catch (er) { fail(er); } };
    $$('[data-vis]', box).forEach((c) => (c.onchange = async () => { try { await send('/api/admin/reqfiles/' + c.dataset.vis, { visible: c.checked }, 'PUT'); toast(c.checked ? 'Ditampilkan' : 'Disembunyikan'); } catch (er) { fail(er); } }));
    $$('[data-rep]', box).forEach((c) => (c.onchange = async () => { const fd = new FormData(); fd.append('file', c.files[0]); try { await api(`/api/admin/reqfiles/${c.dataset.rep}/replace`, { method: 'POST', body: fd }); toast('Berkas diganti'); draw(); } catch (er) { fail(er); } }));
    $$('[data-del]', box).forEach((b) => (b.onclick = async () => { if (!confirmBox('Hapus berkas ini?')) return; try { await api('/api/admin/reqfiles/' + b.dataset.del, { method: 'DELETE' }); toast('Dihapus'); draw(); } catch (er) { fail(er); } }));
  };
  draw();
}

let FAC = [], PROG = [];
const loadRefs = async () => { FAC = (await api('/api/admin/r/faculties')).rows; PROG = (await api('/api/admin/r/programs')).rows; };

pages.programs = async (main) => {
  await loadRefs();
  main.innerHTML = '<div id="pf"></div><div id="pp"></div>';
  const fp = $('#pf'), pp = $('#pp');
  crudPage(pp, { title: 'Program studi', desc: 'Data utama mengikuti sumber resmi UT. Program dengan catatan perlu ditinjau.', res: 'programs',
    cols: [{ k: 'name', l: 'Program studi', f: (r) => `<b>${e(r.name)}</b>${r.review_note ? `<br><span class="chip y" title="${e(r.review_note)}">Perlu ditinjau</span>` : ''}` }, { k: 'level', l: 'Jenjang' }, { k: 'faculty_code', l: 'Fakultas', f: (r) => e(r.faculty_code || 'belum dipetakan') }, { k: 'active', l: 'Tampil', f: (r) => (r.active ? 'Ya' : 'Tidak') }],
    filters: [{ k: 'q', l: 'Cari nama' }, { k: 'faculty_id', l: 'Fakultas', t: 'select', opts: () => FAC.map((f) => [f.id, f.code || f.name]) }],
    fields: [{ k: 'name', l: 'Nama program studi', req: 1 }, { k: 'level', l: 'Jenjang', t: 'select', opts: ['D1', 'D2', 'D3', 'D4', 'S1', 'S2', 'S3', 'Profesi'].map((x) => [x, x]), def: 'S1' }, { k: 'faculty_id', l: 'Fakultas', t: 'select', nullable: 1, opts: () => FAC.map((f) => [f.id, `${f.code || ''} ${f.name}`]) },
      { k: 'description', l: 'Deskripsi singkat', t: 'textarea', rows: 3 }, { k: 'source_url', l: 'Tautan sumber resmi UT', t: 'url' }, { k: 'review_note', l: 'Catatan tinjauan', help: 'Kosongkan jika sudah diperiksa' }, { k: 'active', l: 'Tampilkan di website', t: 'bool' }] });
  crudPage(fp, { title: 'Fakultas', desc: 'Kelompok program studi.', res: 'faculties', cols: [{ k: 'code', l: 'Kode' }, { k: 'name', l: 'Nama fakultas' }, { k: 'sort', l: 'Urutan' }],
    fields: [{ k: 'code', l: 'Kode (mis. FEB)' }, { k: 'name', l: 'Nama fakultas', req: 1 }, { k: 'source_url', l: 'Tautan sumber', t: 'url' }, { k: 'sort', l: 'Urutan', t: 'number', def: 0 }], onLoad: loadRefs });
};

pages.sync = async (main) => {
  const draw = async () => {
    const s = await api('/api/admin/sync');
    main.innerHTML = `<div class="top"><div><h1>Sinkronisasi program studi</h1><p>Mengambil daftar dari sumber resmi UT secara terjadwal (sekali sehari), atau manual.</p></div><button class="btn y" id="run">Perbarui sekarang</button></div>
      <div class="alert warn">Aturan aman: program baru ditambahkan otomatis, program yang tidak lagi ditemukan hanya diberi tanda untuk ditinjau (tidak dihapus), dan jika sumber gagal dibaca, data terakhir tetap dipakai.</div>
      <div class="panel"><p class="small">Pembaruan berhasil terakhir: <b>${s.lastOk ? fmtDT(s.lastOk.replace('T', ' ').replace(/\..*$/, '')) : 'belum pernah'}</b></p>
      <form id="sf"><label class="f">Alamat sumber <small>(satu per baris; halaman web, PDF resmi, atau JSON)</small><textarea name="sync_source_urls" rows="3">${e(s.urls)}</textarea></label><label class="f" style="display:flex;gap:.6rem;align-items:center"><input type="checkbox" name="sync_enabled" style="width:auto;margin:0" ${s.enabled ? 'checked' : ''}> Aktifkan sinkronisasi terjadwal</label><button class="btn b">Simpan pengaturan</button></form></div>
      <div class="panel" style="padding:0;overflow:auto"><table class="dt"><thead><tr><th>Waktu</th><th>Hasil</th><th>Baru</th><th>Perlu ditinjau</th><th>Keterangan</th></tr></thead><tbody>${s.log.map((l) => `<tr><td class="small">${fmtDT(l.started_at)}</td><td>${l.ok ? '<span class="chip ok">Berhasil</span>' : '<span class="chip bad">Gagal</span>'}</td><td>${l.added}</td><td>${l.missing}</td><td class="small">${e(l.message)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada riwayat.</td></tr>'}</tbody></table></div>`;
    $('#run').onclick = async (ev) => { ev.target.disabled = true; ev.target.textContent = 'Memproses…'; try { const r = await send('/api/admin/sync/run'); toast(r.message, !r.ok); } catch (er) { fail(er); } draw(); };
    $('#sf').onsubmit = async (ev) => { ev.preventDefault(); try { await send('/api/admin/settings', { sync_source_urls: ev.target.elements.sync_source_urls.value, sync_enabled: ev.target.elements.sync_enabled.checked ? '1' : '0' }, 'PUT'); toast('Disimpan'); } catch (er) { fail(er); } };
  };
  draw();
};

pages.fees = (main) => {
  const CAT = [['admin', 'Biaya pendaftaran & layanan SALUT'], ['sipas', 'Diploma/Sarjana: SIPAS NON TTM'], ['nonsistem', 'Diploma/Sarjana: Non-Sistem Paket'], ['pgsd', 'Sarjana PGSD & PGPAUD FKIP']];
  crudPage(main, { title: 'Biaya', desc: 'Nominal tampil di website dan dipakai chatbot. Verifikasi dengan ketentuan resmi UT sebelum mengubah.', res: 'fees',
    cols: [{ k: 'category', l: 'Kategori', f: (r) => (CAT.find((c) => c[0] === r.category) || [0, r.category])[1] }, { k: 'name', l: 'Nama' }, { k: 'amount_text', l: 'Biaya' }, { k: 'note', l: 'Keterangan' }, { k: 'visible', l: 'Tampil', f: (r) => (r.visible ? 'Ya' : 'Tidak') }],
    filters: [{ k: 'category', l: 'Kategori', t: 'select', opts: CAT }],
    fields: [{ k: 'category', l: 'Kategori', t: 'select', opts: CAT, req: 1 }, { k: 'name', l: 'Nama program / jenis biaya', req: 1 }, { k: 'amount_text', l: 'Nominal (teks)', req: 1, help: 'Mis. Rp1.300.000 atau Rp40.000–Rp115.000 per SKS' }, { k: 'note', l: 'Keterangan' }, { k: 'sort', l: 'Urutan', t: 'number', def: 0 }, { k: 'visible', l: 'Tampilkan', t: 'bool' }] });
};

pages.curriculum = async (main) => {
  await loadRefs();
  main.innerHTML = '<div id="c1"></div><div id="c2"></div>';
  const opts = () => PROG.map((p) => [p.id, `${p.level} ${p.name}`]);
  crudPage($('#c1'), { title: 'Katalog kurikulum', desc: 'Mata kuliah per program studi. Pilih program studi lewat filter, lalu tambah mata kuliah.', res: 'courses',
    cols: [{ k: 'program_id', l: 'Program studi', f: (r) => e((PROG.find((p) => p.id === r.program_id) || {}).name || '-') }, { k: 'code', l: 'Kode' }, { k: 'name', l: 'Mata kuliah' }, { k: 'sks', l: 'SKS' }, { k: 'semester', l: 'Semester' }],
    filters: [{ k: 'program_id', l: 'Program studi', t: 'select', opts }],
    fields: [{ k: 'program_id', l: 'Program studi', t: 'select', opts, req: 1 }, { k: 'code', l: 'Kode mata kuliah' }, { k: 'name', l: 'Nama mata kuliah', req: 1 }, { k: 'sks', l: 'SKS', t: 'number' }, { k: 'semester', l: 'Semester', t: 'number' }],
    extra: '<button class="btn" id="imp">Impor banyak</button>', after: () => {} });
  $('#imp').onclick = () => {
    const d = modal('Impor mata kuliah', `<form id="im"><label class="f">Program studi<select name="program_id">${opts().map(([a, b]) => `<option value="${a}">${e(b)}</option>`).join('')}</select></label><label class="f">Data mata kuliah <small>(satu baris per mata kuliah: kode;nama;sks;semester)</small><textarea name="text" rows="9" placeholder="EKMA4116;Manajemen;3;1"></textarea></label></form>`, { foot: '<button class="btn b" id="go">Impor</button>' });
    d.querySelector('#go').onclick = async () => { const f = d.querySelector('#im').elements; try { const r = await send('/api/admin/courses/import', { program_id: f.program_id.value, text: f.text.value }); toast(r.imported + ' mata kuliah diimpor'); d.close(); nav('curriculum'); } catch (er) { fail(er); } };
  };
  const box = $('#c2');
  const draw = async () => {
    const { rows } = await api('/api/admin/curdocs');
    box.innerHTML = `<div class="panel"><h2>Dokumen katalog (PDF)</h2><form id="df" class="row c2"><label class="f">Program studi<select name="program_id"><option value="">Katalog umum (semua program)</option>${opts().map(([a, b]) => `<option value="${a}">${e(b)}</option>`).join('')}</select></label><label class="f">Judul<input name="title" required placeholder="Katalog Kurikulum 2026"></label>
      <label class="f">Unggah PDF<input type="file" name="file" accept=".pdf"></label><label class="f">atau tautan resmi UT<input name="url" type="url" placeholder="https://"></label><div><button class="btn b">Tambah dokumen</button></div></form>
      ${rows.length ? `<table class="dt"><thead><tr><th>Judul</th><th>Program</th><th>Sumber</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td>${e(r.title)}</td><td>${e(r.program_name || 'Umum')}</td><td>${r.stored ? `<a href="/media/${e(r.stored)}" target="_blank" rel="noopener">PDF unggahan</a>` : `<a href="${e(r.url)}" target="_blank" rel="noopener">Tautan</a>`}</td><td class="act"><button class="btn sm danger" data-d="${r.id}">Hapus</button></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
    $('#df').onsubmit = async (ev) => { ev.preventDefault(); try { await api('/api/admin/curdocs', { method: 'POST', body: new FormData(ev.target) }); toast('Dokumen ditambahkan'); draw(); } catch (er) { fail(er); } };
    $$('[data-d]', box).forEach((b) => (b.onclick = async () => { if (!confirmBox('Hapus dokumen ini?')) return; try { await api('/api/admin/curdocs/' + b.dataset.d, { method: 'DELETE' }); draw(); } catch (er) { fail(er); } }));
  };
  draw();
};

pages.calendar = (main) => {
  crudPage(main, { title: 'Kalender akademik', desc: 'Agenda mengikuti kalender akademik resmi UT. Unggah PDF kalender di menu Beranda & tautan.', res: 'events',
    cols: [{ k: 'academic_year', l: 'Tahun akademik' }, { k: 'semester', l: 'Semester' }, { k: 'title', l: 'Kegiatan', f: (r) => `<b>${e(r.title)}</b>${r.important ? ' <span class="chip y">Penting</span>' : ''}` }, { k: 'category', l: 'Kategori' }, { k: 'start_date', l: 'Mulai' }, { k: 'end_date', l: 'Selesai' }],
    fields: [{ k: 'academic_year', l: 'Tahun akademik', req: 1, help: 'mis. 2026/2027' }, { k: 'semester', l: 'Semester', help: 'mis. Ganjil / Genap / 2026.2' }, { k: 'title', l: 'Nama kegiatan', req: 1 },
      { k: 'category', l: 'Kategori', t: 'select', nullable: 1, opts: ['Registrasi', 'Pembayaran', 'Tutorial', 'Ujian', 'Pengumuman nilai', 'Lainnya'].map((x) => [x, x]) }, { k: 'start_date', l: 'Tanggal mulai', t: 'date', req: 1 }, { k: 'end_date', l: 'Tanggal selesai', t: 'date' }, { k: 'note', l: 'Catatan', t: 'textarea', rows: 2 }, { k: 'important', l: 'Tandai kegiatan penting', t: 'bool', def: 0 }] });
};

pages.services = (main) => {
  crudPage(main, { title: 'Layanan UT', desc: 'Perpustakaan Digital, E-Learning, MyUT. Pastikan tautan sesuai situs resmi UT.', res: 'services',
    cols: [{ k: 'title', l: 'Layanan' }, { k: 'url', l: 'Tautan', f: (r) => (r.url ? `<a href="${e(r.url)}" target="_blank" rel="noopener">${e(r.url)}</a>` : '-') }, { k: 'sort', l: 'Urutan' }],
    fields: [{ k: 'slug', l: 'Kode', t: 'select', opts: [['pustaka', 'Perpustakaan Digital'], ['elearning', 'E-Learning'], ['myut', 'MyUT']], nullable: 1 }, { k: 'title', l: 'Judul', req: 1 }, { k: 'description', l: 'Deskripsi', t: 'textarea' }, { k: 'url', l: 'Tautan resmi', t: 'url' }, { k: 'sort', l: 'Urutan', t: 'number', def: 0 }] });
};

pages.branding = (main) => settingsPage(main, 'Beranda & logo', 'Logo, banner, dan teks utama di halaman depan.',
  [{ k: 'site_name', l: 'Nama situs' }, { k: 'site_sub', l: 'Subjudul' }, { k: 'slogan', l: 'Slogan' }, { k: 'hero_title', l: 'Judul utama beranda' }, { k: 'hero_sub', l: 'Subjudul beranda', t: 'textarea' }, { k: 'hero_sticker', l: 'Teks stiker pada banner' }],
  [['Logo Universitas Terbuka', 'logo_ut', '.png,.jpg,.jpeg,.webp', 'PNG latar transparan paling rapi. Maks. 5 MB.'], ['Logo SALUT Kota Semarang Hebat', 'logo_salut', '.png,.jpg,.jpeg,.webp', 'PNG latar transparan paling rapi. Maks. 5 MB.'], ['Foto banner beranda', 'hero_image', '.png,.jpg,.jpeg,.webp', 'Foto pendidikan, rasio mendekati 4:4,4 (nyaris persegi). Tanpa foto, tampil ilustrasi bawaan.']]);
pages.contact = (main) => settingsPage(main, 'Kontak & profil SALUT', 'Dipakai di halaman Kontak, Profil, footer, tombol WhatsApp, dan chatbot.',
  [{ k: 'wa', l: 'Nomor WhatsApp admin' }, { k: 'wa_text', l: 'Pesan otomatis WhatsApp', t: 'textarea', rows: 2 }, { k: 'instagram', l: 'Instagram (tanpa @)' }, { k: 'address', l: 'Alamat', t: 'textarea', rows: 3 }, { k: 'hours', l: 'Jam operasional' }, { k: 'profile_text', l: 'Profil SALUT', t: 'textarea', rows: 5 }, { k: 'profile_services', l: 'Layanan SALUT (satu per baris)', t: 'textarea', rows: 5 }]);
pages.links = (main) => settingsPage(main, 'Tautan & kalender PDF', 'Tautan resmi UT dan berkas kalender akademik.',
  [{ k: 'ut_source_url', l: 'Alamat situs resmi UT', t: 'url' }, { k: 'academic_calendar_url', l: 'Tautan kalender akademik resmi UT', t: 'url' }],
  [['Kalender akademik (PDF)', 'academic_calendar_pdf', '.pdf', 'Tombol “Unduh kalender PDF” muncul di halaman kalender.']]);

pages.messages = (main) => {
  crudPage(main, { title: 'Pesan kontak', desc: 'Pesan dari formulir halaman Kontak.', res: 'messages', cols: [{ k: 'created_at', l: 'Waktu', f: (r) => fmtDT(r.created_at) }, { k: 'name', l: 'Pengirim', f: (r) => `<b>${e(r.name)}</b><br><span class="small muted">${e(r.email || '')} ${e(r.phone || '')}</span>` }, { k: 'message', l: 'Pesan' }, { k: 'handled', l: 'Status', f: (r) => (r.handled ? '<span class="chip ok">Ditangani</span>' : '<span class="chip y">Baru</span>') }],
    fields: [{ k: 'handled', l: 'Sudah ditangani', t: 'bool', def: 0 }] });
  $('#add').remove();
};

// ---- chatbot
pages.chatbot = async (main) => {
  const tabs = [['set', 'Pengaturan'], ['faq', 'FAQ'], ['kb', 'Basis pengetahuan'], ['conv', 'Percakapan'], ['un', 'Belum terjawab'], ['an', 'Analisis']];
  let tab = sessionStorage.getItem('cbtab') || 'set';
  main.innerHTML = `<div class="top"><div><h1>Manajemen Chatbot</h1><p>Tanya SALUT KOSEM: pengaturan, FAQ, pengetahuan, dan pemantauan percakapan.</p></div></div><div class="tabs sm">${tabs.map(([k, l]) => `<button class="tab" data-t="${k}">${l}</button>`).join('')}</div><div id="tb"></div>`;
  const show = () => { $$('.tabs .tab', main).forEach((t) => t.setAttribute('aria-selected', t.dataset.t === tab)); sessionStorage.setItem('cbtab', tab); chatTabs[tab]($('#tb')); };
  $$('.tabs .tab', main).forEach((t) => (t.onclick = () => { tab = t.dataset.t; show(); }));
  show();
};
const chatTabs = {
  set: (box) => settingsPage(box, 'Pengaturan chatbot', 'Aktif/nonaktif, nama, sapaan, dan penyimpanan riwayat.',
    [{ k: 'chatbot_enabled', l: 'Aktifkan chatbot di website', t: 'bool' }, { k: 'chatbot_name', l: 'Nama chatbot' }, { k: 'chatbot_slogan', l: 'Slogan' }, { k: 'chatbot_greeting', l: 'Sapaan otomatis', t: 'textarea', rows: 5 }, { k: 'chatbot_closing', l: 'Pesan penutup', t: 'textarea', rows: 2 },
      { k: 'chatbot_handoff_text', l: 'Kalimat saat dialihkan ke admin', t: 'textarea', rows: 2 }, { k: 'chatbot_retention_days', l: 'Simpan riwayat percakapan (hari)', t: 'number', help: 'Riwayat lebih lama dihapus otomatis' }]),
  faq: (box) => crudPage(box, { title: 'FAQ chatbot', desc: 'Pertanyaan dan jawaban yang menjadi prioritas jawaban chatbot.', res: 'faqs',
    cols: [{ k: 'category', l: 'Kategori' }, { k: 'question', l: 'Pertanyaan' }, { k: 'answer', l: 'Jawaban', f: (r) => e(r.answer.length > 120 ? r.answer.slice(0, 120) + '…' : r.answer) }, { k: 'active', l: 'Aktif', f: (r) => (r.active ? 'Ya' : 'Tidak') }],
    filters: [{ k: 'q', l: 'Cari' }], fields: [{ k: 'category', l: 'Kategori', help: 'mis. Pendaftaran, Biaya, SALUT' }, { k: 'question', l: 'Pertanyaan', req: 1 }, { k: 'answer', l: 'Jawaban', t: 'textarea', rows: 6, req: 1 }, { k: 'active', l: 'Aktif', t: 'bool' }] }),
  kb: (box) => {
    const KS = { aktif: ['Aktif', 'ok'], menunggu: ['Menunggu pemrosesan', 'y'], berhasil: ['Berhasil diperbarui', 'ok'], gagal: ['Gagal diperbarui', 'bad'] };
    crudPage(box, { title: 'Basis pengetahuan', desc: 'Informasi tambahan untuk chatbot: teks, tautan resmi, atau PDF referensi (hanya admin berwenang yang bisa melihat PDF).', res: 'knowledge',
      cols: [{ k: 'title', l: 'Judul', f: (r) => `<b>${e(r.title)}</b><br><span class="small muted">${e(r.kind === 'pdf' ? 'Dokumen PDF' : r.kind === 'link' ? r.url : 'Teks')}</span>` }, { k: 'status', l: 'Status', f: (r) => `${chip(KS, r.status)}${r.status_note ? `<br><span class="small muted">${e(r.status_note)}</span>` : ''}` }, { k: 'updated_at', l: 'Diperbarui', f: (r) => fmtDT(r.updated_at) },
        { k: 'x', l: '', f: (r) => (r.kind !== 'text' ? `<button class="btn sm" data-pr="${r.id}">Proses ulang</button>` : '') }],
      fields: [{ k: 'title', l: 'Judul', req: 1 }, { k: 'kind', l: 'Jenis', t: 'select', opts: [['text', 'Teks'], ['link', 'Tautan sumber resmi']], def: 'text' }, { k: 'content', l: 'Isi informasi (untuk jenis Teks)', t: 'textarea', rows: 8 }, { k: 'url', l: 'Tautan (untuk jenis Tautan)', t: 'url' }, { k: 'active', l: 'Aktif', t: 'bool' }],
      onLoad: () => $$('[data-pr]').forEach((b) => (b.onclick = async () => { b.disabled = true; b.textContent = 'Memproses…'; try { await send(`/api/admin/knowledge/${b.dataset.pr}/process`); toast('Selesai diproses'); nav('chatbot'); } catch (er) { fail(er); } })),
      extra: '<label class="btn" style="cursor:pointer">Unggah PDF referensi<input class="hid" type="file" id="kpdf" accept=".pdf"></label><button class="btn" id="kall">Perbarui semua sumber</button>' });
    $('#kpdf').onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); fd.append('title', f.name.replace(/\.pdf$/i, '')); try { await api('/api/admin/knowledge/pdf', { method: 'POST', body: fd }); toast('PDF diunggah dan sedang diproses'); setTimeout(() => nav('chatbot'), 1500); } catch (er) { fail(er); } };
    $('#kall').onclick = async (ev) => { ev.target.disabled = true; ev.target.textContent = 'Memproses…'; try { await send('/api/admin/knowledge/process-all'); toast('Semua sumber diperbarui'); } catch (er) { fail(er); } nav('chatbot'); };
  },
  conv: async (box) => {
    let f = { from: '', to: '', q: '' };
    box.innerHTML = `<div class="filters"><label class="f" style="margin:0">Dari tanggal<input type="date" data-f="from"></label><label class="f" style="margin:0">Sampai<input type="date" data-f="to"></label><label class="f" style="margin:0">Cari isi percakapan<input type="search" data-f="q"></label>${me.role === 'super' ? '<button class="btn sm danger" id="purge">Bersihkan riwayat lama</button>' : ''}</div><div class="panel" style="padding:0;overflow:auto" id="cl"></div>`;
    const load = async () => {
      const { rows } = await api('/api/admin/chat/sessions?' + new URLSearchParams(Object.entries(f).filter(([, v]) => v)));
      $('#cl').innerHTML = rows.length ? `<table class="dt"><thead><tr><th>Waktu</th><th>Pertanyaan pertama</th><th>Pesan</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td class="small">${fmtDT(r.created_at)}</td><td>${e(r.first_q || '-')}${r.unanswered ? ' <span class="chip bad">belum terjawab</span>' : ''}</td><td>${r.n}</td><td class="act"><button class="btn sm" data-v="${r.id}">Buka</button> <button class="btn sm danger" data-x="${r.id}">Hapus</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="margin:1rem"><b>Belum ada percakapan</b></div>';
      $$('[data-v]').forEach((b) => (b.onclick = async () => { const { messages } = await api('/api/admin/chat/sessions/' + b.dataset.v); modal('Percakapan', `<div class="conv">${messages.map((m) => `<div class="m ${m.role === 'user' ? 'me' : 'bot'}">${e(m.content).replace(/\n/g, '<br>')}${m.role === 'bot' && m.answered === 0 ? '<br><span class="chip bad" style="margin-top:.4rem">belum terjawab</span>' : ''}</div>`).join('')}</div>`); }));
      $$('[data-x]').forEach((b) => (b.onclick = async () => { if (!confirmBox('Hapus percakapan ini?')) return; await api('/api/admin/chat/sessions/' + b.dataset.x, { method: 'DELETE' }); load(); }));
    };
    $$('[data-f]', box).forEach((el) => (el.onchange = el.oninput = () => { f[el.dataset.f] = el.value; clearTimeout(load.t); load.t = setTimeout(load, 250); }));
    const pg = $('#purge');
    if (pg) pg.onclick = async () => { const n = prompt('Hapus percakapan yang lebih lama dari berapa hari?', '90'); if (n === null) return; try { const r = await send('/api/admin/chat/purge', { days: Number(n) }); toast(r.deleted + ' percakapan dihapus'); load(); } catch (er) { fail(er); } };
    load();
  },
  un: async (box) => {
    const { rows } = await api('/api/admin/chat/unanswered');
    box.innerHTML = `<div class="alert warn">Pertanyaan yang tidak bisa dijawab chatbot. Jadikan FAQ agar pertanyaan serupa terjawab berikutnya.</div><div class="panel" style="padding:0;overflow:auto">${rows.length ? `<table class="dt"><thead><tr><th>Waktu</th><th>Pertanyaan</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td class="small">${fmtDT(r.created_at)}</td><td>${e(r.question || '-')}</td><td class="act"><button class="btn sm y" data-faq="${e(r.question || '')}">Jadikan FAQ</button></td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="margin:1rem"><b>Semua pertanyaan terjawab</b></div>'}</div>`;
    $$('[data-faq]').forEach((b) => (b.onclick = () => {
      const d = modal('Jadikan FAQ', `<form id="ff"><label class="f">Pertanyaan<input name="question" value="${e(b.dataset.faq)}"></label><label class="f">Jawaban yang benar<textarea name="answer" rows="6" required></textarea></label></form>`, { foot: '<button class="btn b" id="sv">Simpan FAQ</button>' });
      d.querySelector('#sv').onclick = async () => { const f = d.querySelector('#ff').elements; try { await send('/api/admin/r/faqs', { category: 'Dari pertanyaan pengguna', question: f.question.value, answer: f.answer.value, active: true }); toast('FAQ ditambahkan'); d.close(); } catch (er) { fail(er); } };
    }));
  },
  an: async (box) => {
    box.innerHTML = `<div class="filters"><label class="f" style="margin:0">Dari tanggal<input type="date" id="af"></label><label class="f" style="margin:0">Sampai<input type="date" id="at"></label></div><div id="ao"></div>`;
    const load = async () => {
      const a = await api('/api/admin/chat/analytics?' + new URLSearchParams({ from: $('#af').value, to: $('#at').value }));
      const total = a.answered + a.unanswered;
      $('#ao').innerHTML = `<div class="stats"><div class="stat"><b>${a.visitors}</b><span>Pengunjung chatbot</span></div><div class="stat"><b>${a.conversations}</b><span>Percakapan</span></div><div class="stat"><b>${a.answered}</b><span>Pertanyaan terjawab</span></div><div class="stat ${a.unanswered ? 'hot' : ''}"><b>${a.unanswered}</b><span>Belum terjawab${total ? ` (${Math.round((a.unanswered / total) * 100)}%)` : ''}</span></div></div>
        <div class="grid g2"><div class="panel"><h2>Pertanyaan paling sering</h2>${a.topQuestions.length ? `<table class="dt"><tbody>${a.topQuestions.map((q) => `<tr><td>${e(q.q)}</td><td class="act"><b>${q.n}×</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Belum ada data.</p>'}</div>
        <div class="panel"><h2>Kategori yang paling dicari</h2>${a.categories.length ? `<table class="dt"><tbody>${a.categories.map((q) => `<tr><td>${e(q.c)}</td><td class="act"><b>${q.n}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Belum ada data.</p>'}</div></div>
        <div class="panel"><h2>Percakapan per hari</h2>${a.perDay.length ? `<table class="dt"><tbody>${a.perDay.map((q) => `<tr><td>${e(q.d)}</td><td><div class="bar" style="height:10px"><i style="width:${Math.min(100, q.n * 10)}%"></i></div></td><td class="act"><b>${q.n}</b></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Belum ada data.</p>'}</div>`;
    };
    $('#af').onchange = $('#at').onchange = load; load();
  },
};

pages.users = (main) => {
  const load = async () => {
    const { rows } = await api('/api/admin/users');
    main.innerHTML = `<div class="top"><div><h1>Pengguna admin</h1><p>Atur siapa yang bisa mengelola apa.</p></div><button class="btn y" id="add">Tambah admin</button></div>
      <div class="panel" style="padding:0;overflow:auto"><table class="dt"><thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th></th></tr></thead><tbody>${rows.map((u) => `<tr><td><b>${e(u.name)}</b></td><td>${e(u.email)}</td><td>${ROLE[u.role]}</td><td>${u.active ? '<span class="chip ok">Aktif</span>' : '<span class="chip bad">Nonaktif</span>'}</td><td class="act"><button class="btn sm ghost" data-e="${u.id}">Ubah</button></td></tr>`).join('')}</tbody></table></div>`;
    $('#add').onclick = () => {
      const d = modal('Tambah admin', `<form id="uf"><div id="ue"></div><label class="f">Nama<input name="name" required></label><label class="f">Email<input name="email" type="email" required></label><label class="f">Peran<select name="role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === 'informasi' ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f">Kata sandi <small>(minimal 10 karakter)</small><input name="password" type="password" required></label></form>`, { foot: '<button class="btn b" id="sv">Simpan</button>' });
      d.querySelector('#sv').onclick = async () => { const f = Object.fromEntries(new FormData(d.querySelector('#uf'))); try { await send('/api/admin/users', f); d.close(); toast('Admin ditambahkan'); load(); } catch (er) { d.querySelector('#ue').innerHTML = `<div class="alert err">${e(er.message)}</div>`; } };
    };
    $$('[data-e]').forEach((b) => (b.onclick = () => {
      const u = rows.find((x) => x.id === Number(b.dataset.e));
      const d = modal('Ubah ' + u.name, `<form id="uf"><div id="ue"></div><label class="f">Peran<select name="role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${k === u.role ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="f" style="display:flex;gap:.6rem;align-items:center"><input type="checkbox" name="active" style="width:auto;margin:0" ${u.active ? 'checked' : ''}> Akun aktif</label><label class="f">Kata sandi baru <small>(kosongkan jika tidak diganti)</small><input name="password" type="password"></label></form>`, { foot: '<button class="btn b" id="sv">Simpan</button>' });
      d.querySelector('#sv').onclick = async () => { const f = d.querySelector('#uf').elements; const body = { role: f.role.value, active: f.active.checked }; if (f.password.value) body.password = f.password.value; try { await send('/api/admin/users/' + u.id, body, 'PUT'); d.close(); toast('Disimpan'); load(); } catch (er) { d.querySelector('#ue').innerHTML = `<div class="alert err">${e(er.message)}</div>`; } };
    }));
  };
  load();
};
pages.audit = async (main) => {
  const { rows } = await api('/api/admin/audit');
  main.innerHTML = `<div class="top"><div><h1>Riwayat perubahan</h1><p>300 aktivitas admin terakhir.</p></div></div><div class="panel" style="padding:0;overflow:auto"><table class="dt"><thead><tr><th>Waktu</th><th>Admin</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="small">${fmtDT(r.created_at)}</td><td>${e(r.user_name)}</td><td>${e(r.action)}</td><td>${e(r.target || '')}</td><td class="small">${e(r.detail || '')}</td></tr>`).join('')}</tbody></table></div>`;
};
pages.backup = (main) => {
  main.innerHTML = `<div class="top"><div><h1>Backup & akun</h1><p>Cadangan database dan keamanan akun.</p></div></div>
    <div class="panel"><h2>Backup database</h2><p class="small">Server membuat cadangan otomatis tiap hari dan menyimpan 14 terakhir di folder <code>data/backups</code>. Unduh salinan manual di bawah ini, dan simpan di tempat aman karena berisi data pribadi pendaftar. Berkas unggahan ada di folder <code>data/uploads</code> dan perlu dicadangkan juga.</p><a class="btn y" href="/api/admin/backup">Unduh backup database</a></div>
    <div class="panel"><h2>Ganti kata sandi saya</h2><form id="pw" style="max-width:380px"><div id="pwm"></div><label class="f">Kata sandi saat ini<input type="password" name="current" required autocomplete="current-password"></label><label class="f">Kata sandi baru <small>(minimal 8 karakter)</small><input type="password" name="next" required autocomplete="new-password"></label><button class="btn b">Ganti kata sandi</button></form></div>`;
  $('#pw').onsubmit = async (ev) => { ev.preventDefault(); try { await send('/api/auth/password', Object.fromEntries(new FormData(ev.target))); ev.target.reset(); toast('Kata sandi diganti'); } catch (er) { $('#pwm').innerHTML = `<div class="alert err">${e(er.message)}</div>`; } };
};

// ---------------------------------------------------------------- kerangka
const MENU = [
  ['Umum', [['home', 'Ringkasan', ['super', 'pendaftaran', 'informasi']]]],
  ['Pendaftaran', [['applicants', 'Data pendaftar', ['super', 'pendaftaran'], 'applicants'], ['requirements', 'Persyaratan & berkas', ['super', 'pendaftaran']]]],
  ['Konten website', [['programs', 'Fakultas & program studi', ['super', 'informasi']], ['sync', 'Sinkronisasi UT', ['super', 'informasi']], ['fees', 'Biaya', ['super', 'informasi']], ['curriculum', 'Katalog kurikulum', ['super', 'informasi']], ['calendar', 'Kalender akademik', ['super', 'informasi']],
    ['services', 'Layanan UT', ['super', 'informasi']], ['branding', 'Beranda & logo', ['super', 'informasi']], ['contact', 'Kontak & profil', ['super', 'informasi']], ['links', 'Tautan & kalender PDF', ['super', 'informasi']]]],
  ['Chatbot', [['chatbot', 'Manajemen Chatbot', ['super', 'informasi'], 'unanswered']]],
  ['Lainnya', [['messages', 'Pesan kontak', ['super', 'pendaftaran', 'informasi']], ['users', 'Pengguna admin', ['super']], ['audit', 'Riwayat perubahan', ['super']], ['backup', 'Backup & akun', ['super', 'pendaftaran', 'informasi']]]],
];
function shell() {
  const badge = (k) => (k === 'applicants' && stats?.newApplicants ? `<span class="badge">${stats.newApplicants}</span>` : k === 'unanswered' && stats?.unanswered ? `<span class="badge">${stats.unanswered}</span>` : '');
  $('#root').innerHTML = `<div class="shell"><aside class="side" id="side"><div class="bn"><span class="logo-ph">S</span><span>SALUT Admin<small>${e(me.name)} · ${ROLE[me.role]}</small></span></div>
    ${MENU.map(([g, items]) => { const vis = items.filter((i) => i[2].includes(me.role)); return vis.length ? `<h5>${g}</h5>${vis.map((i) => `<a class="i ${i[0] === page ? 'on' : ''}" data-p="${i[0]}" role="link" tabindex="0">${e(i[1])}${badge(i[3])}</a>`).join('')}` : ''; }).join('')}
    <div class="foot"><a class="i" href="/" target="_blank" rel="noopener">Lihat website</a><a class="i" id="lo" role="link" tabindex="0">Keluar</a></div></aside>
    <div><div style="display:flex;align-items:center;gap:.8rem;padding:.8rem 1.2rem 0"><button class="btn sm sidebtn" id="menu" aria-label="Menu">Menu</button></div><main class="main" id="main"></main></div></div>`;
  $$('[data-p]').forEach((a) => { a.onclick = () => { $('#side').classList.remove('open'); nav(a.dataset.p); }; a.onkeydown = (ev) => ev.key === 'Enter' && a.click(); });
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#lo').onclick = async () => { await send('/api/auth/logout'); location.reload(); };
}
async function nav(p) {
  page = p;
  shell();
  const main = $('#main');
  main.innerHTML = '<div class="boot">Memuat…</div>';
  try { await pages[p](main); } catch (er) { main.innerHTML = `<div class="alert err">${e(er.message)}</div>`; }
}
function loginView(msg = '') {
  $('#root').innerHTML = `<div class="login"><form class="card" id="lf" novalidate><div style="display:flex;gap:.7rem;align-items:center;margin-bottom:1.2rem"><span class="logo-ph">S</span><div><b style="color:var(--ink);font-size:1.15rem">SALUT Semarang Hebat</b><div class="small muted">Dashboard admin</div></div></div>${msg}<div id="lm"></div>
    <label class="f">Email<input name="email" type="email" required autocomplete="username"></label><label class="f">Kata sandi<input name="password" type="password" required autocomplete="current-password"></label><button class="btn b" style="width:100%;justify-content:center">Masuk</button></form></div>`;
  $('#lf').onsubmit = async (ev) => {
    ev.preventDefault();
    try { const r = await send('/api/auth/login', Object.fromEntries(new FormData(ev.target))); if (r.role === 'student') { await send('/api/auth/logout'); throw new Error('Akun ini bukan akun admin'); } start(); } catch (er) { $('#lm').innerHTML = `<div class="alert err">${e(er.message)}</div>`; }
  };
}
async function start() {
  try {
    const { user } = await api('/api/auth/me');
    if (!user || user.role === 'student') return loginView();
    me = user;
    stats = await api('/api/admin/stats');
    nav('home');
    let last = stats.newApplicants;
    setInterval(async () => {
      try { const s = await api('/api/admin/stats'); if (s.newApplicants > last && ['super', 'pendaftaran'].includes(me.role)) toast(`Ada ${s.newApplicants - last} pendaftaran baru masuk`); last = s.newApplicants; stats = s; $$('.side .badge').forEach((x) => x.remove()); if (s.newApplicants) $('[data-p=applicants]')?.insertAdjacentHTML('beforeend', `<span class="badge">${s.newApplicants}</span>`); } catch { /* sesi habis atau offline */ }
    }, 30000);
  } catch { loginView(); }
}
start();
})();
