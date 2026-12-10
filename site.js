(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  arrow: 'M5 12h14M13 6l6 6-6 6', chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13', wallet: 'M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l11-3v3M16 14h2',
  users: 'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-2a4 4 0 0 0-3-3.9M16 3.2a3.5 3.5 0 0 1 0 6.6',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6', check: 'M5 12.5l4.5 4.5L19 7', x: 'M6 6l12 12M18 6L6 18',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  insta: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.5 6.5h.01',
  pin: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  menu: 'M4 7h16M4 12h16M4 17h16', school: 'M3 9l9-5 9 5-9 5zM7 11.5V16c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5M21 9v6', laptop: 'M5 6h14v9H5zM2 19h20',
  library: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6M3 20h18', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', min: 'M5 12h14', refresh: 'M20 11a8 8 0 0 0-14-4L4 9M4 5v4h4M4 13a8 8 0 0 0 14 4l2-2M20 19v-4h-4',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16', download: 'M12 4v12M7 11l5 5 5-5M4 20h16', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4', ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
};
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;

const api = async (url, opts = {}) => {
  const r = await fetch(url, { credentials: 'same-origin', ...opts });
  let d = {};
  try { d = await r.json(); } catch { /* bukan JSON */ }
  if (!r.ok) throw Object.assign(new Error(d.error || 'Terjadi kesalahan. Coba lagi.'), { data: d, status: r.status });
  return d;
};
const send = (url, body, method = 'POST') => api(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });

let B = null, ME;
const S = () => B.settings;
const waNum = () => '62' + String(S().wa).replace(/\D/g, '').replace(/^0/, '').replace(/^62/, '');
const wa = (text) => `https://wa.me/${waNum()}?text=${encodeURIComponent(text || S().wa_text)}`;
const ig = () => `https://instagram.com/${S().instagram.replace('@', '')}`;
const rupiahNote = 'Nominal dapat berubah mengikuti ketentuan resmi UT. Pastikan lagi ke admin sebelum membayar.';
const fmtDate = (d, o = { day: 'numeric', month: 'long', year: 'numeric' }) => (d ? new Date(d.length > 10 ? d.replace(' ', 'T') + 'Z' : d + 'T00:00:00').toLocaleDateString('id-ID', o) : '');
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// ------------------------------------------------------------ header & footer
const NAV = [['/', 'Beranda', 'Beranda'], ['/profil', 'Profil SALUT', 'Profil SALUT'], ['/prodi', 'Fakultas & Program Studi', 'Fakultas & Prodi'], ['/daftar', 'Pendaftaran', 'Pendaftaran'],
  ['/biaya', 'Biaya Pendidikan', 'Biaya'], ['/kurikulum', 'Kurikulum', 'Kurikulum'], ['/kalender', 'Kalender Akademik', 'Kalender'], ['/layanan', 'Layanan', 'Layanan'], ['/kontak', 'Kontak', 'Kontak']];
const logos = () => `<span class="logos">${S().logo_ut ? `<img class="logo" src="${e(S().logo_ut)}" alt="Logo Universitas Terbuka">` : `<span class="logo-ph ut" role="img" aria-label="Logo UT">UT</span>`}
  ${S().logo_salut ? `<img class="logo" src="${e(S().logo_salut)}" alt="Logo SALUT Kota Semarang Hebat">` : `<span class="logo-ph" role="img" aria-label="Logo SALUT">S</span>`}</span>`;

function renderChrome() {
  const s = S();
  $('#hdr').innerHTML = `<div class="wrap in">
    <a class="brand" href="/" data-link>${logos()}<span class="brand-t"><b>${e(s.site_name.toUpperCase())}</b><span>${e(s.site_sub)}</span></span></a>
    <div class="cta"><a class="btn y sm" href="/daftar" data-link>Daftar Sekarang</a><a class="btn sm" href="${wa()}" target="_blank" rel="noopener">Hubungi Admin</a></div>
    <button class="burger" aria-label="Buka menu" aria-expanded="false" aria-controls="drawer">${ic('menu')}</button></div>
    <div class="navrow"><div class="wrap"><nav class="nav" aria-label="Menu utama">${NAV.map(([h, l]) => `<a href="${h}" data-link>${e(l)}</a>`).join('')}</nav></div></div>
    <div class="drawer" id="drawer"><div class="wrap">${NAV.map(([h, l]) => `<a class="l" href="${h}" data-link>${e(l)}</a>`).join('')}
    <div class="btns"><a class="btn y" href="/daftar" data-link>Daftar Sekarang</a><a class="btn" href="${wa()}" target="_blank" rel="noopener">Hubungi Admin</a></div></div></div>`;
  const bg = $('.burger'), dr = $('#drawer');
  bg.onclick = () => { const o = dr.classList.toggle('open'); bg.setAttribute('aria-expanded', o); };
  $('#ftr').innerHTML = `<div class="wrap"><div class="cols">
    <div>${logos()}<p style="margin-top:1rem;color:#b9c4e8"><b style="color:#fff">${e(s.site_name.toUpperCase())}</b><br>${e(s.site_sub)}<br>${e(s.slogan)}</p></div>
    <div><h4>Halaman</h4><ul>${NAV.map(([h, l]) => `<li><a href="${h}" data-link>${e(l)}</a></li>`).join('')}</ul></div>
    <div><h4>Hubungi kami</h4><ul><li><a href="${wa()}" target="_blank" rel="noopener">WhatsApp ${e(s.wa)}</a></li><li><a href="${ig()}" target="_blank" rel="noopener">Instagram @${e(s.instagram.replace('@', ''))}</a></li><li>${e(s.hours)}</li><li style="margin-top:.4rem">${e(s.address)}</li></ul></div>
    <div><h4>Akun</h4><ul><li><a href="/akun" data-link>Masuk / daftar pendaftar</a></li><li><a href="/admin">Masuk admin</a></li><li><a href="${e(s.ut_source_url)}" target="_blank" rel="noopener">Situs resmi Universitas Terbuka</a></li></ul></div></div>
    <div class="fine"><span>© ${new Date().getFullYear()} SALUT Kota Semarang Hebat</span><span>Informasi akademik resmi mengacu pada ut.ac.id</span></div></div>`;
}
const markNav = (p) => $$('.nav a').forEach((a) => (a.getAttribute('href') === p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));

// ------------------------------------------------------------ util tampilan
const head = (t, sub, extra = '') => `<section class="page-h"><div class="wrap"><h1>${e(t)}</h1>${sub ? `<p>${e(sub)}</p>` : ''}${extra}</div></section>`;
const empty = (t, d, act = '') => `<div class="empty"><b>${e(t)}</b>${d ? `<p style="margin:0 auto 1rem">${e(d)}</p>` : ''}${act}</div>`;
const consultBtn = (text, label = 'Konsultasi dengan admin') => `<a class="btn y" href="${wa(text)}" target="_blank" rel="noopener">${ic('chat')}${e(label)}</a>`;
const TRACK_INFO = {
  non_rpl: ['NON RPL', 'Untuk calon mahasiswa baru yang mendaftar dengan ijazah terakhirnya.'],
  rpl_s1: ['RPL Lulusan S1', 'Untuk yang sudah lulus D1/D2/D3/D4/S1 dan ingin melanjutkan studi.'],
  rpl_belum: ['RPL Belum Lulus', 'Untuk yang pernah kuliah di kampus lain dan belum lulus.'],
};

// ------------------------------------------------------------ halaman
function heroArt() {
  return `<svg viewBox="0 0 400 440" role="img" aria-label="Ilustrasi belajar dengan laptop dan buku" preserveAspectRatio="xMidYMid slice"><rect width="400" height="440" fill="#1740C8"/><circle cx="305" cy="110" r="68" fill="#FFC61A"/>
  <path d="M0 330C100 300 200 360 400 320V440H0z" fill="#0E2A8F"/><rect x="80" y="190" width="240" height="150" rx="12" fill="#fff"/><rect x="94" y="204" width="212" height="122" rx="6" fill="#E5EBFF"/>
  <rect x="110" y="224" width="100" height="10" rx="5" fill="#1740C8"/><rect x="110" y="246" width="160" height="8" rx="4" fill="#9FB2F5"/><rect x="110" y="264" width="130" height="8" rx="4" fill="#9FB2F5"/><rect x="252" y="278" width="40" height="30" rx="6" fill="#FFC61A"/>
  <path d="M50 340h300l-20 22H70z" fill="#fff"/><rect x="60" y="374" width="150" height="26" rx="5" fill="#FFC61A"/><rect x="72" y="400" width="130" height="24" rx="5" fill="#fff"/>
  <rect x="282" y="374" width="44" height="50" rx="8" fill="#fff"/><path d="M326 386h9a8 8 0 0 1 0 22h-9" stroke="#fff" stroke-width="6" fill="none"/></svg>`;
}
async function pHome() {
  const s = S();
  const tiles = `
    <a class="tile main" href="/daftar" data-link><div>${ic('file')}</div><div><h3>Informasi Pendaftaran</h3><p>Tiga jalur: NON RPL, RPL Lulusan S1, dan RPL Belum Lulus. Cek berkas yang perlu disiapkan, lalu unggah langsung dari akunmu.</p></div></a>
    <a class="tile" href="/prodi" data-link>${ic('school')}<div><h3>Fakultas dan Program Studi</h3><p>Daftar program studi yang mengikuti sumber resmi UT.</p></div></a>
    <a class="tile line" href="/biaya" data-link>${ic('wallet')}<div><h3>Biaya Pendidikan</h3><p>Biaya pendaftaran dan biaya per semester.</p></div></a>
    <a class="tile line" href="/kalender" data-link>${ic('cal')}<div><h3>Kalender Akademik</h3><p>Registrasi, tutorial, ujian, sampai pengumuman nilai.</p></div></a>
    <a class="tile w" href="/layanan" data-link>${ic('laptop')}<div><h3>Layanan Mahasiswa</h3><p>Perpustakaan Digital, E-Learning, dan MyUT.</p></div></a>
    <a class="tile sun w" href="${wa()}" target="_blank" rel="noopener">${ic('chat')}<div><h3>Konsultasi Perkuliahan</h3><p>Bingung pilih jurusan atau jalur? Tanya admin langsung.</p></div></a>`;
  const why = [['Kuliah fleksibel', 'Atur sendiri waktu belajarmu di sela pekerjaan dan kegiatan lain.'], ['Tidak terbatas ruang dan waktu', 'Materi dan tutorial bisa diakses secara online dari mana saja.'],
    ['Biaya pendidikan terjangkau', 'Biaya per semester jelas dan bisa direncanakan dari awal.'], ['Pilihan program studi beragam', 'Dari pendidikan, ekonomi, sains, sampai ilmu sosial dan hukum.'], ['Cocok untuk pekerja maupun lulusan baru', 'Mulai kuliah tanpa harus berhenti bekerja, atau langsung lanjut setelah lulus.']];
  const steps = [['Buat akun', 'Daftar dengan email aktif untuk memantau prosesnya.'], ['Pilih jalur dan isi data', 'NON RPL, RPL Lulusan S1, atau RPL Belum Lulus.'], ['Unggah berkas', 'Format PDF, JPG, atau PNG. Bisa diganti sebelum dikirim.'], ['Admin memeriksa', 'Kamu dikabari kalau ada berkas yang perlu diperbaiki.']];
  return [`<section class="hero"><div class="wrap"><div>
      <h1>${e(s.hero_title)}</h1><p class="lead">${e(s.hero_sub)}</p>
      <div class="btns"><a class="btn y" href="/daftar" data-link>Mulai Pendaftaran</a><a class="btn" href="${wa()}" target="_blank" rel="noopener">${ic('chat')}Konsultasi dengan Admin</a></div>
      <div class="note"><i></i>${e(s.slogan)}</div></div>
      <div class="frame"><div class="pic">${s.hero_image ? `<img src="${e(s.hero_image)}" alt="Suasana belajar bersama SALUT Kota Semarang Hebat">` : heroArt()}</div><div class="sticker">${e(s.hero_sticker)}</div></div></div></section>
    <section class="sec"><div class="wrap"><div class="sec-h"><h2>Mau cari apa hari ini?</h2><p>Semua informasi seputar kuliah di Universitas Terbuka lewat SALUT Semarang, di satu tempat.</p></div><div class="bento">${tiles}</div></div></section>
    <section class="sec gray"><div class="wrap why"><div><h2>Kenapa kuliah di Universitas Terbuka?</h2><p class="muted">UT dirancang untuk mahasiswa yang punya banyak kesibukan. SALUT Semarang membantu urusan administrasinya supaya kamu bisa fokus belajar.</p></div>
      <ul>${why.map(([t, d]) => `<li>${ic('check')}<div><b>${e(t)}</b><span>${e(d)}</span></div></li>`).join('')}</ul></div></section>
    <section class="sec"><div class="wrap"><div class="sec-h"><h2>Alur pendaftaran</h2><p>Semuanya bisa dilakukan online, dari HP maupun komputer.</p></div>
      <ol class="steps">${steps.map(([t, d]) => `<li><b>${e(t)}</b><span>${e(d)}</span></li>`).join('')}</ol></div></section>
    <section class="sec"><div class="wrap"><div class="band"><div><h2>Kuliah Fleksibel, SALUT Siap Mendampingi!</h2><p>Ada yang masih bingung? Admin kami melayani ${e(s.hours)}.</p></div>
      <div class="btns"><a class="btn y" href="/daftar" data-link>Daftar Sekarang</a><a class="btn" style="background:#fff" href="${wa()}" target="_blank" rel="noopener">Chat Admin</a></div></div></div></section>`];
}

async function pProfil() {
  const s = S();
  return [head('Profil SALUT', 'Sentra Layanan Universitas Terbuka di Kota Semarang') + `<section class="sec"><div class="wrap split w"><div>
    ${s.profile_text.split('\n').filter(Boolean).map((p) => `<p>${e(p)}</p>`).join('')}<h3 style="margin-top:2rem">Layanan pendampingan</h3>
    <ul class="check" style="margin-bottom:1.5rem">${s.profile_services.split('\n').filter(Boolean).map((x) => `<li><label style="cursor:default">${ic('check')}<span><b style="text-decoration:none">${e(x)}</b></span></label></li>`).join('')}</ul>
    <div class="btns"><a class="btn y" href="/daftar" data-link>Mulai Pendaftaran</a><a class="btn" href="/kontak" data-link>Lihat kontak dan lokasi</a></div></div>
    <aside class="card g"><h3>${e(s.site_name)}</h3><p class="muted">${e(s.slogan)}</p>
      <ul class="info"><li>${ic('pin')}<span><b>Alamat</b>${e(s.address)}</span></li><li>${ic('clock')}<span><b>Jam operasional</b>${e(s.hours)}</span></li><li>${ic('phone')}<span><b>WhatsApp</b>${e(s.wa)}</span></li></ul></aside></div></section>`];
}

async function pProdi(q) {
  let params = { faculty: q.get('faculty') || '', level: q.get('level') || '', q: q.get('q') || '' };
  const first = await api('/api/public/programs');
  const shell = `${head('Fakultas & Program Studi', 'Data program studi mengikuti informasi resmi Universitas Terbuka.', `<p class="small" style="margin-top:.6rem">${first.lastSync ? `Terakhir disinkronkan dari sumber resmi: ${fmtDate(first.lastSync)}` : 'Daftar program studi diambil dari Pedoman Penyelenggaraan UT 2026/2027.'}</p>`)}
    <section class="sec"><div class="wrap"><div class="filters">
      <label class="f">Fakultas<select id="f-fac"><option value="">Semua fakultas</option>${first.faculties.map((f) => `<option value="${f.id}" ${String(f.id) === params.faculty ? 'selected' : ''}>${e(f.code)} · ${e(f.name)}</option>`).join('')}</select></label>
      <label class="f">Jenjang<select id="f-lvl"><option value="">Semua jenjang</option>${first.levels.map((l) => `<option ${l === params.level ? 'selected' : ''}>${e(l)}</option>`).join('')}</select></label>
      <label class="f">Cari program studi<input id="f-q" type="search" value="${e(params.q)}" placeholder="Misalnya: Manajemen"></label></div>
      <div id="plist"></div></div></section>`;
  const draw = async () => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    const d = await api('/api/public/programs?' + qs);
    const groups = new Map();
    for (const p of d.programs) { const k = p.faculty || ''; if (!groups.has(k)) groups.set(k, { code: p.faculty_code, items: [] }); groups.get(k).items.push(p); }
    $('#plist').innerHTML = d.programs.length ? [...groups].map(([name, g]) => `<div class="fac"><h3>${name ? e(name) : 'Menunggu pemetaan fakultas'}${g.code ? `<span class="chip b">${e(g.code)}</span>` : ''}<span class="chip mute">${g.items.length} program</span></h3>
      ${g.items.map((p) => `<div class="prow"><div><b>${e(p.name)}</b>${p.description ? `<p class="muted small" style="margin:.2rem 0 0">${e(p.description)}</p>` : ''}</div>
        <div class="meta"><span class="chip b">${e(p.level)}</span>${p.fee ? `<span class="chip y">${e(p.fee)}</span>` : `<a class="small" href="${wa('Halo Admin SALUT, saya ingin menanyakan biaya program studi ' + p.name)}" target="_blank" rel="noopener">Tanya biaya</a>`}
        ${p.source_url ? `<a class="small" href="${e(p.source_url)}" target="_blank" rel="noopener">Sumber resmi</a>` : ''}<a class="small" href="/kurikulum?prodi=${p.id}" data-link>Kurikulum</a></div></div>`).join('')}</div>`).join('')
      : empty('Tidak ada program studi yang cocok', 'Coba ganti filter atau kata kunci pencarian.');
  };
  return [shell, () => {
    draw();
    const upd = () => { const u = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString(); history.replaceState(null, '', '/prodi' + (u ? '?' + u : '')); draw(); };
    $('#f-fac').onchange = (ev) => { params.faculty = ev.target.value; upd(); };
    $('#f-lvl').onchange = (ev) => { params.level = ev.target.value; upd(); };
    $('#f-q').oninput = debounce((ev) => { params.q = ev.target.value.trim(); upd(); });
  }];
}

async function pDaftar(q) {
  const d = await api('/api/public/requirements');
  let track = TRACK_INFO[q.get('jalur')] ? q.get('jalur') : 'non_rpl';
  const view = () => {
    const reqs = d.requirements.filter((r) => r.track === track);
    const files = d.files.filter((f) => f.track === track);
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('chk_' + track) || '{}'); } catch { /* abaikan */ }
    $('#dview').innerHTML = `<div class="split w"><div><h2 style="font-size:1.6rem">Berkas untuk jalur ${e(TRACK_INFO[track][0])}</h2><p class="muted">${e(TRACK_INFO[track][1])} Centang berkas yang sudah siap sebagai pengingat; unggah resminya setelah kamu punya akun.</p>
      ${reqs.length ? `<ul class="check">${reqs.map((r) => `<li><label><input type="checkbox" data-r="${r.id}" ${saved[r.id] ? 'checked' : ''}><span><b>${e(r.label)}</b>${r.description ? `<small>${e(r.description)}</small>` : ''}</span></label></li>`).join('')}</ul>` : empty('Persyaratan belum tersedia', 'Hubungi admin untuk informasi berkas terbaru.')}
      <p class="small muted" style="margin-top:1rem">Format unggahan: PDF, JPG, JPEG, atau PNG, maksimal 5 MB per berkas.</p></div>
      <aside><div class="card g"><b style="color:var(--ink)">Kesiapan berkas</b><p id="prog" class="small muted" style="margin:.3rem 0 .6rem"></p><div class="bar" aria-hidden="true"><i id="progbar" style="width:0"></i></div>
      <div class="btns" style="margin-top:1.2rem"><button class="btn y" id="go">Mulai daftar jalur ini</button></div></div>
      ${files.length ? `<div class="card" style="margin-top:1rem"><b style="color:var(--ink)">Unduh berkas pendukung</b><ul class="info" style="margin-top:.8rem">${files.map((f) => `<li>${ic('download')}<a href="${e(f.url)}" target="_blank" rel="noopener">${e(f.title)}</a></li>`).join('')}</ul></div>` : ''}</aside></div>`;
    const upd = () => { const n = $$('#dview input[type=checkbox]').filter((c) => c.checked).length; $('#prog').textContent = `${n} dari ${reqs.length} berkas sudah siap`; $('#progbar').style.width = (reqs.length ? (n / reqs.length) * 100 : 0) + '%'; };
    $$('#dview input[type=checkbox]').forEach((c) => (c.onchange = () => { saved[c.dataset.r] = c.checked; try { localStorage.setItem('chk_' + track, JSON.stringify(saved)); } catch { /* abaikan */ } upd(); }));
    upd();
    $('#go').onclick = () => go('/akun?jalur=' + track);
    $$('#dtabs .tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.t === track));
  };
  return [`${head('Pendaftaran Mahasiswa Baru', 'Pilih jalur yang sesuai dengan kondisimu. Persyaratan tiap jalur berbeda.')}
    <section class="sec"><div class="wrap"><div class="tabs" id="dtabs" role="tablist">${Object.entries(TRACK_INFO).map(([k, [n]]) => `<button class="tab" role="tab" data-t="${k}">${e(n)}</button>`).join('')}</div><div id="dview"></div></div></section>`,
  () => { view(); $$('#dtabs .tab').forEach((t) => (t.onclick = () => { track = t.dataset.t; history.replaceState(null, '', '/daftar?jalur=' + track); view(); })); }];
}

async function pBiaya() {
  const { fees } = await api('/api/public/fees');
  const by = (c) => fees.filter((f) => f.category === c);
  const SEC = [
    ['pendaftaran', 'admin', 'Biaya pendaftaran dan layanan', 'Dibayar saat mendaftar. Layanan SALUT berlaku per semester.'],
    ['sipas', 'sipas', 'Diploma dan Sarjana: paket SIPAS NON TTM', 'Tanpa tutorial tatap muka. Berlaku untuk FEB, FHISIP, FST, dan FKIP. Biaya per semester.'],
    ['nonsistem', 'nonsistem', 'Diploma dan Sarjana: Non-Sistem Paket', 'Biaya dihitung per SKS yang diambil tiap semester.'],
    ['pgsd', 'pgsd', 'Sarjana PGSD dan PGPAUD FKIP', 'Berbeda untuk yang sudah mengajar (inservice) dan belum pernah mengajar (preservice).'],
  ];
  let filter = 'all', term = '';
  const draw = () => {
    $('#fees').innerHTML = SEC.filter(([k]) => filter === 'all' || filter === k).map(([k, cat, title, sub]) => {
      const rows = by(cat).filter((f) => !term || (f.name + f.note).toLowerCase().includes(term));
      if (!rows.length) return '';
      const body = cat === 'admin'
        ? `<div class="grid g3" id="pendaftaran">${rows.map((f) => `<div class="price"><b>${e(f.name)}</b><span class="v">${e(f.amount_text)}</span><span class="small">${e(f.note || '')}</span></div>`).join('')}</div>`
        : `<div class="scroll"><table class="tbl"><thead><tr><th>Program</th><th class="num">Biaya</th></tr></thead><tbody>${rows.map((f) => `<tr><td>${e(f.name)}${f.note ? `<br><span class="small muted">${e(f.note)}</span>` : ''}</td><td class="num">${e(f.amount_text)}</td></tr>`).join('')}</tbody></table></div>`;
      return `<div style="margin-bottom:2.5rem"><h2 style="font-size:1.5rem;margin-bottom:.2em">${e(title)}</h2><p class="muted small">${e(sub)}</p>${body}</div>`;
    }).join('') || empty('Biaya tidak ditemukan', 'Coba kata kunci lain, atau tanyakan langsung ke admin.');
  };
  return [`${head('Biaya Pendaftaran & Pendidikan', 'Rincian biaya yang perlu disiapkan, dari pendaftaran sampai tiap semester.')}
    <section class="sec"><div class="wrap"><div class="filters"><div class="tabs" id="ftabs" style="margin:0">${[['all', 'Semua'], ['pendaftaran', 'Pendaftaran'], ['sipas', 'SIPAS NON TTM'], ['nonsistem', 'Non-Sistem'], ['pgsd', 'PGSD & PGPAUD']].map(([k, l]) => `<button class="tab ${k === 'all' ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
      <label class="f" style="margin:0"><input id="fq" type="search" placeholder="Cari program studi atau jenis biaya" aria-label="Cari biaya"></label></div>
      <div id="fees"></div><div class="alert warn">${e(rupiahNote)}</div>
      <div class="btns">${consultBtn('Halo Admin SALUT Kota Semarang Hebat, saya ingin konsultasi mengenai biaya kuliah di Universitas Terbuka.', 'Konsultasi biaya dengan admin')}</div></div></section>`,
  () => { draw(); $$('#ftabs .tab').forEach((t) => (t.onclick = () => { filter = t.dataset.k; $$('#ftabs .tab').forEach((x) => x.classList.toggle('on', x === t)); draw(); })); $('#fq').oninput = debounce((ev) => { term = ev.target.value.trim().toLowerCase(); draw(); }, 150); }];
}

async function pKurikulum(q) {
  const pid = Number(q.get('prodi')) || 0;
  const d = await api('/api/public/curriculum' + (pid ? '?prodi=' + pid : ''));
  const cur = d.programs.find((p) => p.id === pid);
  const list = `<div class="filters"><label class="f">Cari program studi<input id="kq" type="search" placeholder="Misalnya: Akuntansi"></label></div><div id="klist"></div>`;
  const detail = () => {
    if (!cur) return '';
    const bySem = {};
    (d.courses || []).forEach((c) => (bySem[c.semester || 0] ||= []).push(c));
    const total = (d.courses || []).reduce((a, c) => a + (c.sks || 0), 0);
    return `<div class="card g" style="margin-bottom:2rem"><h2 style="font-size:1.6rem">${e(cur.level)} ${e(cur.name)}</h2><p class="muted small">${e(cur.faculty || 'Fakultas belum dipetakan')}</p>
      <div class="btns">${(d.docs || []).map((x) => `<a class="btn sm" href="${e(x.url)}" target="_blank" rel="noopener">${ic('eye')}Lihat ${e(x.title)}</a><a class="btn sm y" href="${e(x.url)}" download>${ic('download')}Unduh</a>`).join('')}</div>
      ${(d.docs || []).length ? '' : '<p class="small muted" style="margin:0">Dokumen katalog PDF untuk program studi ini belum diunggah.</p>'}</div>
      ${(d.courses || []).length ? `<p class="muted small">${d.courses.length} mata kuliah, total ${total} SKS</p>${Object.keys(bySem).sort((a, b) => a - b).map((s) => `<h3 style="margin-top:1.5rem">${s === '0' ? 'Semester belum ditentukan' : 'Semester ' + s}</h3><div class="scroll"><table class="tbl"><thead><tr><th>Kode</th><th>Mata kuliah</th><th class="num">SKS</th></tr></thead><tbody>${bySem[s].map((c) => `<tr><td>${e(c.code || '-')}</td><td>${e(c.name)}</td><td class="num">${e(c.sks ?? '-')}</td></tr>`).join('')}</tbody></table></div>`).join('')}`
        : empty('Daftar mata kuliah belum tersedia', 'Admin sedang melengkapi data. Sementara itu, kurikulum resmi bisa dilihat di situs UT.', `<a class="btn" href="${e(S().ut_source_url)}" target="_blank" rel="noopener">${ic('ext')}Buka situs UT</a>`)}`;
  };
  return [`${head('Katalog Kurikulum', 'Mata kuliah, SKS, dan dokumen kurikulum per program studi.')}<section class="sec"><div class="wrap">
    ${(d.generalDocs || []).length ? `<div class="card" style="margin-bottom:2rem"><b style="color:var(--ink)">Katalog umum</b><div class="btns" style="margin-top:.8rem">${d.generalDocs.map((x) => `<a class="btn sm" href="${e(x.url)}" target="_blank" rel="noopener">${ic('eye')}Lihat ${e(x.title)}</a><a class="btn sm y" href="${e(x.url)}" download>${ic('download')}Unduh</a>`).join('')}</div></div>` : ''}
    ${detail()}<h2 style="font-size:1.4rem;margin-top:${cur ? '3rem' : '0'}">${cur ? 'Program studi lain' : 'Pilih program studi'}</h2>${list}</div></section>`,
  () => {
    const draw = (t = '') => {
      const items = d.programs.filter((p) => p.name.toLowerCase().includes(t));
      const g = new Map();
      items.forEach((p) => { const k = p.faculty || 'Menunggu pemetaan fakultas'; if (!g.has(k)) g.set(k, []); g.get(k).push(p); });
      $('#klist').innerHTML = items.length ? [...g].map(([k, ps]) => `<div class="fac"><h3 style="font-size:1.1rem">${e(k)}</h3><div class="tabs">${ps.map((p) => `<a class="tab ${p.id === pid ? 'on' : ''}" href="/kurikulum?prodi=${p.id}" data-link>${e(p.level)} ${e(p.name)}${p.courses ? ` · ${p.courses} MK` : ''}</a>`).join('')}</div></div>`).join('') : empty('Program studi tidak ditemukan');
    };
    draw();
    $('#kq').oninput = debounce((ev) => draw(ev.target.value.trim().toLowerCase()), 150);
  }];
}

async function pKalender(q) {
  const d = await api('/api/public/calendar?' + new URLSearchParams({ year: q.get('year') || '', semester: q.get('semester') || '' }));
  const s = S();
  const pdf = s.academic_calendar_pdf ? `<a class="btn sm y" href="${e(s.academic_calendar_pdf)}" target="_blank" rel="noopener">${ic('download')}Unduh kalender PDF</a>` : '';
  const official = s.academic_calendar_url ? `<a class="btn sm" href="${e(s.academic_calendar_url)}" target="_blank" rel="noopener">${ic('ext')}Kalender resmi UT</a>` : '';
  const filt = `<div class="filters"><label class="f">Tahun akademik<select id="cy">${d.years.map((y) => `<option ${y === d.year ? 'selected' : ''}>${e(y)}</option>`).join('')}</select></label>
    <label class="f">Semester<select id="cs"><option value="">Semua</option>${d.semesters.map((x) => `<option ${x === (q.get('semester') || '') ? 'selected' : ''}>${e(x)}</option>`).join('')}</select></label>
    <div class="btns">${pdf}${d.events.length ? `<a class="btn sm" href="/api/public/calendar.ics?year=${encodeURIComponent(d.year)}">${ic('bell')}Pengingat (.ics)</a>` : ''}${official}</div></div>`;
  if (!d.events.length) return [`${head('Kalender Akademik', 'Jadwal registrasi, pembayaran, tutorial, ujian, dan pengumuman nilai.')}<section class="sec"><div class="wrap">${pdf || official ? `<div class="btns" style="margin-bottom:1.5rem">${pdf}${official}</div>` : ''}${empty('Jadwal belum diisi', 'Admin belum memasukkan agenda kalender akademik. Tanyakan jadwal terbaru ke admin atau lihat di situs resmi UT.', consultBtn('Halo Admin SALUT, saya ingin menanyakan jadwal kalender akademik UT.', 'Tanya jadwal ke admin'))}</div></section>`];
  const first = d.events[0].start_date.slice(0, 7);
  const today = new Date().toISOString().slice(0, 7);
  const last = d.events[d.events.length - 1].start_date.slice(0, 7);
  let ym = today >= first && today <= last ? today : first;
  const gcal = (ev) => { const f = (x) => x.replace(/-/g, ''); const n = new Date((ev.end_date || ev.start_date) + 'T00:00:00Z'); n.setUTCDate(n.getUTCDate() + 1); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title)}&dates=${f(ev.start_date)}/${n.toISOString().slice(0, 10).replace(/-/g, '')}&details=${encodeURIComponent((ev.note || '') + ' (Kalender akademik UT via SALUT Semarang)')}`; };
  const drawMonth = () => {
    const [Y, M] = ym.split('-').map(Number);
    const days = new Date(Y, M, 0).getDate(), off = (new Date(Y, M - 1, 1).getDay() + 6) % 7;
    const evOn = (day) => { const dt = `${ym}-${String(day).padStart(2, '0')}`; return d.events.filter((ev) => dt >= ev.start_date && dt <= (ev.end_date || ev.start_date)); };
    $('#month').innerHTML = `<div class="btns" style="align-items:center;margin-bottom:1rem"><button class="btn sm" id="pm" aria-label="Bulan sebelumnya">‹</button><b style="color:var(--ink);min-width:9ch;text-align:center">${new Date(Y, M - 1, 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</b><button class="btn sm" id="nm" aria-label="Bulan berikutnya">›</button></div>
      <div class="cal">${['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((x) => `<div class="dh">${x}</div>`).join('')}${Array(off).fill('<div class="d x"></div>').join('')}
      ${Array.from({ length: days }, (_, i) => { const day = i + 1, es = evOn(day); const t = `${ym}-${String(day).padStart(2, '0')}` === new Date().toISOString().slice(0, 10); return `<div class="d ${t ? 'today' : ''}"><b>${day}</b>${es.slice(0, 3).map((x) => `<span class="ev ${x.important ? 'imp' : ''}" title="${e(x.title)}">${e(x.title)}</span>`).join('')}</div>`; }).join('')}</div>`;
    const mv = (n) => { const dt = new Date(Y, M - 1 + n, 1); ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; drawMonth(); };
    $('#pm').onclick = () => mv(-1); $('#nm').onclick = () => mv(1);
  };
  return [`${head('Kalender Akademik', 'Jadwal registrasi, pembayaran, tutorial, ujian, dan pengumuman nilai.')}<section class="sec"><div class="wrap">${filt}
    <div class="split w" style="gap:2.5rem"><div><div id="month"></div></div><div><h2 style="font-size:1.4rem">Daftar agenda</h2><ul class="agenda">${d.events.map((ev) => `<li class="${ev.important ? 'imp' : ''}"><time>${fmtDate(ev.start_date, { day: 'numeric', month: 'short' })}${ev.end_date && ev.end_date !== ev.start_date ? ' – ' + fmtDate(ev.end_date, { day: 'numeric', month: 'short' }) : ''}</time>
      <div><b style="color:var(--ink)">${e(ev.title)}</b>${ev.note ? `<div class="small muted">${e(ev.note)}</div>` : ''}<span class="chip ${ev.important ? 'y' : ''}" style="margin-top:.3rem">${ev.important ? 'Penting · ' : ''}${e(ev.category || 'Akademik')}</span></div>
      <a class="small" href="${gcal(ev)}" target="_blank" rel="noopener">${ic('bell')} Ingatkan</a></li>`).join('')}</ul></div></div></div></section>`,
  () => { drawMonth(); const nav = () => go('/kalender?' + new URLSearchParams({ year: $('#cy').value, semester: $('#cs').value })); $('#cy').onchange = nav; $('#cs').onchange = nav; }];
}

async function pLayanan() {
  const ICO = { pustaka: 'library', elearning: 'laptop', myut: 'users' };
  return [`${head('Layanan Universitas Terbuka', 'Tiga layanan utama yang akan kamu pakai selama kuliah.')}<section class="sec"><div class="wrap"><div class="grid g3">${B.services.map((v) => `<article class="svc">${ic(ICO[v.slug] || 'book')}<h3>${e(v.title)}</h3><p>${e(v.description)}</p>${v.url ? `<a class="btn" href="${e(v.url)}" target="_blank" rel="noopener">Buka ${e(v.title)}${ic('ext')}</a>` : ''}</article>`).join('')}</div>
    <p class="small muted" style="margin-top:1.5rem">Tautan mengarah ke situs resmi Universitas Terbuka. Kalau ada yang tidak bisa dibuka, kabari admin lewat WhatsApp.</p></div></section>`];
}

async function pKontak() {
  const s = S();
  return [`${head('Kontak & Lokasi', 'Tanya apa saja soal pendaftaran dan perkuliahan di UT.')}<section class="sec"><div class="wrap split">
    <div><ul class="info"><li>${ic('phone')}<span><b>WhatsApp admin</b>${e(s.wa)}</span></li><li>${ic('insta')}<span><b>Instagram</b>@${e(s.instagram.replace('@', ''))}</span></li><li>${ic('pin')}<span><b>Alamat</b>${e(s.address)}</span></li><li>${ic('clock')}<span><b>Jam operasional admin</b>${e(s.hours)}</span></li></ul>
      <div class="btns" style="margin:1.5rem 0"><a class="btn y" href="${wa()}" target="_blank" rel="noopener">${ic('chat')}WhatsApp</a><a class="btn" href="${ig()}" target="_blank" rel="noopener">${ic('insta')}Instagram</a></div>
      <iframe class="map" title="Peta lokasi SALUT Kota Semarang Hebat" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(s.address)}&output=embed"></iframe></div>
    <form class="card" id="cf" novalidate><h2 style="font-size:1.5rem">Kirim pesan</h2><div id="cmsg"></div>
      <label class="f">Nama<input name="name" required autocomplete="name"></label><div class="row c2"><label class="f">Email<input name="email" type="email" autocomplete="email"></label><label class="f">Nomor HP<input name="phone" type="tel" autocomplete="tel"></label></div>
      <label class="f">Pesan<textarea name="message" required placeholder="Tulis pertanyaanmu di sini"></textarea></label><button class="btn b" type="submit">Kirim pesan</button></form></div></section>`,
  () => { $('#cf').onsubmit = async (ev) => { ev.preventDefault(); const f = Object.fromEntries(new FormData(ev.target)); try { await send('/api/public/contact', f); $('#cmsg').innerHTML = '<div class="alert ok">Pesan terkirim. Admin akan membalas lewat email atau WhatsApp pada jam operasional.</div>'; ev.target.reset(); } catch (err) { $('#cmsg').innerHTML = `<div class="alert err">${e(err.message)}</div>`; } }; }];
}

// ------------------------------------------------------------ akun & pendaftaran
const STATUS = { draft: ['Draft', ''], dikirim: ['Menunggu pemeriksaan', 'y'], diperiksa: ['Sedang diperiksa', 'b'], perlu_perbaikan: ['Perlu perbaikan', 'bad'], lengkap: ['Berkas lengkap', 'ok'], ditolak: ['Ditolak', 'bad'] };
const DOCST = { menunggu: ['Menunggu pemeriksaan', 'y'], perlu_perbaikan: ['Perlu perbaikan', 'bad'], diterima: ['Diterima', 'ok'] };
const MAXB = 5 * 1024 * 1024;

async function pAkun(q) {
  const { user } = await api('/api/auth/me');
  if (!user) {
    let mode = q.get('mode') === 'daftar' || q.get('jalur') ? 'daftar' : 'masuk';
    return [`${head('Akun Pendaftar', 'Masuk atau buat akun untuk mengunggah berkas dan memantau status pendaftaran.')}<section class="sec"><div class="wrap" style="max-width:560px"><div class="tabs"><button class="tab" data-m="masuk">Masuk</button><button class="tab" data-m="daftar">Buat akun</button></div><form class="card" id="af" novalidate></form></div></section>`,
      () => {
        const draw = () => {
          $$('.tabs .tab').forEach((t) => t.setAttribute('aria-selected', t.dataset.m === mode));
          $('#af').innerHTML = `<div id="amsg"></div>${mode === 'daftar' ? `<label class="f">Nama lengkap<input name="name" required autocomplete="name"></label><label class="f">Nomor HP / WhatsApp<input name="phone" type="tel" autocomplete="tel"></label>` : ''}
            <label class="f">Email<input name="email" type="email" required autocomplete="email"></label><label class="f">Kata sandi${mode === 'daftar' ? ' <small>(minimal 8 karakter)</small>' : ''}<input name="password" type="password" required autocomplete="${mode === 'daftar' ? 'new-password' : 'current-password'}"></label>
            <button class="btn b" type="submit">${mode === 'daftar' ? 'Buat akun' : 'Masuk'}</button>`;
        };
        draw();
        $$('.tabs .tab').forEach((t) => (t.onclick = () => { mode = t.dataset.m; draw(); }));
        $('#af').onsubmit = async (ev) => {
          ev.preventDefault();
          try { const r = await send('/api/auth/' + (mode === 'daftar' ? 'register' : 'login'), Object.fromEntries(new FormData(ev.target))); if (r.role && r.role !== 'student') { location.href = '/admin'; return; } go('/akun' + (q.get('jalur') ? '?jalur=' + q.get('jalur') : ''), true); }
          catch (err) { $('#amsg').innerHTML = `<div class="alert err">${e(err.message)}</div>`; }
        };
      }];
  }
  if (user.role !== 'student') {
    return [`${head('Akun admin', `Masuk sebagai ${user.name}`)}<section class="sec"><div class="wrap"><div class="btns"><a class="btn y" href="/admin">Buka dashboard admin</a><button class="btn" id="lo">Keluar</button></div></div></section>`, () => { $('#lo').onclick = logout; }];
  }
  let data = await api('/api/me');
  if (!data.application && TRACK_INFO[q.get('jalur')]) data = { ...data, ...(await send('/api/me/application', { track: q.get('jalur') })) };
  const root = () => {
    const a = data.application;
    if (!a) {
      return `<h2 style="font-size:1.5rem">Pilih jalur pendaftaran</h2><div class="grid g3">${Object.entries(TRACK_INFO).map(([k, [n, d]]) => `<button class="card" style="text-align:left;cursor:pointer;font:inherit" data-pick="${k}"><b style="color:var(--ink);font-size:1.1rem">${e(n)}</b><p class="muted small" style="margin:.4rem 0 0">${e(d)}</p></button>`).join('')}</div>`;
    }
    const st = STATUS[a.status] || ['', ''];
    const pr = data.progress;
    const missing = data.items.filter((i) => !i.doc);
    return `<div class="card g" style="margin-bottom:1.5rem"><div class="top" style="display:flex;flex-wrap:wrap;gap:.6rem;justify-content:space-between;align-items:center"><div><b style="color:var(--ink);font-size:1.15rem">Jalur ${e(a.track_label)}</b>${!a.locked ? ' <button class="btn sm ghost" id="chg">Ganti jalur</button>' : ''}</div><span class="chip ${st[1]}">${st[0]}</span></div>
      <div class="bar" style="margin:1rem 0 .4rem"><i style="width:${pr.total ? (pr.uploaded / pr.total) * 100 : 0}%"></i></div><p class="small muted" style="margin:0">${pr.uploaded} dari ${pr.total} berkas diunggah · ${pr.accepted} diterima</p>
      ${a.admin_note ? `<div class="alert warn" style="margin:1rem 0 0"><b>Catatan admin:</b> ${e(a.admin_note)}</div>` : ''}</div>
      ${!a.locked && missing.length ? `<div class="alert warn"><b>Berkas belum lengkap.</b> Masih perlu diunggah:<ul>${missing.map((m) => `<li>${e(m.label)}</li>`).join('')}</ul></div>` : ''}
      ${a.locked ? `<div class="alert ok">Pendaftaran sudah dikirim dan dikunci. Admin akan memeriksa berkasmu. Kalau ada yang perlu diperbaiki, statusnya berubah dan kamu bisa mengunggah ulang.</div>` : ''}
      <div class="split w" style="gap:2rem"><div><h3>Berkas persyaratan</h3><div class="grid">${data.items.map((i) => {
        const d = i.doc, ds = d ? DOCST[d.status] : null;
        return `<div class="doc ${d?.status === 'perlu_perbaikan' ? 'bad' : d?.status === 'diterima' ? 'ok' : ''}"><div class="top"><div><b style="color:var(--ink)">${e(i.label)}</b>${i.description ? `<div class="small muted">${e(i.description)}</div>` : ''}</div><span class="chip ${ds ? ds[1] : 'mute'}">${ds ? ds[0] : 'Belum diunggah'}</span></div>
          ${d ? `<div class="small">${ic('file')} ${e(d.original)} <span class="muted">(${Math.round(d.size / 1024)} KB)</span></div>` : ''}${d?.reason ? `<div class="alert err" style="margin:0">${e(d.reason)}</div>` : ''}
          <div class="acts">${d ? `<a class="btn sm ghost" href="/api/me/docs/${i.id}/file" target="_blank" rel="noopener">${ic('eye')}Lihat</a>` : ''}${!a.locked && d?.status !== 'diterima' ? `<label class="btn sm ${d ? '' : 'y'}" style="cursor:pointer">${ic('upload')}${d ? 'Ganti berkas' : 'Pilih berkas'}<input class="hid" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" data-up="${i.id}"></label>` : ''}${d && !a.locked && d.status !== 'diterima' ? `<button class="btn sm danger" data-del="${i.id}">${ic('trash')}Hapus</button>` : ''}</div></div>`;
      }).join('')}</div></div>
      <aside><h3>Data calon mahasiswa</h3><form class="card" id="pf" novalidate><div id="pmsg"></div>
        <label class="f">Nama lengkap<input name="full_name" value="${e(a.full_name)}" ${a.locked ? 'disabled' : ''}></label><label class="f">Nomor HP / WhatsApp<input name="phone" value="${e(a.phone)}" ${a.locked ? 'disabled' : ''}></label>
        <label class="f">Program studi pilihan<select name="program_id" ${a.locked ? 'disabled' : ''}><option value="">Pilih program studi</option>${data.programs.map((p) => `<option value="${p.id}" ${p.id === a.program_id ? 'selected' : ''}>${e(p.level)} ${e(p.name)}</option>`).join('')}</select></label>
        <label class="f">Pendidikan terakhir<input name="last_education" value="${e(a.last_education)}" placeholder="Misalnya: SMA/SMK, D3, S1" ${a.locked ? 'disabled' : ''}></label>
        ${a.locked ? '' : '<button class="btn" type="submit">Simpan data</button>'}</form>
        ${a.locked ? '' : `<div id="smsg" style="margin-top:1rem"></div><button class="btn b" id="submit" style="margin-top:.5rem;width:100%;justify-content:center">Kirim pendaftaran</button><p class="small muted" style="margin-top:.6rem">Setelah dikirim, data dan berkas dikunci sampai admin memeriksa.</p>`}</aside></div>`;
  };
  return [`${head('Pendaftaran Saya', `Halo, ${user.name}. Pantau dan lengkapi pendaftaranmu di sini.`, '<div class="btns" style="margin-top:1rem"><button class="btn sm ghost" id="lo">Keluar</button></div>')}<section class="sec"><div class="wrap" id="akun"></div></section>`,
    () => {
      $('#lo').onclick = logout;
      const paint = () => {
        $('#akun').innerHTML = root();
        $$('[data-pick]').forEach((b) => (b.onclick = async () => { data = { ...data, ...(await send('/api/me/application', { track: b.dataset.pick })) }; paint(); }));
        $('#chg') && ($('#chg').onclick = () => { if (confirm('Mengganti jalur akan menghapus berkas yang sudah diunggah. Lanjutkan?')) { data.application = null; paint(); } });
        $$('[data-up]').forEach((inp) => (inp.onchange = async () => {
          const f = inp.files[0]; if (!f) return;
          if (!/\.(pdf|jpe?g|png)$/i.test(f.name)) return alert('Format file harus PDF, JPG, JPEG, atau PNG.');
          if (f.size > MAXB) return alert('Ukuran file maksimal 5 MB.');
          const fd = new FormData(); fd.append('file', f);
          try { data = { ...data, ...(await api('/api/me/docs/' + inp.dataset.up, { method: 'POST', body: fd })) }; paint(); } catch (err) { alert(err.message); }
        }));
        $$('[data-del]').forEach((b) => (b.onclick = async () => { if (confirm('Hapus berkas ini?')) { data = { ...data, ...(await api('/api/me/docs/' + b.dataset.del, { method: 'DELETE' })) }; paint(); } }));
        $('#pf') && ($('#pf').onsubmit = async (ev) => { ev.preventDefault(); try { data = { ...data, ...(await send('/api/me/application', Object.fromEntries(new FormData(ev.target)), 'PUT')) }; paint(); $('#pmsg').innerHTML = '<div class="alert ok">Data tersimpan.</div>'; } catch (err) { $('#pmsg').innerHTML = `<div class="alert err">${e(err.message)}</div>`; } });
        $('#submit') && ($('#submit').onclick = async () => {
          if ($('#pf')) { try { data = { ...data, ...(await send('/api/me/application', Object.fromEntries(new FormData($('#pf'))), 'PUT')) }; } catch { /* lanjut, validasi server */ } }
          try { if (!confirm('Kirim pendaftaran sekarang? Setelah dikirim, data dikunci sampai admin memeriksa.')) return; data = { ...data, ...(await send('/api/me/submit')) }; paint(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
          catch (err) { paint(); $('#smsg').innerHTML = `<div class="alert err"><b>${e(err.message)}</b>${err.data?.problems ? `<ul>${err.data.problems.map((p) => `<li>${e(p)}</li>`).join('')}</ul>` : ''}</div>`; }
        });
      };
      paint();
    }];
}
async function logout() { await send('/api/auth/logout'); go('/akun', true); }

// ------------------------------------------------------------ router
const ROUTES = { '/': pHome, '/profil': pProfil, '/prodi': pProdi, '/daftar': pDaftar, '/biaya': pBiaya, '/kurikulum': pKurikulum, '/kalender': pKalender, '/layanan': pLayanan, '/kontak': pKontak, '/akun': pAkun };
const TITLES = { '/': 'SALUT Semarang Hebat — Sentra Layanan Universitas Terbuka', '/profil': 'Profil SALUT Semarang Hebat', '/prodi': 'Fakultas & Program Studi', '/daftar': 'Pendaftaran Mahasiswa Baru', '/biaya': 'Biaya Pendaftaran & Pendidikan', '/kurikulum': 'Katalog Kurikulum', '/kalender': 'Kalender Akademik', '/layanan': 'Layanan Universitas Terbuka', '/kontak': 'Kontak & Lokasi', '/akun': 'Akun Pendaftar' };
let navSeq = 0;
async function render(push) {
  const seq = ++navSeq;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const fn = ROUTES[path] || pHome;
  $('#drawer')?.classList.remove('open');
  markNav(ROUTES[path] ? path : '/');
  try {
    const [html, mount] = await fn(new URLSearchParams(location.search));
    if (seq !== navSeq) return;
    $('#app').innerHTML = html;
    if (mount) mount();
  } catch (err) {
    $('#app').innerHTML = `<div class="wrap sec">${empty('Halaman belum bisa dimuat', err.message || 'Periksa koneksi internetmu lalu coba lagi.', '<button class="btn" onclick="location.reload()">Muat ulang</button>')}</div>`;
  }
  document.title = TITLES[path] || TITLES['/'];
  if (location.hash) $(location.hash)?.scrollIntoView(); else if (push !== 'keep') window.scrollTo(0, 0);
}
function go(url, replace) { replace ? history.replaceState(null, '', url) : history.pushState(null, '', url); render(); }
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('a[data-link]');
  if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey || a.target) return;
  ev.preventDefault();
  go(a.getAttribute('href'));
});
window.addEventListener('popstate', () => render('keep'));

// ------------------------------------------------------------ chatbot Tanya SALUT KOSEM
function chatbot() {
  const s = S();
  if (s.chatbot_enabled !== '1') return;
  const host = $('#chat');
  let st = { token: '', msgs: [] };
  try { st = JSON.parse(sessionStorage.getItem('kosem') || 'null') || st; } catch { /* abaikan */ }
  const newToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!st.token) st.token = newToken();
  const save = () => { try { sessionStorage.setItem('kosem', JSON.stringify(st)); } catch { /* abaikan */ } };
  const QUICK = [['Informasi Pendaftaran Mahasiswa Baru', 'Bagaimana cara mendaftar mahasiswa baru?'], ['Persyaratan Berkas Pendaftaran', 'Apa saja persyaratan berkas pendaftaran?'], ['Informasi Fakultas dan Program Studi', 'Fakultas dan program studi apa saja yang ada?'],
    ['Biaya Pendaftaran dan Kuliah', 'Berapa biaya pendaftaran dan kuliah?'], ['Informasi RPL dan NON RPL', 'Apa bedanya RPL dan NON RPL?'], ['Kalender Akademik', 'Bagaimana jadwal kalender akademik?'], ['Katalog Kurikulum', 'Di mana saya bisa lihat katalog kurikulum?'],
    ['Layanan Universitas Terbuka', 'Apa saja layanan Universitas Terbuka?'], ['Informasi SALUT Semarang Hebat', 'Apa itu SALUT Semarang Hebat dan apa layanannya?'], ['Hubungi Admin', '__admin__']];
  const fmt = (t) => String(t).split(/\n{2,}/).map((p) => {
    const lines = p.split('\n');
    if (lines.every((l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l))) return `<ul>${lines.map((l) => `<li>${inl(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(inl).join('<br>')}</p>`;
  }).join('');
  const inl = (l) => e(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const hand = () => `<div class="hand"><a class="btn y sm" href="${wa()}" target="_blank" rel="noopener">${ic('chat')}CHAT ADMIN SEKARANG</a><a class="btn sm" href="${ig()}" target="_blank" rel="noopener">${ic('insta')}@${e(s.instagram.replace('@', ''))}</a></div>`;
  const msgHtml = (m) => `<div class="m ${m.r}">${m.r === 'me' ? e(m.t) : fmt(m.t)}${m.links?.length ? `<div class="lk">${m.links.map((l) => (l.external || /^https?:/.test(l.href) ? `<a href="${e(l.href)}" target="_blank" rel="noopener">${e(l.label)}</a>` : `<a href="${e(l.href)}" data-link>${e(l.label)}</a>`)).join('')}</div>` : ''}${m.handoff ? hand() : ''}</div>`;
  let win = null;
  const open = () => {
    host.innerHTML = '';
    win = document.createElement('section');
    win.className = 'cb-win'; win.setAttribute('role', 'dialog'); win.setAttribute('aria-label', s.chatbot_name);
    win.innerHTML = `<div class="cb-h"><span class="cb-av">${ic('chat')}</span><div class="t"><b>${e(s.chatbot_name)}</b><span>${e(s.chatbot_slogan)}</span></div>
      <button data-a="new" title="Mulai percakapan baru" aria-label="Mulai percakapan baru">${ic('refresh')}</button><button data-a="min" title="Perkecil" aria-label="Perkecil">${ic('min')}</button><button data-a="close" title="Tutup" aria-label="Tutup chatbot">${ic('x')}</button></div>
      <div class="cb-body" id="cbb" aria-live="polite"></div><form class="cb-in"><input id="cbi" maxlength="500" placeholder="Tulis pertanyaanmu…" aria-label="Pesan" autocomplete="off"><button aria-label="Kirim">${ic('send')}</button></form>
      <div class="cb-note">Asisten virtual AI, bukan admin manusia. Jangan kirim KTP atau data pribadi lewat chat.</div>`;
    host.appendChild(win);
    paint();
    win.querySelector('form').onsubmit = (ev) => { ev.preventDefault(); const i = $('#cbi'); const v = i.value.trim(); if (v) { i.value = ''; ask(v); } };
    win.onclick = (ev) => {
      const b = ev.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'close') { win.classList.add('closing'); setTimeout(closeWin, 170); }
      if (b.dataset.a === 'min') win.classList.toggle('min');
      if (b.dataset.a === 'new') { st = { token: newToken(), msgs: [] }; save(); paint(); }
    };
    $('#cbi').focus();
  };
  const closeWin = () => { host.innerHTML = `<button class="cb-fab" aria-label="Buka chatbot ${e(s.chatbot_name)}">${ic('chat')}<span>${e(s.chatbot_name)}</span></button>`; host.firstChild.onclick = open; win = null; };
  const body = () => $('#cbb');
  const scroll = () => { const b = body(); if (b) b.scrollTop = b.scrollHeight; };
  const paint = () => {
    const b = body(); if (!b) return;
    b.innerHTML = msgHtml({ r: 'bot', t: s.chatbot_greeting }) + (st.msgs.length ? '' : quick()) + st.msgs.map(msgHtml).join('');
    wireQuick(); scroll();
  };
  const quick = (list = QUICK) => `<div class="qm">${list.map(([l, q]) => `<button data-q="${e(q)}" data-l="${e(l)}">${e(l)}</button>`).join('')}</div>`;
  const wireQuick = () => $$('.qm button', win).forEach((b) => (b.onclick = () => { b.closest('.qm').remove(); if (b.dataset.q === '__admin__') { push({ r: 'me', t: b.dataset.l }); push({ r: 'bot', t: s.chatbot_handoff_text || 'Silakan hubungi admin kami.', handoff: true }); } else ask(b.dataset.q, b.dataset.l); }));
  const push = (m) => { st.msgs.push(m); save(); body().insertAdjacentHTML('beforeend', msgHtml(m)); scroll(); };
  let busy = false;
  async function ask(text, label) {
    if (busy) return; busy = true;
    $$('.qm', win).forEach((x) => x.remove());
    push({ r: 'me', t: label || text });
    body().insertAdjacentHTML('beforeend', '<div class="m bot" id="typing"><span class="dots" aria-label="Sedang mengetik"><i></i><i></i><i></i></span></div>'); scroll();
    try {
      const [r] = await Promise.all([send('/api/chat/message', { token: st.token, message: text }), new Promise((ok) => setTimeout(ok, 450))]);
      $('#typing')?.remove();
      push({ r: 'bot', t: r.reply, links: r.links, handoff: r.handoff });
      if (r.suggestions?.length) { body().insertAdjacentHTML('beforeend', quick(r.suggestions.map((x) => [x, x]))); wireQuick(); scroll(); }
    } catch (err) {
      $('#typing')?.remove();
      push({ r: 'bot', t: (err.status === 429 ? err.message : 'Maaf, aku sedang tidak bisa menjawab. Coba lagi sebentar, atau hubungi admin langsung ya, Kak.'), handoff: true });
    }
    busy = false; $('#cbi')?.focus();
  }
  closeWin();
}

// ------------------------------------------------------------ mulai
(async () => {
  try {
    B = await api('/api/public/bootstrap');
  } catch (err) {
    $('#app').innerHTML = `<div class="wrap sec"><div class="empty"><b>Website belum bisa dimuat</b>Periksa koneksi internetmu, lalu muat ulang halaman.</div></div>`;
    return;
  }
  renderChrome();
  await render('keep');
  chatbot();
})();
})();
