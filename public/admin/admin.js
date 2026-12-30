(() => {
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const dt = (s) => (s ? String(s).slice(0, 16).replace('T', ' ') : '');
const app = $('#app');
let ME = null, LOOK = null;

// ---------------------------------------------------------------- language of the panel itself (not of the website content)
// The Hindi text is the key; en.js holds the English. Stored data (names, designations, categories) is never translated.
const EN = (() => { try { return localStorage.getItem('bmm_admin_lang') === 'en'; } catch (e) { return false; } })();
const T = (hi, en) => { if (!EN) return hi; const k = String(hi).trim(), v = en || window.BMM_EN[k]; return v ? String(hi).replace(k, () => v) : hi; };
// messages from the server; a few carry a number or a detail
const TE = (m) => {
  if (!EN || !m) return m;
  let x;
  if ((x = /^पंक्ति (\d+): ([^]*)$/.exec(m))) return `Row ${x[1]}: ${TE(x[2])}`;
  if ((x = /^PDF (\d+) MB से छोटी होनी चाहिए।$/.exec(m))) return `The PDF must be smaller than ${x[1]} MB.`;
  if ((x = /^(फ़ाइल मान्य नहीं है:) ([^]*)$/.exec(m))) return `${T(x[1])} ${TE(x[2])}`;
  return T(m);
};
const stateName = (s) => { const st = EN && LOOK && LOOK.states.find((x) => x.hi === s); return st ? st.en : s || ''; };
const langBtn = () => `<button type="button" class="langb" data-lang="${EN ? 'hi' : 'en'}" lang="${EN ? 'hi' : 'en'}" title="${EN ? 'हिंदी में देखें' : 'View in English'}" aria-label="${EN ? 'हिंदी में देखें' : 'View in English'}">${EN ? 'हिं' : 'EN'}</button>`;
document.documentElement.lang = EN ? 'en' : 'hi';
if (EN) document.title = 'Admin panel • Bharatiya Muslim Manch';
document.addEventListener('click', (e) => { const b = e.target.closest('[data-lang]'); if (!b) return; try { localStorage.setItem('bmm_admin_lang', b.dataset.lang); } catch (x) { return; } location.reload(); });

async function api(path, opts = {}) {
  const o = { method: opts.method || 'GET', headers: { 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' };
  if (opts.body instanceof FormData) o.body = opts.body;
  else if (opts.body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(opts.body); }
  const r = await fetch('/api/admin' + path, o);
  if (r.status === 401 && path !== '/login') { ME = null; renderLogin(); throw new Error('login'); }
  const j = await r.json().catch(() => ({ ok: false, error: 'server error' }));
  if (!j.ok) throw new Error(TE(j.error) || T('त्रुटि'));
  return j;
}
const toast = (m, bad) => { const t = document.createElement('div'); t.className = 'toast'; t.style.background = bad ? '#a32121' : ''; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); };
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { if (e.message !== 'login') toast(e.message, true); } };
const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

// ---------------------------------------------------------------- modal
function modal(html, { wide } = {}) {
  const m = document.createElement('div'); m.className = 'modal' + (wide ? ' wide' : ''); m.innerHTML = `<div>${html}</div>`;
  m.addEventListener('mousedown', (e) => { if (e.target === m) m.dataset.down = 1; else delete m.dataset.down; });
  m.addEventListener('click', (e) => { if (e.target === m && m.dataset.down) m.remove(); });
  document.body.appendChild(m); return m;
}

// ---------------------------------------------------------------- fields
function fieldHtml(f, v) {
  const val = v ?? f.def ?? '';
  const id = 'f_' + f.k, a = `name="${f.k}" id="${id}" ${f.req ? 'required' : ''}`;
  let inp;
  switch (f.t) {
    case 'textarea': inp = `<textarea ${a} rows="${f.rows || 3}">${esc(val)}</textarea>`; break;
    case 'rich': inp = `<div class="rte" data-rte="${f.k}"><div class="tb"><button type="button" data-c="bold"><b>B</b></button><button type="button" data-c="italic"><i>I</i></button><button type="button" data-c="h2">H2</button><button type="button" data-c="h3">H3</button><button type="button" data-c="ul">${T('• सूची')}</button><button type="button" data-c="ol">${T('1. सूची')}</button><button type="button" data-c="quote">❝</button><button type="button" data-c="link">🔗</button>${BMM_CAM.PHONE ? `<button type="button" data-c="cam">${T('📷 कैमरा')}</button>` : ''}<button type="button" data-c="img">${BMM_CAM.PHONE ? T('🖼️ गैलरी') : T('🖼️ फ़ोटो')}</button><button type="button" data-c="clear">${T('✕ फ़ॉर्मेट हटाएँ')}</button></div><div class="ed" contenteditable="true">${val}</div></div>`; break;
    case 'select': inp = `<select ${a}>${(typeof f.opts === 'function' ? f.opts() : f.opts).map((o) => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select>`; break;
    case 'check': return `<label class="ck ${f.full ? 'full' : ''}"><input type="checkbox" ${a} ${+val ? 'checked' : ''}> ${f.label}</label>`;
    case 'image': case 'pdf': inp = `<div class="imgup" data-up="${f.k}" data-kind="${f.kind || (f.t === 'pdf' ? 'pdf' : 'image')}">${f.t === 'image' ? `<img src="${esc(val)}" ${val ? '' : 'hidden'}>` : `<span class="sm">${esc(val)}</span>`}<input type="hidden" name="${f.k}" value="${esc(val)}"><input type="file" accept="${f.t === 'pdf' ? 'application/pdf' : 'image/*'}"><button type="button" class="btn sm" data-clear>${T('हटाएँ')}</button></div>`; break;
    case 'number': inp = `<input type="number" step="${f.step || 1}" ${a} value="${esc(val)}">`; break;
    case 'date': inp = `<input type="date" ${a} value="${esc(String(val).slice(0, 10))}">`; break;
    case 'password': inp = `<input type="password" ${a} autocomplete="new-password" placeholder="${f.ph || ''}">`; break;
    default: inp = `<input type="${f.t || 'text'}" ${a} value="${esc(val)}" ${f.max ? `maxlength="${f.max}"` : ''}>`;
  }
  return `<label class="${f.full ? 'full' : ''}">${f.label}${f.req ? ' *' : ''}${inp}${f.hint ? `<small class="mut">${f.hint}</small>` : ''}</label>`;
}
function wireForm(root) {
  $$('[data-up]', root).forEach((box) => {
    const file = $('input[type=file]', box), hid = $('input[type=hidden]', box), img = $('img', box);
    if (img) BMM_CAM.wire(file, { label: T('🖼️ गैलरी'), cls: 'btn sm' });
    file.addEventListener('change', guard(async () => {
      if (!file.files[0]) return;
      const fd = new FormData(); fd.append('file', img ? await BMM_CAM.shrink(file.files[0]) : file.files[0]); fd.append('kind', box.dataset.kind);
      const j = await api('/upload', { method: 'POST', body: fd }); hid.value = j.url;
      if (img) { img.src = j.url; img.hidden = false; } else $('span', box).textContent = j.url; toast(T('अपलोड हो गया'));
    }));
    $('[data-clear]', box).addEventListener('click', () => { hid.value = ''; if (img) img.hidden = true; else $('span', box).textContent = ''; });
  });
  $$('[data-rte]', root).forEach((box) => {
    const ed = $('.ed', box);
    $('.tb', box).addEventListener('click', guard(async (e) => {
      const b = e.target.closest('button'); if (!b) return; ed.focus();
      const c = b.dataset.c;
      if (c === 'bold' || c === 'italic') document.execCommand(c);
      else if (c === 'h2' || c === 'h3') document.execCommand('formatBlock', false, c);
      else if (c === 'ul') document.execCommand('insertUnorderedList'); else if (c === 'ol') document.execCommand('insertOrderedList');
      else if (c === 'quote') document.execCommand('formatBlock', false, 'blockquote');
      else if (c === 'clear') { document.execCommand('removeFormat'); document.execCommand('formatBlock', false, 'p'); }
      else if (c === 'link') { const u = prompt(T('लिंक (https://...)')); if (u) document.execCommand('createLink', false, u); }
      else if (c === 'img' || c === 'cam') {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; if (c === 'cam') inp.setAttribute('capture', 'environment');
        inp.onchange = guard(async () => { const fd = new FormData(); fd.append('file', await BMM_CAM.shrink(inp.files[0])); const j = await api('/upload', { method: 'POST', body: fd }); ed.focus(); document.execCommand('insertImage', false, j.url); });
        inp.click();
      }
    }));
    ed.addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); });
  });
}
function readForm(root, fields) {
  const d = {};
  for (const f of fields) {
    if (f.t === 'rich') { d[f.k] = $(`[data-rte="${f.k}"] .ed`, root).innerHTML; continue; }
    const el = root.elements ? root.elements[f.k] : $(`[name="${f.k}"]`, root);
    if (!el) continue;
    d[f.k] = f.t === 'check' ? (el.checked ? 1 : 0) : el.value;
  }
  return d;
}

// ---------------------------------------------------------------- login
function renderLogin() {
  app.innerHTML = `<div class="login"><form id="lf">${langBtn()}<img src="/img/logo.webp" alt=""><h1>${T('एडमिन पैनल — भारतीय मुस्लिम मंच')}</h1>
  <div class="fg" style="grid-template-columns:1fr"><label>${T('यूज़रनेम')}<input name="username" autocomplete="username" required autofocus></label><label>${T('पासवर्ड')}<input type="password" name="password" autocomplete="current-password" required></label></div>
  <p class="err" id="le"></p><button class="btn pri" style="width:100%;padding:.7rem">${T('लॉगिन')}</button></form></div>`;
  $('#lf').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    try { const j = await api('/login', { method: 'POST', body: { username: f.username.value, password: f.password.value } }); ME = j.user; boot(); }
    catch (er) { $('#le').textContent = er.message; }
  };
}

// ---------------------------------------------------------------- shell
const STATUS_HI = { pending: T('लंबित'), active: T('सक्रिय'), rejected: T('अस्वीकृत'), suspended: T('निलंबित'), expired: T('समाप्त'), success: T('सफल'), failed: T('असफल'), created: T('अधूरा'), published: T('प्रकाशित'), draft: T('ड्राफ़्ट'), new: T('नया'), read: T('पढ़ा'), done: T('पूर्ण') };
const pill = (s) => `<span class="pill ${esc(s)}">${esc(STATUS_HI[s] || s)}</span>`;
const MENU = [
  ['', null, [['dashboard', T('📊 डैशबोर्ड'), 'any']]],
  [T('सदस्य एवं संगठन'), null, [['members', T('👥 सदस्य'), 'members'], ['invites', T('🤝 रेफरल / टीम'), 'members'], ['units', T('🗺️ राज्य/ज़िला इकाइयाँ'), 'content'], ['leaders', T('🧑‍💼 नेतृत्व'), 'content']]],
  [T('धन एवं लेखा'), null, [['donations', T('💰 दान / भुगतान'), 'finance'], ['finance', T('📈 वित्त रिपोर्ट'), 'finance'], ['expenses', T('🧾 खर्च'), 'finance'], ['campaigns', T('🎯 अभियान'), 'finance']]],
  [T('वेबसाइट सामग्री'), null, [['press', T('📰 प्रेस विज्ञप्ति'), 'content'], ['gallery', T('📸 गैलरी'), 'content'], ['documents', T('📑 PDF दस्तावेज़'), 'content'], ['events', T('📅 कार्यक्रम'), 'content'], ['notices', T('📢 सूचना पट्टी'), 'content'], ['pages', T('📄 पेज'), 'content'], ['messages', T('✉️ संदेश'), 'content']]],
  [T('प्रशासन'), null, [['users', T('🔐 उपयोगकर्ता'), 'super'], ['settings', T('⚙️ सेटिंग्स'), 'super'], ['audit', T('🕵️ गतिविधि लॉग'), 'super']]],
];
const GROUPS = { any: ['super', 'editor', 'accounts'], members: ['super', 'editor'], content: ['super', 'editor'], finance: ['super', 'accounts'], super: ['super'] };
async function boot() {
  try { if (!ME) { const j = await api('/me'); ME = j.user; ME.paymentMode = j.paymentMode; } LOOK = await api('/lookups'); } catch (e) { return renderLogin(); }
  app.innerHTML = `<div class="shell"><aside class="side"><div class="br"><img src="/img/logo.webp" alt=""><span>${T('BMM एडमिन')}</span></div>
  ${MENU.map(([t, , items]) => { const vis = items.filter((i) => GROUPS[i[2]].includes(ME.role)); return vis.length ? `${t ? `<h6>${t}</h6>` : ''}${vis.map(([k, l]) => `<a href="#/${k}" data-k="${k}">${l}</a>`).join('')}` : ''; }).join('')}
  <h6>${T('खाता')}</h6><a href="/" target="_blank">${T('🌐 वेबसाइट देखें')}</a><a href="#" id="chpw">${T('🔑 पासवर्ड बदलें')}</a><a href="#" id="lo">${T('🚪 लॉगआउट (')}${esc(ME.username)})</a></aside><main class="main" id="main"></main></div>`;
  $('#lo').onclick = async (e) => { e.preventDefault(); await api('/logout', { method: 'POST' }).catch(() => {}); ME = null; renderLogin(); };
  $('#chpw').onclick = (e) => { e.preventDefault(); pwModal(); };
  route();
}
function pwModal() {
  const m = modal(`<h3>${T('पासवर्ड बदलें')}</h3><form class="fg"><label class="full">${T('पुराना पासवर्ड')}<input type="password" name="old" required></label><label class="full">${T('नया पासवर्ड (कम से कम 8 अक्षर)')}<input type="password" name="next" required minlength="8"></label><p class="err full"></p><div class="full row"><button class="btn pri">${T('बदलें')}</button></div></form>`);
  $('form', m).onsubmit = async (e) => { e.preventDefault(); try { await api('/password', { method: 'POST', body: { old: e.target.old.value, next: e.target.next.value } }); m.remove(); toast(T('पासवर्ड बदल गया')); } catch (er) { $('.err', m).textContent = er.message; } };
}
window.addEventListener('hashchange', () => ME && route());
const VIEWS = {};
async function route() {
  const k = (location.hash.replace(/^#\//, '') || 'dashboard').split('?')[0];
  const item = MENU.flatMap((m) => m[2]).find((i) => i[0] === k);
  if (!item || !GROUPS[item[2]].includes(ME.role)) { location.hash = '#/dashboard'; return; }
  $$('.side a[data-k]').forEach((a) => a.classList.toggle('on', a.dataset.k === k));
  // a fresh container each time, so a slow answer for the previous screen cannot overwrite this one
  const old = $('#main'); if (!old) return; // still logging in; boot() calls route() itself
  const main = old.cloneNode(false); old.replaceWith(main); main.innerHTML = `<p class="mut">${T('लोड हो रहा है…')}</p>`;
  try { await VIEWS[k](main); } catch (e) { if (e.message !== 'login') main.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
const head = (t, right = '') => `<div class="top"><h2>${t}</h2><div class="row">${right}${langBtn()}</div></div>`;

// ---------------------------------------------------------------- dashboard
VIEWS.dashboard = async (main) => {
  const d = await api('/dashboard'); const sys = ME.role === 'super' ? await api('/system') : null;
  const max = Math.max(1, ...d.series.map((x) => x.s));
  main.innerHTML = head(T('डैशबोर्ड')) +
    (ME.paymentMode === 'mock' ? `<div class="warnbox">${T('⚠️ भुगतान <b>TEST (mock)</b> मोड में है। असली भुगतान के लिए सर्वर पर <code>PAYMENT_MODE</code> और PhonePe/UPI सेटिंग्स डालें (README देखें)।')}</div>` : '') +
    (ME.paymentMode === 'manual' ? `<div class="warnbox">${T('ℹ️ अभी <b>UPI मैनुअल</b> मोड चालू है — दाता UTR डालते हैं और आप "दान / भुगतान" में सत्यापित करते हैं। PhonePe API स्वीकृत होने पर <code>PHONEPE_*</code> सेटिंग्स डालें।')}</div>` : '') +
    `<div class="grid">
    <div class="card kpi"><span>${T('कुल सदस्य')}</span><b>${d.members.total}</b><span>${T('सक्रिय')} ${d.members.active}</span></div>
    <div class="card kpi ${d.members.pending ? 'warn' : ''}"><span>${T('स्वीकृति हेतु लंबित सदस्य')}</span><b>${d.members.pending}</b><a href="#/members?status=pending">${T('देखें →')}</a></div>
    <div class="card kpi"><span>${T('आज का दान')}</span><b>${inr(d.donations.today.s / 100)}</b><span>${d.donations.today.n} ${T('भुगतान')}</span></div>
    <div class="card kpi"><span>${T('वित्त वर्ष')} ${d.fy} ${T('का दान')}</span><b>${inr(d.donations.fy.s / 100)}</b><span>${d.donations.fy.n} ${T('भुगतान • खर्च')} ${inr(d.expenses.fy / 100)}</span></div>
    <div class="card kpi ${d.donations.toVerify ? 'warn' : ''}"><span>${T('UTR सत्यापन लंबित')}</span><b>${d.donations.toVerify}</b><a href="#/donations?verify=1">${T('देखें →')}</a></div>
    <div class="card kpi ${d.messages ? 'warn' : ''}"><span>${T('नए संदेश')}</span><b>${d.messages}</b><a href="#/messages">${T('देखें →')}</a></div></div>
    <div class="card"><b>${T('पिछले 30 दिन का दान')}</b><div class="bars" style="margin-top:.8rem">${d.series.length ? d.series.map((x) => `<div title="${x.d}: ${inr(x.s / 100)}"><i class="i" style="height:${Math.max(2, (x.s / max) * 100)}%"></i></div>`).join('') : `<span class="mut">${T('अभी कोई डेटा नहीं')}</span>`}</div></div>
    <div class="grid g2"><div class="card"><b>${T('हाल के सदस्य आवेदन')}</b><table>${d.recentMembers.map((m) => `<tr><td>${m.photo ? `<img class="thumb r" src="${esc(m.photo)}">` : ''}</td><td>${esc(m.name)}<br><small class="mut">${esc(m.district || '')}, ${esc(stateName(m.state))}</small></td><td>${pill(m.status)}</td></tr>`).join('') || '<tr><td class="mut">—</td></tr>'}</table></div>
    <div class="card"><b>${T('हाल के दान')}</b><table>${d.recentDonations.map((m) => `<tr><td>${esc(m.name)}</td><td>${inr(m.amount / 100)}</td><td class="mut">${dt(m.paid_at)}</td></tr>`).join('') || '<tr><td class="mut">—</td></tr>'}</table></div></div>`;
};

// ---------------------------------------------------------------- generic CRUD views
const STATE_OPTS = () => [['', T('— चुनें —')], ...LOOK.states.map((s) => [s.code, EN ? s.en : s.hi])];
// a field with `en` becomes two: Hindi, and an optional English one next to it
const two = (fields) => fields.flatMap((f) => (f.en ? [{ ...f, label: f.label + T(' (हिंदी)') }, { ...f, k: f.k + '_en', label: f.en + T(' (English, वैकल्पिक)'), req: 0, def: undefined }] : [f]));
const EN_HINT = T('English वाले खाने खाली छोड़ेंगे तो अंग्रेज़ी वेबसाइट पर भी हिंदी ही दिखेगी।');
const CRUD = {
  press: { title: T('प्रेस विज्ञप्ति'), cols: [['cover', T('फ़ोटो'), (r) => r.cover ? `<img class="thumb" src="${esc(r.cover)}">` : ''], ['title', T('शीर्षक')], ['status', T('स्थिति'), (r) => pill(r.status)], ['published_at', T('प्रकाशन'), (r) => dt(r.published_at)], ['views', T('व्यू')]], statuses: ['published', 'draft'],
    fields: [{ k: 'title', label: T('शीर्षक'), en: 'Title', req: 1, full: 1, max: 250 }, { k: 'summary', label: T('सारांश, कार्ड/शेयर में दिखेगा'), en: 'Summary', t: 'textarea', full: 1 }, { k: 'body', label: T('विज्ञप्ति का पूरा पाठ'), en: 'Full text', t: 'rich', full: 1 }, { k: 'cover', label: T('कवर फ़ोटो'), t: 'image' }, { k: 'attachment', label: T('PDF संलग्न करें'), t: 'pdf' }, { k: 'status', label: T('स्थिति'), t: 'select', opts: [['published', T('प्रकाशित')], ['draft', T('ड्राफ़्ट')]] }, { k: 'published_at', label: T('प्रकाशन तिथि (खाली = अभी)'), t: 'date' }], wide: 1 },
  events: { title: T('कार्यक्रम'), cols: [['title', T('कार्यक्रम')], ['event_date', T('तिथि')], ['venue', T('स्थान')], ['status', T('स्थिति'), (r) => pill(r.status)]],
    fields: [{ k: 'title', label: T('शीर्षक'), en: 'Title', req: 1, full: 1 }, { k: 'venue', label: T('स्थान'), en: 'Venue' }, { k: 'event_date', label: T('तिथि'), t: 'date' }, { k: 'description', label: T('विवरण'), en: 'Description', t: 'textarea', full: 1, rows: 4 }, { k: 'image', label: T('फ़ोटो'), t: 'image' }, { k: 'status', label: T('स्थिति'), t: 'select', opts: [['published', T('प्रकाशित')], ['draft', T('ड्राफ़्ट')]] }] },
  leaders: { title: T('नेतृत्व'), cols: [['photo', '', (r) => r.photo ? `<img class="thumb r" src="${esc(r.photo)}">` : ''], ['name', T('नाम')], ['title', T('पद')], ['grp', T('समूह'), (r) => ({ patron: T('संरक्षक'), convenor: T('राष्ट्रीय संयोजक'), national: T('राष्ट्रीय पदाधिकारी'), state: T('राज्य') }[r.grp])], ['sort', T('क्रम')]],
    fields: [{ k: 'name', label: T('नाम (हिंदी)'), req: 1 }, { k: 'name_en', label: 'Name (English)' }, { k: 'title', label: T('पद (हिंदी)') }, { k: 'title_en', label: 'Title (English)' }, { k: 'grp', label: T('समूह'), t: 'select', opts: [['patron', T('संरक्षक')], ['convenor', T('राष्ट्रीय संयोजक')], ['national', T('राष्ट्रीय पदाधिकारी')], ['state', T('राज्य नेतृत्व')]] }, { k: 'sort', label: T('क्रम (छोटा पहले)'), t: 'number', def: 100 }, { k: 'photo', label: T('फ़ोटो (पोर्ट्रेट)'), t: 'image', kind: 'portrait' }, { k: 'phone', label: T('फ़ोन') }, { k: 'bio', label: T('परिचय'), en: 'About', t: 'textarea', full: 1, rows: 4 }, { k: 'facebook', label: T('Facebook लिंक') }, { k: 'x', label: T('X (Twitter) लिंक') }, { k: 'youtube', label: T('YouTube लिंक') }, { k: 'active', label: T('वेबसाइट पर दिखाएँ'), t: 'check', def: 1 }] },
  units: { title: T('राज्य/ज़िला इकाइयाँ'), cols: [['state', T('राज्य')], ['district', T('ज़िला')], ['head_name', T('अध्यक्ष/प्रभारी')], ['phone', T('फ़ोन')], ['active', T('दिखे'), (r) => (+r.active ? '✓' : '—')]],
    fields: [{ k: 'state_code', label: T('राज्य'), t: 'select', opts: STATE_OPTS, req: 1 }, { k: 'district', label: T('ज़िला, खाली = राज्य इकाई'), en: 'District' }, { k: 'head_name', label: T('अध्यक्ष / प्रभारी का नाम'), en: 'Head name' }, { k: 'head_title', label: T('पद'), en: 'Designation' }, { k: 'phone', label: T('फ़ोन') }, { k: 'email', label: 'Email' }, { k: 'address', label: T('पता'), en: 'Address', t: 'textarea', full: 1 }, { k: 'active', label: T('वेबसाइट पर दिखाएँ'), t: 'check', def: 1 }] },
  notices: { title: T('सूचना पट्टी (टिकर)'), cols: [['text', T('सूचना')], ['link', T('लिंक')], ['sort', T('क्रम')], ['active', T('चालू'), (r) => (+r.active ? '✓' : '—')]],
    fields: [{ k: 'text', label: T('सूचना का पाठ'), en: 'Notice', req: 1, full: 1, max: 300 }, { k: 'link', label: T('लिंक (वैकल्पिक, /press/1 या https://…)') }, { k: 'sort', label: T('क्रम'), t: 'number', def: 100 }, { k: 'active', label: T('चालू'), t: 'check', def: 1 }] },
  pages: { title: T('पेज (मंच परिचय, उद्देश्य, नीतियाँ)'), noAdd: 1, noDel: 1, cols: [['slug', T('स्लग')], ['title', T('शीर्षक')], ['updated_at', T('अपडेट'), (r) => dt(r.updated_at)]], fields: [{ k: 'title', label: T('शीर्षक'), en: 'Title', req: 1, full: 1 }, { k: 'body', label: T('सामग्री'), en: 'Content', t: 'rich', full: 1 }], wide: 1,
    hint: T('स्लग: about = मंच परिचय, constitution = उद्देश्य, privacy, terms, refund') },
  campaigns: { title: T('दान अभियान'), cols: [['title', T('अभियान')], ['target', T('लक्ष्य (₹)'), (r) => (r.target ? inr(r.target) : '—')], ['active', T('चालू'), (r) => (+r.active ? '✓' : '—')]],
    fields: [{ k: 'title', label: T('शीर्षक'), req: 1, full: 1 }, { k: 'description', label: T('विवरण'), t: 'textarea', full: 1 }, { k: 'target', label: T('लक्ष्य राशि (₹)'), t: 'number', def: 0 }, { k: 'active', label: T('चालू'), t: 'check', def: 1 }] },
  expenses: { title: T('खर्च का हिसाब'), cols: [['date', T('तारीख')], ['category', T('श्रेणी')], ['payee', T('भुगतान किसे')], ['amount', T('राशि'), (r) => inr(r.amount)], ['note', T('विवरण')]],
    fields: [{ k: 'date', label: T('तारीख'), t: 'date', req: 1, def: new Date().toISOString().slice(0, 10) }, { k: 'amount', label: T('राशि (₹)'), t: 'number', step: '0.01', req: 1 }, { k: 'category', label: T('श्रेणी (जैसे: प्रचार, कार्यक्रम, कार्यालय, यात्रा)') }, { k: 'payee', label: T('भुगतान किसे') }, { k: 'note', label: T('विवरण'), t: 'textarea', full: 1 }, { k: 'voucher', label: T('बिल/वाउचर (PDF)'), t: 'pdf' }] },
  messages: { title: T('संपर्क संदेश'), noAdd: 1, cols: [['created_at', T('समय'), (r) => dt(r.created_at)], ['name', T('नाम')], ['mobile', T('मोबाइल'), (r) => `<a href="tel:${esc(r.mobile)}">${esc(r.mobile)}</a>`], ['subject', T('विषय')], ['message', T('संदेश'), (r) => esc(String(r.message).slice(0, 120))], ['status', T('स्थिति'), (r) => pill(r.status)]],
    fields: [{ k: 'status', label: T('स्थिति'), t: 'select', opts: [['new', T('नया')], ['read', T('पढ़ा')], ['done', T('पूर्ण')]] }], view: (r) => `<p><b>${esc(r.name)}</b> • ${esc(r.mobile)} • ${esc(r.email || '')}</p><p><b>${esc(r.subject || '')}</b></p><p style="white-space:pre-wrap">${esc(r.message)}</p>` },
  users: { title: T('उपयोगकर्ता'), cols: [['username', T('यूज़रनेम')], ['name', T('नाम')], ['role', T('भूमिका'), (r) => ({ super: T('सुपर एडमिन'), editor: T('संपादक (सामग्री/सदस्य)'), accounts: T('लेखा (दान/वित्त)') }[r.role])], ['active', T('चालू'), (r) => (+r.active ? '✓' : '—')]],
    fields: [{ k: 'username', label: T('यूज़रनेम'), req: 1 }, { k: 'name', label: T('नाम') }, { k: 'role', label: T('भूमिका'), t: 'select', opts: [['editor', T('संपादक (सामग्री/सदस्य)')], ['accounts', T('लेखा (दान/वित्त)')], ['super', T('सुपर एडमिन')]] }, { k: 'password', label: T('पासवर्ड (बदलने हेतु ही भरें)'), t: 'password' }, { k: 'active', label: T('चालू'), t: 'check', def: 1 }] },
};
function crudView(key) {
  const C = CRUD[key], main1 = C.fields.find((f) => f.en), en = main1 && main1.k + '_en';
  if (en) { C.fields = two(C.fields); C.cols.push([en, 'English', (r) => (r[en] ? '✓' : '<span class="mut">—</span>')]); C.enHint = 1; }
  return async (main) => {
    let q = '', st = '';
    const load = guard(async () => {
      const j = await api(`/r/${key}?${qs({ q, status: st, limit: 100 })}`);
      $('#tb', main).innerHTML = `<tr>${C.cols.map((c) => `<th>${c[1]}</th>`).join('')}<th></th></tr>` + j.rows.map((r) => `<tr>${C.cols.map((c) => `<td>${c[2] ? c[2](r) : esc(c[0] === 'state' ? stateName(r.state) : r[c[0]])}</td>`).join('')}<td style="white-space:nowrap"><button class="btn sm" data-e="${r.id}">${C.view ? T('खोलें') : T('संपादित')}</button>${C.noDel ? '' : ` <button class="btn sm bad" data-d="${r.id}">${T('हटाएँ')}</button>`}</td></tr>`).join('') || `<tr><td colspan="9" class="mut">${T('कुछ नहीं मिला')}</td></tr>`;
      main._rows = Object.fromEntries(j.rows.map((r) => [r.id, r]));
    });
    main.innerHTML = head(C.title, `<input id="q" placeholder="${T('खोजें…')}">${C.statuses ? `<select id="st"><option value="">${T('सभी')}</option>${C.statuses.map((s) => `<option value="${s}">${STATUS_HI[s]}</option>`).join('')}</select>` : ''}${C.noAdd ? '' : `<button class="btn pri" id="add">${T('+ जोड़ें')}</button>`}`) + (C.hint ? `<p class="mut">${C.hint}</p>` : '') + '<div class="tw"><table id="tb"></table></div>';
    $('#q', main).oninput = (e) => { q = e.target.value; clearTimeout(main._t); main._t = setTimeout(load, 250); };
    if ($('#st', main)) $('#st', main).onchange = (e) => { st = e.target.value; load(); };
    const edit = (row) => {
      const isNew = !row;
      const m = modal(`<h3>${C.title} — ${isNew ? T('नया') : T('संपादित')}</h3>${C.enHint ? `<p class="mut sm">${EN_HINT}</p>` : ''}${C.view && row ? C.view(row) : ''}<form><div class="fg">${C.fields.map((f) => fieldHtml(f, row ? row[f.k] : undefined)).join('')}</div><p class="err"></p><div class="row"><button class="btn pri">${T('सहेजें')}</button><button type="button" class="btn" data-x>${T('बंद करें')}</button></div></form>`, { wide: C.wide });
      wireForm(m); $('[data-x]', m).onclick = () => m.remove();
      $('form', m).onsubmit = async (e) => { e.preventDefault(); try { const body = readForm(e.target, C.fields); await api(isNew ? `/r/${key}` : `/r/${key}/${row.id}`, { method: isNew ? 'POST' : 'PUT', body }); m.remove(); toast(T('सहेज लिया')); load(); } catch (er) { $('.err', m).textContent = er.message; } };
    };
    main.onclick = guard(async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'add') edit(null);
      else if (b.dataset.e) edit(main._rows[b.dataset.e]);
      else if (b.dataset.d && confirm(T('क्या आप सच में हटाना चाहते हैं?'))) { await api(`/r/${key}/${b.dataset.d}`, { method: 'DELETE' }); toast(T('हटाया गया')); load(); }
    });
    load();
  };
}
['press', 'events', 'leaders', 'units', 'notices', 'pages', 'campaigns', 'expenses', 'messages', 'users'].forEach((k) => (VIEWS[k] = crudView(k)));

// ---------------------------------------------------------------- PDF documents
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
// XHR instead of fetch: fetch has no upload progress
const sendForm = (method, path, fd, onProgress) => new Promise((resolve, reject) => {
  const x = new XMLHttpRequest();
  x.open(method, '/api/admin' + path); x.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
  x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
  x.onerror = () => reject(new Error(T('नेटवर्क समस्या — अपलोड पूरा नहीं हुआ। दोबारा कोशिश करें।')));
  x.onload = () => {
    let j; try { j = JSON.parse(x.responseText); } catch (e) { j = { ok: false, error: x.status === 413 ? T('फ़ाइल बहुत बड़ी है।') : T('सर्वर में समस्या हुई।') }; }
    if (x.status === 401) j.error = T('सत्र समाप्त हो गया। दूसरे टैब में लॉगिन करके फिर सहेजें।');
    j.ok ? resolve(j) : reject(new Error(TE(j.error) || T('त्रुटि')));
  };
  x.send(fd);
});
VIEWS.documents = async (main) => {
  const cats = LOOK.docCategories.map((c) => [c.key, EN ? c.en : c.hi]), catName = Object.fromEntries(cats), maxMb = LOOK.docMaxMb;
  let q = '', st = '', cat = '', page = 1, rows = {}, timer;
  const opt = (a) => a.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  main.innerHTML = head(T('PDF दस्तावेज़'), `<input id="q" placeholder="${T('खोजें…')}"><select id="cat"><option value="">${T('सभी श्रेणियाँ')}</option>${opt(cats)}</select><select id="st"><option value="">${T('सभी')}</option>${opt([['published', STATUS_HI.published], ['draft', STATUS_HI.draft]])}</select><button class="btn pri" id="add">${T('+ PDF जोड़ें')}</button>`)
    + `<p class="mut">${T('प्रकाशित PDF वेबसाइट के')} <a href="/documents" target="_blank">${T('दस्तावेज़')}</a> ${T('पेज पर दिखती है। ड्राफ़्ट सिर्फ़ एडमिन देख सकते हैं।')}</p><div class="tw"><table id="tb"></table></div><div class="row" id="pg" style="margin-top:.8rem"></div>`;
  const load = guard(async () => {
    const j = await api('/r/documents?' + qs({ q, status: st, category: cat, page, limit: 50 }));
    const tb = $('#tb', main); if (!tb) return; // user moved to another screen meanwhile
    rows = Object.fromEntries(j.rows.map((r) => [r.id, r]));
    tb.innerHTML = `<tr><th>${T('शीर्षक')}</th><th>${T('श्रेणी')}</th><th>${T('आकार')}</th><th>${T('स्थिति')}</th><th>${T('तिथि')}</th><th>${T('व्यू / डाउनलोड')}</th><th></th></tr>` + (j.rows.map((r) => `<tr><td>${+r.pinned ? '📌 ' : ''}${esc(r.title)}</td><td>${esc(catName[r.category] || r.category)}</td><td style="white-space:nowrap">${fmtSize(r.size)}</td><td>${pill(r.status)}</td><td style="white-space:nowrap">${esc(r.published_at || '—')}</td><td>${r.views} / ${r.downloads}</td><td style="white-space:nowrap"><a class="btn sm" href="/api/admin/documents/${r.id}/file" target="_blank">${T('देखें')}</a> ${r.status === 'published' ? `<button class="btn sm" data-c="${r.id}">${T('लिंक कॉपी')}</button> ` : ''}<button class="btn sm" data-e="${r.id}">${T('संपादित')}</button> <button class="btn sm bad" data-d="${r.id}">${T('हटाएँ')}</button></td></tr>`).join('') || `<tr><td colspan="7" class="mut">${T('कोई PDF नहीं मिली')}</td></tr>`);
    const pages = Math.ceil(j.total / j.per);
    $('#pg', main).innerHTML = pages > 1 ? `<button class="btn sm" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>${T('← पिछला')}</button><span class="mut">${page} / ${pages}</span><button class="btn sm" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''}>${T('अगला →')}</button>` : '';
  });
  const edit = (row) => {
    const fields = [{ k: 'title', label: T('शीर्षक (हिंदी)'), req: 1, full: 1, max: 250 }, { k: 'title_en', label: T('Title (English, वैकल्पिक)'), full: 1, max: 250 }, { k: 'description', label: T('विवरण (हिंदी, वैकल्पिक)'), t: 'textarea', full: 1 }, { k: 'description_en', label: T('Description (English, वैकल्पिक)'), t: 'textarea', full: 1 },
      { k: 'category', label: T('श्रेणी'), t: 'select', opts: cats }, { k: 'published_at', label: T('तिथि (खाली = आज)'), t: 'date' }, { k: 'status', label: T('स्थिति'), t: 'select', opts: [['published', T('प्रकाशित')], ['draft', T('ड्राफ़्ट')]] }, { k: 'pinned', label: T('📌 सबसे ऊपर दिखाएँ'), t: 'check' }];
    const m = modal(`<h3>${T('PDF दस्तावेज़ —')} ${row ? T('संपादित') : T('नया')}</h3><form><label class="drop"><input type="file" accept="application/pdf,.pdf"><b>${row ? T('PDF बदलने के लिए नई फ़ाइल चुनें (वैकल्पिक)') : T('PDF यहाँ खींचकर छोड़ें या क्लिक करके चुनें')}</b><span class="mut sm" data-fn>${row ? T('मौजूदा फ़ाइल: ') + fmtSize(row.size) : `${T('अधिकतम')} ${maxMb} MB`}</span></label>
      <div class="fg">${fields.map((f) => fieldHtml(f, row ? row[f.k] : undefined)).join('')}</div><progress max="1" value="0" hidden></progress><p class="err" role="alert"></p><div class="row"><button class="btn pri">${T('सहेजें')}</button><button type="button" class="btn" data-x>${T('बंद करें')}</button></div></form>`);
    const form = $('form', m), drop = $('.drop', m), inp = $('input[type=file]', m), err = $('.err', m), bar = $('progress', m), save = $('.btn.pri', m), title = $('[name=title]', m);
    let file = null;
    const pick = (f) => {
      if (!f) return; err.textContent = '';
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { err.textContent = T('सिर्फ़ PDF फ़ाइल चुनें।'); return; }
      if (f.size > maxMb * 1048576) { err.textContent = EN ? `The PDF must be smaller than ${maxMb} MB. (This one is ${fmtSize(f.size)}.)` : `PDF ${maxMb} MB से छोटी होनी चाहिए। (यह ${fmtSize(f.size)} की है)`; return; }
      file = f; $('[data-fn]', m).textContent = `✓ ${f.name} (${fmtSize(f.size)})`;
      if (!title.value.trim()) title.value = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
    };
    inp.onchange = () => pick(inp.files[0]);
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => pick(e.dataTransfer.files[0]));
    $('[data-x]', m).onclick = () => m.remove();
    form.onsubmit = async (e) => {
      e.preventDefault(); err.textContent = '';
      if (!row && !file) { err.textContent = T('PDF फ़ाइल चुनें।'); return; }
      const fd = new FormData();
      Object.entries(readForm(form, fields)).forEach(([k, v]) => fd.append(k, v));
      if (file) fd.append('file', file);
      save.disabled = true; bar.hidden = !file;
      try {
        await sendForm(row ? 'PUT' : 'POST', '/documents' + (row ? '/' + row.id : ''), fd, (p) => { bar.value = p; });
        m.remove(); toast(T('सहेज लिया')); load();
      } catch (er) { err.textContent = er.message; save.disabled = false; bar.hidden = true; bar.value = 0; }
    };
  };
  $('#q', main).oninput = (e) => { q = e.target.value; page = 1; clearTimeout(timer); timer = setTimeout(load, 250); };
  $('#st', main).onchange = (e) => { st = e.target.value; page = 1; load(); };
  $('#cat', main).onchange = (e) => { cat = e.target.value; page = 1; load(); };
  main.onclick = guard(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'add') edit(null);
    else if (b.dataset.e) edit(rows[b.dataset.e]);
    else if (b.dataset.p) { page = +b.dataset.p; load(); }
    else if (b.dataset.c) { await navigator.clipboard.writeText(`${location.origin}/documents/${b.dataset.c}`); toast(T('लिंक कॉपी हो गया')); }
    else if (b.dataset.d && confirm(`"${rows[b.dataset.d].title}" ${T('को हमेशा के लिए हटाएँ? PDF फ़ाइल भी हट जाएगी।')}`)) { await api('/r/documents/' + b.dataset.d, { method: 'DELETE' }); toast(T('हटाया गया')); load(); }
  });
  load();
};

// ---------------------------------------------------------------- gallery
VIEWS.gallery = async (main) => {
  let tab = 'albums', album = null;
  const render = guard(async () => {
    if (tab === 'albums' && !album) {
      const j = await api('/r/albums?limit=200');
      main.innerHTML = head(T('गैलरी'), `<button class="btn pri" id="newA">${T('+ नया एल्बम')}</button>`) + tabs() + `<div class="tw"><table><tr><th></th><th>${T('एल्बम')}</th><th>${T('तारीख')}</th><th>${T('फ़ोटो')}</th><th></th></tr>${j.rows.map((a) => `<tr><td>${a.cover ? `<img class="thumb" src="${esc(a.cover)}">` : ''}</td><td>${esc(a.title)}</td><td>${esc(a.event_date || '')}</td><td>${a.n}</td><td><button class="btn sm" data-open="${a.id}">${T('फ़ोटो जोड़ें/देखें')}</button> <button class="btn sm" data-edit='${a.id}'>${T('संपादित')}</button> <button class="btn sm bad" data-del="${a.id}">${T('हटाएँ')}</button></td></tr>`).join('') || `<tr><td class="mut">${T('कोई एल्बम नहीं —')} "${T('नया एल्बम')}" ${T('बनाएँ')}</td></tr>`}</table></div>`;
      main._albums = Object.fromEntries(j.rows.map((a) => [a.id, a]));
    } else if (album) {
      const j = await api(`/r/media?album_id=${album.id}&limit=200`);
      main._media = Object.fromEntries(j.rows.map((x) => [x.id, x]));
      main.innerHTML = head(`${T('एल्बम:')} ${esc(album.title)}`, `<button class="btn" id="back">${T('← वापस')}</button>`) + `<div class="card"><b>${T('फ़ोटो अपलोड करें')}</b> <span class="mut sm">${T('(एक साथ कई चुन सकते हैं)')}</span><div class="row" style="margin-top:.5rem"><input type="file" id="files" accept="image/*" multiple><button class="btn pri" id="up">${T('अपलोड')}</button></div></div><div class="gal">${j.rows.map((m) => `<figure><img src="${esc(m.file.replace('.webp', '-t.webp'))}" title="${esc(m.caption || '')}"><button class="btn sm cap" data-cap="${m.id}" title="${T('कैप्शन')}">✎</button><button class="btn sm bad" data-delm="${m.id}">×</button></figure>`).join('') || `<p class="mut">${T('इस एल्बम में अभी फ़ोटो नहीं')}</p>`}</div>`;
    } else if (tab === 'loose') {
      const j = await api('/r/media?type=photo&limit=200'); const loose = j.rows.filter((m) => !m.album_id);
      main._media = Object.fromEntries(j.rows.map((x) => [x.id, x]));
      main.innerHTML = head(T('गैलरी')) + tabs() + `<div class="card"><b>${T('बिना एल्बम की फ़ोटो अपलोड')}</b><div class="row" style="margin-top:.5rem"><input type="file" id="files" accept="image/*" multiple><input id="cap" placeholder="${T('कैप्शन (वैकल्पिक)')}"><button class="btn pri" id="up">${T('अपलोड')}</button></div></div><div class="gal">${loose.map((m) => `<figure><img src="${esc(m.file.replace('.webp', '-t.webp'))}" title="${esc(m.caption || '')}"><button class="btn sm cap" data-cap="${m.id}" title="${T('कैप्शन')}">✎</button><button class="btn sm bad" data-delm="${m.id}">×</button></figure>`).join('')}</div>`;
    } else {
      const j = await api('/r/media?type=video&limit=200');
      main._media = Object.fromEntries(j.rows.map((x) => [x.id, x]));
      main.innerHTML = head(T('गैलरी')) + tabs() + `<div class="card"><b>${T('YouTube वीडियो जोड़ें')}</b><div class="row" style="margin-top:.5rem"><input id="vu" placeholder="${T('YouTube लिंक')}" style="min-width:300px"><input id="vc" placeholder="${T('शीर्षक (हिंदी)')}" style="min-width:220px"><input id="ve" placeholder="${T('Title (English, वैकल्पिक)')}" style="min-width:220px"><button class="btn pri" id="addv">${T('जोड़ें')}</button></div></div><div class="tw"><table>${j.rows.map((v) => `<tr><td><img class="thumb" src="https://i.ytimg.com/vi/${esc(v.youtube_id)}/default.jpg"></td><td>${esc(v.caption)}${v.caption_en ? `<br><small class="mut">${esc(v.caption_en)}</small>` : ''}</td><td><a href="https://youtu.be/${esc(v.youtube_id)}" target="_blank">${T('खोलें')}</a></td><td style="white-space:nowrap"><button class="btn sm" data-cap="${v.id}">${T('संपादित')}</button> <button class="btn sm bad" data-delm="${v.id}">${T('हटाएँ')}</button></td></tr>`).join('') || `<tr><td class="mut">${T('कोई वीडियो नहीं')}</td></tr>`}</table></div>`;
    }
    BMM_CAM.wire($('#files'), { label: T('🖼️ गैलरी'), cls: 'btn' });
  });
  const tabs = () => `<div class="tabs"><button data-tab="albums" class="${tab === 'albums' ? 'on' : ''}">${T('📁 एल्बम')}</button><button data-tab="loose" class="${tab === 'loose' ? 'on' : ''}">${T('🖼️ अन्य फ़ोटो')}</button><button data-tab="video" class="${tab === 'video' ? 'on' : ''}">${T('🎬 वीडियो')}</button></div>`;
  main.onclick = guard(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; album = null; render(); }
    else if (b.id === 'newA' || b.dataset.edit) {
      const a = b.dataset.edit ? main._albums[b.dataset.edit] : null;
      const F = two([{ k: 'title', label: T('एल्बम का नाम'), en: 'Album name', req: 1, full: 1 }, { k: 'event_date', label: T('तारीख'), t: 'date' }, { k: 'sort', label: T('क्रम'), t: 'number', def: 100 }, { k: 'description', label: T('विवरण'), en: 'Description', t: 'textarea', full: 1 }, { k: 'cover', label: T('कवर (खाली = पहली फ़ोटो)'), t: 'image' }, { k: 'active', label: T('दिखाएँ'), t: 'check', def: 1 }]);
      const m = modal(`<h3>${T('एल्बम')}</h3><p class="mut sm">${EN_HINT}</p><form><div class="fg">${F.map((f) => fieldHtml(f, a ? a[f.k] : undefined)).join('')}</div><p class="err"></p><button class="btn pri">${T('सहेजें')}</button></form>`); wireForm(m);
      $('form', m).onsubmit = async (ev) => { ev.preventDefault(); try { await api(a ? `/r/albums/${a.id}` : '/r/albums', { method: a ? 'PUT' : 'POST', body: readForm(ev.target, F) }); m.remove(); render(); } catch (er) { $('.err', m).textContent = er.message; } };
    }
    else if (b.dataset.cap) {
      const x = main._media[b.dataset.cap], F = two([{ k: 'caption', label: T('शीर्षक / कैप्शन'), en: 'Caption', full: 1, max: 200 }]);
      const m = modal(`<h3>${T('शीर्षक / कैप्शन')}</h3><p class="mut sm">${EN_HINT}</p><form><div class="fg">${F.map((f) => fieldHtml(f, x[f.k])).join('')}</div><p class="err"></p><button class="btn pri">${T('सहेजें')}</button></form>`);
      $('form', m).onsubmit = async (ev) => { ev.preventDefault(); try { await api('/r/media/' + x.id, { method: 'PUT', body: readForm(ev.target, F) }); m.remove(); toast(T('सहेज लिया')); render(); } catch (er) { $('.err', m).textContent = er.message; } };
    }
    else if (b.dataset.open) { album = main._albums[b.dataset.open]; render(); }
    else if (b.id === 'back') { album = null; render(); }
    else if (b.dataset.del && confirm(T('एल्बम और उसकी सारी फ़ोटो हटाएँ?'))) { await api(`/r/albums/${b.dataset.del}`, { method: 'DELETE' }); render(); }
    else if (b.dataset.delm && confirm(T('हटाएँ?'))) { await api(`/r/media/${b.dataset.delm}`, { method: 'DELETE' }); render(); }
    else if (b.id === 'up') {
      const fl = $('#files').files; if (!fl.length) return toast(T('फ़ोटो चुनें'), true);
      b.disabled = true; b.textContent = T('अपलोड हो रही है…');
      const fd = new FormData(); if (album) fd.append('album_id', album.id); if ($('#cap')) fd.append('caption', $('#cap').value); 
      try { for (const f of [...fl]) fd.append('files', await BMM_CAM.shrink(f)); const j = await api('/media/photos', { method: 'POST', body: fd }); toast(`${j.added} ${T('फ़ोटो जुड़ीं')}`); } finally { render(); }
    }
    else if (b.id === 'addv') { await api('/media/video', { method: 'POST', body: { url: $('#vu').value, caption: $('#vc').value, caption_en: $('#ve').value } }); render(); }
  });
  render();
};

// ---------------------------------------------------------------- members
const MFIELDS = () => [
  { k: 'name', label: T('पूरा नाम'), req: 1 }, { k: 'father_name', label: T('पिता/पति का नाम') }, { k: 'mobile', label: T('मोबाइल'), req: 1 }, { k: 'email', label: 'Email' },
  { k: 'dob', label: T('जन्म तिथि'), t: 'date' }, { k: 'gender', label: T('लिंग'), t: 'select', opts: [['', '—'], ['M', T('पुरुष')], ['F', T('महिला')], ['O', T('अन्य')]] },
  { k: 'state_code', label: T('राज्य'), t: 'select', opts: STATE_OPTS }, { k: 'district', label: T('ज़िला') }, { k: 'city', label: T('शहर/गाँव') }, { k: 'pincode', label: T('पिन कोड') },
  { k: 'address', label: T('पता'), t: 'textarea', full: 1, rows: 2 }, { k: 'occupation', label: T('पेशा') }, { k: 'qualification', label: T('शिक्षा') },
  { k: 'designation', label: T('पद (कार्ड पर छपेगा)'), def: 'सदस्य', hint: T('जैसे: सदस्य, ज़िला अध्यक्ष, प्रदेश महासचिव') }, { k: 'valid_till', label: T('वैधता तक'), t: 'date' },
  { k: 'photo', label: T('फ़ोटो'), t: 'image', kind: 'member' }, { k: 'referral', label: T('रेफरेंस') }, { k: 'notes', label: T('आंतरिक नोट'), t: 'textarea', full: 1, rows: 2 },
  { k: 'show_public', label: T('🔍 वेबसाइट की खोज में दिखाएँ — केवल सदस्य की अनुमति से (नाम, फ़ोटो, पद, ज़िला, सदस्यता सं.; मोबाइल और पता नहीं)'), t: 'check', full: 1 },
];
VIEWS.members = async (main) => {
  const pre = Object.fromEntries(new URLSearchParams((location.hash.split('?')[1] || '')));
  const F = { q: '', status: pre.status || '', state_code: '', district: '', expired: '', page: 1 }; let rows = {}, sel = new Set(), total = 0;
  main.innerHTML = head(T('सदस्य प्रबंधन'), `<button class="btn pri" id="add">${T('+ सदस्य जोड़ें')}</button><button class="btn" id="imp">${T('⬆ CSV आयात')}</button><a class="btn" id="exp">${T('⬇ CSV निर्यात')}</a><button class="btn" id="cards">${T('🪪 कार्ड प्रिंट')}</button>`) +
    `<div class="card row"><input id="q" placeholder="${T('नाम / मोबाइल / सदस्यता सं. / ज़िला')}" style="min-width:260px"><select id="fs"><option value="">${T('सभी स्थिति')}</option>${['pending', 'active', 'rejected', 'suspended'].map((s) => `<option value="${s}" ${F.status === s ? 'selected' : ''}>${STATUS_HI[s]}</option>`).join('')}</select><select id="fst">${STATE_OPTS().map(([v, l]) => `<option value="${v}">${v ? l : T('सभी राज्य')}</option>`).join('')}</select><input id="fd" placeholder="${T('ज़िला')}"><label class="row sm"><input type="checkbox" id="fe"> ${T('वैधता समाप्त')}</label>
    <span style="flex:1"></span><button class="btn ok sm" id="bulkA">${T('चुने हुए स्वीकृत करें')}</button><button class="btn bad sm" id="bulkR">${T('अस्वीकृत', 'Reject')}</button></div><div id="sum" class="mut sm"></div><div class="tw"><table id="tb"></table></div><div class="row" id="pg" style="margin-top:.6rem"></div>`;
  const load = guard(async () => {
    const j = await api('/members?' + qs({ ...F, limit: 25 })); rows = Object.fromEntries(j.rows.map((r) => [r.id, r])); total = j.total;
    $('#sum').textContent = `${T('कुल')} ${j.total} • ` + j.byState.slice(0, 6).map((s) => `${stateName(s.state)}: ${s.n}`).join(' • ');
    $('#tb').innerHTML = `<tr><th><input type="checkbox" id="all"></th><th></th><th>${T('सदस्यता सं.')}</th><th>${T('नाम')}</th><th>${T('मोबाइल')}</th><th>${T('क्षेत्र')}</th><th>${T('पद')}</th><th>${T('स्थिति')}</th><th></th></tr>` + j.rows.map((r) => `<tr><td><input type="checkbox" data-s="${r.id}" ${sel.has(r.id) ? 'checked' : ''}></td><td>${r.photo ? `<img class="thumb r" src="${esc(r.photo)}">` : ''}</td><td>${esc(r.member_no || '—')}${r.fee_paid ? ' 💳' : ''}</td><td>${esc(r.name)}${+r.show_public ? ` <span title="${T('वेबसाइट की खोज में दिखता है')}">🔍</span>` : ''}<br><small class="mut">${esc(r.father_name || '')}</small></td><td>${esc(r.mobile)}</td><td>${esc(r.district || '')}<br><small class="mut">${esc(stateName(r.state))}</small></td><td>${esc(r.designation || '')}</td><td>${pill(r.status)}${r.status === 'active' && r.valid_till && r.valid_till < new Date().toISOString().slice(0, 10) ? ` <small class="bad" style="color:#c22">${T('समाप्त')}</small>` : ''}</td><td style="white-space:nowrap">${r.status === 'pending' ? `<button class="btn ok sm" data-ap="${r.id}">${T('स्वीकृत')}</button> ` : ''}<button class="btn sm" data-ed="${r.id}">${T('खोलें')}</button></td></tr>`).join('') || `<tr><td colspan="9" class="mut">${T('कोई सदस्य नहीं मिला')}</td></tr>`;
    const pages = Math.ceil(j.total / 25);
    $('#pg').innerHTML = pages > 1 ? `<button class="btn sm" data-p="${F.page - 1}" ${F.page <= 1 ? 'disabled' : ''}>${T('← पिछला')}</button><span>${F.page} / ${pages}</span><button class="btn sm" data-p="${F.page + 1}" ${F.page >= pages ? 'disabled' : ''}>${T('अगला →')}</button>` : '';
    $('#exp').href = '/api/admin/members/export.csv?' + qs({ ...F, page: '' });
  });
  const bind = (id, k, ev = 'input') => $(id).addEventListener(ev, (e) => { F[k] = e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value; F.page = 1; clearTimeout(main._t); main._t = setTimeout(load, 250); });
  bind('#q', 'q'); bind('#fs', 'status', 'change'); bind('#fst', 'state_code', 'change'); bind('#fd', 'district'); bind('#fe', 'expired', 'change');
  main.addEventListener('change', (e) => { if (e.target.id === 'all') { $$('[data-s]').forEach((c) => { c.checked = e.target.checked; e.target.checked ? sel.add(+c.dataset.s) : sel.delete(+c.dataset.s); }); } else if (e.target.dataset.s) e.target.checked ? sel.add(+e.target.dataset.s) : sel.delete(+e.target.dataset.s); });
  const bulk = (st) => guard(async () => { if (!sel.size) return toast(T('पहले सदस्य चुनें'), true); if (!confirm(`${sel.size} ${EN ? `members — set status to "${STATUS_HI[st]}"?` : `सदस्य — ${STATUS_HI[st]} करें?`}`)) return; await api('/members/bulk-status', { method: 'POST', body: { ids: [...sel], status: st } }); sel.clear(); toast(T('हो गया')); load(); });
  $('#bulkA').onclick = bulk('active'); $('#bulkR').onclick = bulk('rejected');
  $('#cards').onclick = () => { if (sel.size) window.open('/api/admin/members/cards?ids=' + [...sel].join(','), '_blank'); else if (confirm(T('चुने हुए नहीं हैं — वर्तमान फ़िल्टर के सभी सक्रिय सदस्यों के कार्ड (अधिकतम 500) बनाएँ?'))) window.open('/api/admin/members/cards?' + qs({ ...F, status: '', page: '' }), '_blank'); };
  $('#add').onclick = () => memberModal(null, load);
  $('#imp').onclick = () => importModal(load);
  main.onclick = guard(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ap) { const j = await api(`/members/${b.dataset.ap}/status`, { method: 'POST', body: { status: 'active' } }); toast(T('स्वीकृत: ') + j.member_no); load(); }
    else if (b.dataset.ed) memberModal(rows[b.dataset.ed], load);
    else if (b.dataset.p) { F.page = +b.dataset.p; load(); }
  });
  load();
};
async function memberModal(m, done) {
  const isNew = !m; let extra = '';
  if (m) { const d = await api('/members/' + m.id); extra = `<div class="card sm"><b>${esc(m.member_no || T('सदस्यता संख्या स्वीकृति पर बनेगी'))}</b> ${pill(m.status)} ${T('• जुड़ा:')} ${dt(m.joined_at)} ${T('• स्रोत:')} ${esc(m.source)}${d.cardUrl ? ` • <a href="${d.cardUrl}" target="_blank">${T('🪪 कार्ड देखें')}</a>` : ''}${d.payments.length ? `<br>${T('भुगतान:')} ` + d.payments.map((p) => `${inr(p.amount / 100)} (${STATUS_HI[p.status] || p.status})`).join(', ') : ''}
    <div class="row" style="margin-top:.5rem">🤝 ${T('किसने जोड़ा:')} <b>${d.ref.by ? esc(d.ref.by.name) : '—'}</b> <button type="button" class="btn sm" data-inv>${T('बदलें')}</button> <span>• ${T('सीधे जोड़े:')} <b>${d.ref.direct}</b> • ${T('पूरी टीम:')} <b>${d.ref.team}</b></span> <button type="button" class="btn sm" data-team="${m.id}">${T('टीम देखें')}</button>${d.ref.link ? ` <button type="button" class="btn sm" data-ln="${esc(d.ref.link)}">${T('निमंत्रण लिंक कॉपी')}</button>` : ''}</div></div>`; m = d.row; }
  const F = MFIELDS();
  const mo = modal(`<h3>${isNew ? T('नया सदस्य') : esc(m.name)}</h3>${extra}<form><div class="fg">${F.map((f) => fieldHtml(f, m ? m[f.k] : undefined)).join('')}${isNew ? `<label class="ck full"><input type="checkbox" name="approve" checked> ${T('तुरंत स्वीकृत करें और सदस्यता संख्या दें')}</label>` : ''}</div><p class="err"></p>
  <div class="row"><button class="btn pri">${T('सहेजें')}</button>${!isNew ? `${m.status !== 'active' ? `<button type="button" class="btn ok" data-st="active">${T('✓ स्वीकृत करें')}</button>` : ''}${m.status !== 'rejected' ? `<button type="button" class="btn bad" data-st="rejected">${T('अस्वीकृत', 'Reject')}</button>` : ''}${m.status === 'active' ? `<button type="button" class="btn" data-st="suspended">${T('निलंबित', 'Suspend')}</button><button type="button" class="btn" data-renew>${T('वैधता +1 वर्ष')}</button>` : ''}${ME.role === 'super' ? `<button type="button" class="btn bad" data-del>${T('हटाएँ')}</button>` : ''}` : ''}<button type="button" class="btn" data-x>${T('बंद करें')}</button></div></form>`, { wide: true });
  wireForm(mo); $('[data-x]', mo).onclick = () => mo.remove();
  $('form', mo).onsubmit = async (e) => { e.preventDefault(); try { const body = readForm(e.target, F); if (isNew) body.approve = e.target.approve.checked; await api(isNew ? '/members' : '/members/' + m.id, { method: isNew ? 'POST' : 'PUT', body }); mo.remove(); toast(T('सहेज लिया')); done(); } catch (er) { $('.err', mo).textContent = er.message; } };
  mo.addEventListener('click', guard(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.team) teamModal(b.dataset.team);
    else if (b.dataset.ln) { await navigator.clipboard.writeText(b.dataset.ln); toast(T('लिंक कॉपी हो गया')); }
    else if ('inv' in b.dataset) {
      const to = prompt(T('किस सदस्य ने जोड़ा? उसकी सदस्यता संख्या, मोबाइल या निमंत्रण कोड लिखें। खाली छोड़ने पर जुड़ाव हट जाएगा।'), ''); if (to === null) return;
      await api(`/members/${m.id}/inviter`, { method: 'PUT', body: { to } }); toast(T('सहेज लिया')); mo.remove(); memberModal(m, done);
    } else if (b.dataset.st) { const j = await api(`/members/${m.id}/status`, { method: 'POST', body: { status: b.dataset.st } }); mo.remove(); toast(j.member_no ? T('स्वीकृत: ') + j.member_no : T('अपडेट हुआ')); done(); }
    else if (b.dataset.renew !== undefined && 'renew' in b.dataset) { const j = await api(`/members/${m.id}/renew`, { method: 'POST', body: { years: 1 } }); toast(T('नई वैधता: ') + j.valid_till); mo.remove(); done(); }
    else if ('del' in b.dataset && confirm(T('यह सदस्य स्थायी रूप से हटाया जाएगा। जारी रखें?'))) { await api('/members/' + m.id, { method: 'DELETE' }); mo.remove(); done(); }
  }));
}
// ---------------------------------------------------------------- invites (who brought whom)
VIEWS.invites = async (main) => {
  const F = { q: '', state_code: '', from: '', to: '', page: 1 };
  main.innerHTML = head(T('रेफरल / टीम'), `<a class="btn" id="exp">${T('⬇ CSV निर्यात')}</a>`) + `<p class="mut">${T('हर सक्रिय सदस्य को अपना निमंत्रण लिंक अपने कार्ड वाले पेज पर मिलता है। गिनती में सिर्फ़ स्वीकृत सदस्य आते हैं।')}</p>
    <div class="grid" id="kp"></div><div class="card row"><input id="q" placeholder="${T('नाम / मोबाइल / सदस्यता सं. / ज़िला')}" style="min-width:260px"><select id="fst">${STATE_OPTS().map(([v, l]) => `<option value="${v}">${v ? l : T('सभी राज्य')}</option>`).join('')}</select>${T('से')} <input type="date" id="ff"> ${T('तक')} <input type="date" id="ft"></div><div class="tw"><table id="tb"></table></div><div class="row" id="pg" style="margin-top:.6rem"></div>`;
  const load = guard(async () => {
    const j = await api('/invites?' + qs(F)), pct = j.members ? Math.round((j.sum.active / j.members) * 100) : 0;
    $('#kp').innerHTML = [[T('निमंत्रण से जुड़े सदस्य'), j.sum.active, `${T('कुल सदस्यों का')} ${pct}%`], [T('स्वीकृति बाकी'), j.sum.pending, ''], [T('जोड़ने वाले सदस्य'), j.sum.inviters, '']].map(([t, n, s]) => `<div class="card kpi"><span>${t}</span><b>${n}</b><span>${s}</span></div>`).join('');
    $('#tb').innerHTML = `<tr><th>#</th><th></th><th>${T('सदस्य')}</th><th>${T('क्षेत्र')}</th><th>${T('सीधे जोड़े')}</th><th>${T('स्वीकृति बाकी')}</th><th>${T('पूरी टीम')}</th><th></th></tr>` + (j.rows.map((r, i) => `<tr><td>${(j.page - 1) * j.per + i + 1}</td><td>${r.photo ? `<img class="thumb r" src="${esc(r.photo)}">` : ''}</td><td>${esc(r.name)}<br><small class="mut">${esc(r.member_no || '—')} • ${esc(r.mobile)}</small></td><td>${esc(r.district || '')}<br><small class="mut">${esc(stateName(r.state))}</small></td><td><b>${r.direct}</b></td><td>${r.pending}</td><td><b>${r.team}</b></td><td><button class="btn sm" data-team="${r.id}">${T('टीम देखें')}</button></td></tr>`).join('') || `<tr><td colspan="8" class="mut">${T('अभी किसी ने निमंत्रण लिंक से सदस्य नहीं जोड़ा')}</td></tr>`);
    const pages = Math.ceil(j.total / j.per);
    $('#pg').innerHTML = pages > 1 ? `<button class="btn sm" data-p="${F.page - 1}" ${F.page <= 1 ? 'disabled' : ''}>${T('← पिछला')}</button><span>${F.page} / ${pages}</span><button class="btn sm" data-p="${F.page + 1}" ${F.page >= pages ? 'disabled' : ''}>${T('अगला →')}</button>` : '';
    $('#exp').href = '/api/admin/invites/export.csv?' + qs({ ...F, page: '' });
  });
  const bind = (id, k, ev = 'input') => $(id).addEventListener(ev, (e) => { F[k] = e.target.value; F.page = 1; clearTimeout(main._t); main._t = setTimeout(load, 250); });
  bind('#q', 'q'); bind('#fst', 'state_code', 'change'); bind('#ff', 'from', 'change'); bind('#ft', 'to', 'change');
  main.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.team) guard(teamModal)(b.dataset.team); else if (b.dataset.p) { F.page = +b.dataset.p; load(); } };
  load();
};
// One member's place in the tree: who is above, who joined directly; any name moves the view to that member.
async function teamModal(id) {
  const m = modal('<div data-tm></div>', { wide: true }), box = $('[data-tm]', m);
  const show = async (x) => {
    const d = await api('/invites/' + x), go = (r) => `<button type="button" class="btn sm" data-go="${r.id}">${esc(r.name)}</button>`;
    box.innerHTML = `<h3>🤝 ${esc(d.row.name)} <small class="mut">${esc(d.row.member_no || '')}</small></h3>
      <div class="row sm" style="margin-bottom:.8rem">${d.chain.length ? `${T('ऊपर की कड़ी:')} ${d.chain.slice().reverse().map(go).join(' → ')} → <b>${esc(d.row.name)}</b>` : `<span class="mut">${T('किसी के निमंत्रण से नहीं जुड़े')}</span>`}</div>
      <p>${T('सीधे जोड़े:')} <b>${d.direct}</b> • ${T('स्वीकृति बाकी')}: <b>${d.pending}</b> • ${T('पूरी टीम:')} <b>${d.team}</b></p>
      <div class="tw"><table><tr><th></th><th>${T('नाम')}</th><th>${T('क्षेत्र')}</th><th>${T('स्थिति')}</th><th>${T('तारीख')}</th><th>${T('सीधे जोड़े')}</th><th></th></tr>${d.kids.map((r) => `<tr><td>${r.photo ? `<img class="thumb r" src="${esc(r.photo)}">` : ''}</td><td>${esc(r.name)}<br><small class="mut">${esc(r.member_no || '—')} • ${esc(r.mobile)}</small></td><td>${esc(r.district || '')}<br><small class="mut">${esc(stateName(r.state))}</small></td><td>${pill(r.status)}</td><td style="white-space:nowrap">${dt(r.joined_at).slice(0, 10)}</td><td>${r.direct}</td><td><button type="button" class="btn sm" data-go="${r.id}">${T('टीम देखें')}</button></td></tr>`).join('') || `<tr><td colspan="7" class="mut">${T('इन्होंने अभी किसी को नहीं जोड़ा')}</td></tr>`}</table></div>
      <div class="row" style="margin-top:.8rem"><button type="button" class="btn" data-x>${T('बंद करें')}</button></div>`;
  };
  m.addEventListener('click', guard(async (e) => { const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) m.remove(); else if (b.dataset.go) await show(b.dataset.go); }));
  try { await show(id); } catch (e) { m.remove(); throw e; }
}
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false; text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows.filter((r) => r.some((x) => x.trim()));
}
function importModal(done) {
  const sample = 'name,father_name,mobile,email,state,district,city,pincode,address,designation\nमोहम्मद आसिफ़,अब्दुल रहीम,9876543210,,उत्तर प्रदेश,लखनऊ,लखनऊ,226001,,सदस्य\n';
  const m = modal(`<h3>${T('सदस्य CSV आयात')}</h3><p class="sm mut">${T('पहली पंक्ति में कॉलम नाम हों:')} <code>name, mobile</code> ${T('ज़रूरी; वैकल्पिक: father_name, email, state (नाम या कोड), district, city, pincode, address, occupation, qualification, designation, dob (YYYY-MM-DD), gender (M/F/O)। Excel से')} "CSV UTF-8" ${T('में सेव करें। मोबाइल डुप्लिकेट छोड़ दिए जाते हैं।')}</p>
  <p><a href="data:text/csv;charset=utf-8,${encodeURIComponent('﻿' + sample)}" download="members-sample.csv">${T('नमूना CSV डाउनलोड करें')}</a></p>
  <input type="file" accept=".csv,text/csv" id="cf"><label class="row sm" style="margin-top:.6rem"><input type="checkbox" id="ca"> ${T('आयात के बाद सभी को सीधे स्वीकृत करें')}</label><div id="pv" class="sm mut"></div><p class="err" id="ce"></p><div class="row"><button class="btn pri" id="go" disabled>${T('आयात करें')}</button><button class="btn" data-x>${T('बंद')}</button></div>`);
  let data = [];
  $('[data-x]', m).onclick = () => m.remove();
  $('#cf', m).onchange = async (e) => { const t = await e.target.files[0].text(); const r = parseCSV(t); const h = r[0].map((x) => x.trim().toLowerCase()); data = r.slice(1).map((c) => Object.fromEntries(h.map((k, i) => [k, (c[i] || '').trim()]))); $('#pv', m).textContent = `${data.length} ${T('पंक्तियाँ मिलीं।')}`; $('#go', m).disabled = !data.length; };
  $('#go', m).onclick = guard(async () => { const j = await api('/members/import', { method: 'POST', body: { rows: data, approve: $('#ca', m).checked } }); $('#ce', m).innerHTML = `<span style="color:#0a6b49">${T('जोड़े:')} ${j.added} ${T('• छोड़े (डुप्लिकेट):')} ${j.skipped}</span>` + (j.errors.length ? '<br>' + j.errors.slice(0, 15).map((x) => esc(TE(x))).join('<br>') : ''); done(); });
}

// ---------------------------------------------------------------- donations
VIEWS.donations = async (main) => {
  const pre = Object.fromEntries(new URLSearchParams((location.hash.split('?')[1] || '')));
  const F = { q: '', status: '', purpose: '', mode: '', from: '', to: '', verify: pre.verify || '', page: 1 }; let rows = {};
  main.innerHTML = head(T('दान / भुगतान'), `<button class="btn pri" id="off">${T('+ ऑफ़लाइन दान दर्ज करें')}</button><a class="btn" id="exp">⬇ CSV</a>`) +
    `<div class="card row"><input id="q" placeholder="${T('नाम / मोबाइल / रसीद / UTR / PAN')}"><select id="fs"><option value="">${T('सभी स्थिति')}</option>${['success', 'pending', 'failed', 'created'].map((s) => `<option value="${s}">${STATUS_HI[s]}</option>`).join('')}</select><select id="fp"><option value="">${T('दान+सदस्यता')}</option><option value="donation">${T('दान')}</option><option value="membership">${T('सदस्यता शुल्क')}</option></select><select id="fm"><option value="">${T('सभी माध्यम')}</option><option value="phonepe">PhonePe</option><option value="manual">${T('UPI मैनुअल')}</option><option value="offline">${T('ऑफ़लाइन')}</option><option value="mock">${T('टेस्ट')}</option></select>${T('से')} <input type="date" id="ff"> ${T('तक')} <input type="date" id="ft"><label class="row sm"><input type="checkbox" id="fv" ${F.verify ? 'checked' : ''}> ${T('केवल UTR सत्यापन लंबित')}</label></div><div id="sum" class="card sm"></div><div class="tw"><table id="tb"></table></div><div class="row" id="pg" style="margin-top:.6rem"></div>`;
  const load = guard(async () => {
    const j = await api('/donations?' + qs({ ...F, limit: 25 })); rows = Object.fromEntries(j.rows.map((r) => [r.id, r]));
    $('#sum').innerHTML = `${T('फ़िल्टर में सफल कुल:')} <b>${inr(j.sum)}</b> • ${j.total} ${T('प्रविष्टियाँ')}`;
    $('#tb').innerHTML = `<tr><th>${T('तारीख')}</th><th>${T('दाता')}</th><th>${T('राशि')}</th><th>${T('उद्देश्य')}</th><th>${T('माध्यम')}</th><th>${T('स्थिति')}</th><th>${T('रसीद / UTR')}</th><th></th></tr>` + j.rows.map((r) => `<tr><td>${dt(r.paid_at || r.created_at)}</td><td>${esc(r.name)}<br><small class="mut">${esc(r.mobile || '')} ${r.pan ? '• ' + esc(r.pan) : ''}</small></td><td><b>${inr(r.amount)}</b></td><td>${r.purpose === 'membership' ? T('सदस्यता') : T('दान')}${r.campaign ? '<br><small class="mut">' + esc(r.campaign) + '</small>' : ''}</td><td>${esc(r.mode)}</td><td>${pill(r.status)}</td><td>${esc(r.receipt_no || '')}<br><small class="mut">${esc(r.utr || '')}</small></td><td style="white-space:nowrap">${r.status === 'pending' && r.mode === 'manual' ? `<button class="btn ok sm" data-v="${r.id}">${T('✓ सत्यापित')}</button> <button class="btn bad sm" data-f="${r.id}">✗</button>` : ''}${r.status === 'pending' && r.mode === 'phonepe' ? `<button class="btn sm" data-r="${r.id}">${T('⟳ स्थिति जाँचें')}</button>` : ''}${r.receiptUrl ? ` <a class="btn sm" href="${r.receiptUrl}" target="_blank">${T('रसीद')}</a>` : ''}</td></tr>`).join('') || `<tr><td class="mut" colspan="8">${T('कोई प्रविष्टि नहीं')}</td></tr>`;
    const pages = Math.ceil(j.total / 25);
    $('#pg').innerHTML = pages > 1 ? `<button class="btn sm" data-p="${F.page - 1}" ${F.page <= 1 ? 'disabled' : ''}>${T('← पिछला')}</button><span>${F.page} / ${pages}</span><button class="btn sm" data-p="${F.page + 1}" ${F.page >= pages ? 'disabled' : ''}>${T('अगला →')}</button>` : '';
    $('#exp').href = '/api/admin/donations/export.csv?' + qs({ ...F, page: '' });
  });
  const bind = (id, k, ev = 'input') => $(id).addEventListener(ev, (e) => { F[k] = e.target.type === 'checkbox' ? (e.target.checked ? '1' : '') : e.target.value; F.page = 1; clearTimeout(main._t); main._t = setTimeout(load, 250); });
  bind('#q', 'q'); bind('#fs', 'status', 'change'); bind('#fp', 'purpose', 'change'); bind('#fm', 'mode', 'change'); bind('#ff', 'from', 'change'); bind('#ft', 'to', 'change'); bind('#fv', 'verify', 'change');
  $('#off').onclick = () => {
    const FF = [{ k: 'name', label: T('दाता का नाम'), req: 1 }, { k: 'mobile', label: T('मोबाइल') }, { k: 'amount', label: T('राशि (₹)'), t: 'number', step: '0.01', req: 1 }, { k: 'date', label: T('प्राप्ति तिथि'), t: 'date', def: new Date().toISOString().slice(0, 10) }, { k: 'method', label: T('माध्यम'), t: 'select', opts: ['Bank transfer', 'Cheque', 'DD', 'NEFT/RTGS', 'UPI (QR)', T('अन्य')] }, { k: 'reference', label: T('संदर्भ संख्या / चेक नं. / UTR') }, { k: 'pan', label: 'PAN' }, { k: 'email', label: 'Email' }, { k: 'address', label: T('पता'), t: 'textarea', full: 1, rows: 2 }, { k: 'campaign_id', label: T('अभियान'), t: 'select', opts: [['', T('सामान्य कोष')], ...LOOK.campaigns.map((c) => [c.id, c.title])] }, { k: 'notes', label: T('नोट'), t: 'textarea', full: 1, rows: 2 }];
    const m = modal(`<h3>${T('ऑफ़लाइन / बैंक दान दर्ज करें')}</h3><p class="sm mut">${T('नक़द दान के नियम (₹2,000 सीमा आदि) के लिए अपने सलाहकार से पुष्टि करें। रसीद संख्या स्वतः बनेगी।')}</p><form><div class="fg">${FF.map((f) => fieldHtml(f)).join('')}</div><p class="err"></p><button class="btn pri">${T('दर्ज करें')}</button></form>`);
    $('form', m).onsubmit = async (e) => { e.preventDefault(); try { const j = await api('/donations/offline', { method: 'POST', body: readForm(e.target, FF) }); m.remove(); toast(T('रसीद: ') + j.receipt_no); load(); } catch (er) { $('.err', m).textContent = er.message; } };
  };
  main.onclick = guard(async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v) { const u = rows[b.dataset.v]; if (confirm(`${inr(u.amount)} — UTR ${u.utr || '—'} ${T('बैंक/ऐप में देखकर सत्यापित करें?')}`)) { await api(`/donations/${b.dataset.v}/verify`, { method: 'POST', body: {} }); toast(T('सत्यापित, रसीद बन गई')); load(); } }
    else if (b.dataset.f && confirm(T('असफल/अमान्य चिह्नित करें?'))) { await api(`/donations/${b.dataset.f}/fail`, { method: 'POST', body: {} }); load(); }
    else if (b.dataset.r) { const j = await api(`/donations/${b.dataset.r}/refresh`, { method: 'POST', body: {} }); toast(T('स्थिति: ') + (STATUS_HI[j.status] || j.status)); load(); }
    else if (b.dataset.p) { F.page = +b.dataset.p; load(); }
  });
  load();
};

// ---------------------------------------------------------------- finance
VIEWS.finance = async (main) => {
  const fyNow = (() => { const d = new Date(Date.now() + 5.5 * 36e5), y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; return y; })();
  let fy = `${fyNow}-${String((fyNow + 1) % 100).padStart(2, '0')}`;
  const render = guard(async () => {
    const s = await api('/finance/summary?fy=' + fy); const max = Math.max(1, ...s.months.flatMap((m) => [m.income, m.expense]));
    const tbl = (rows, t) => `<div class="card"><b>${t}</b><table>${rows.map((r) => `<tr><td>${esc(r.k === 'सामान्य कोष' || r.k === 'अन्य' ? T(r.k) : r.k)}</td><td>${r.n}</td><td style="text-align:right">${inr(r.v)}</td></tr>`).join('') || '<tr><td class="mut">—</td></tr>'}</table></div>`;
    main.innerHTML = head(T('वित्त रिपोर्ट'), `<select id="fy">${[0, 1, 2, 3].map((i) => { const y = fyNow - i, l = `${y}-${String((y + 1) % 100).padStart(2, '0')}`; return `<option ${l === fy ? 'selected' : ''}>${l}</option>`; }).join('')}</select><a class="btn" href="/api/admin/finance/report24a.csv?fy=${fy}">${T('⬇ ₹20,000+ योगदान सूची (CSV)')}</a><a class="btn" href="/api/admin/donations/export.csv?from=${fy.slice(0, 4)}-04-01&to=${+fy.slice(0, 4) + 1}-03-31">${T('⬇ सभी दान (CSV)')}</a>`) +
      `<div class="grid"><div class="card kpi"><span>${T('आय (दान)')}</span><b style="color:#0e9f6e">${inr(s.income)}</b><span>${s.incomeCount} ${T('भुगतान')}</span></div><div class="card kpi"><span>${T('खर्च')}</span><b style="color:#c27803">${inr(s.expense)}</b><span>${s.expenseCount} ${T('प्रविष्टि')}</span></div><div class="card kpi"><span>${T('इस वर्ष शेष')}</span><b>${inr(s.net)}</b></div><div class="card kpi"><span>${T('कुल उपलब्ध शेष (सभी वर्ष)')}</span><b>${inr(s.balance)}</b></div></div>
      <div class="card"><b>${T('मासिक आय बनाम खर्च')}</b> <span class="mut sm">${T('(हरा = आय, पीला = खर्च)')}</span><div class="bars" style="margin-top:.8rem;height:180px">${s.months.map((m) => `<div title="${m.m}${T(': आय')} ${inr(m.income)} ${T('/ खर्च')} ${inr(m.expense)}"><span style="display:flex;gap:2px;align-items:flex-end;height:100%;width:100%"><i class="i" style="height:${Math.max(1, m.income / max * 100)}%"></i><i class="e" style="height:${Math.max(1, m.expense / max * 100)}%"></i></span>${m.m.slice(5)}</div>`).join('')}</div></div>
      <div class="grid g2">${tbl(s.byCampaign, T('अभियान अनुसार दान'))}${tbl(s.byMode.map((x) => ({ ...x, k: x.k })), T('माध्यम अनुसार'))}${tbl(s.byCategory, T('श्रेणी अनुसार खर्च'))}</div>
      <p class="mut sm">${T('नोट: राजनीतिक दलों के लिए ₹20,000 से अधिक के योगदान की जानकारी चुनाव आयोग/आयकर नियमों के अनुसार देनी होती है। यह CSV केवल सहायक सूची है — फ़ाइलिंग से पहले अपने CA/सलाहकार से जाँच करवाएँ।')}</p>`;
    $('#fy').onchange = (e) => { fy = e.target.value; render(); };
  });
  render();
};

// ---------------------------------------------------------------- settings
const SET_GROUPS = [
  [T('वेबसाइट'), [['site_name', T('नाम (हिंदी)')], ['site_name_en', 'Name (English)'], ['tagline', T('टैगलाइन (हिंदी)')], ['tagline_en', 'Tagline (English)'], ['hero_title', T('होमपेज मुख्य शीर्षक (हिंदी)')], ['hero_title_en', 'Hero title (English)'], ['hero_sub', T('उप-शीर्षक (हिंदी)'), 'textarea'], ['hero_sub_en', 'Sub-heading (English)', 'textarea']]],
  [T('संपर्क एवं सोशल'), [['office_address', T('कार्यालय पता'), 'textarea'], ['phone', T('फ़ोन')], ['email', 'Email'], ['whatsapp', T('WhatsApp नंबर (91…)')], ['facebook', 'Facebook'], ['x', 'X (Twitter)'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['maps_embed', 'Google Maps embed URL']]],
  [T('सदस्यता'), [['membership_fee', T('सदस्यता शुल्क (₹, 0 = निःशुल्क)')], ['membership_valid_years', T('वैधता (वर्ष)')], ['auto_approve', T('स्वतः स्वीकृति (1 = हाँ, 0 = नहीं)')]]],
  [T('दान'), [['donation_presets', T('त्वरित राशियाँ (कॉमा से)')], ['min_donation', T('न्यूनतम दान (₹)')], ['pan_required_above', T('PAN/पता अनिवार्य (₹ से ऊपर)')], ['receipt_footer', T('रसीद का फ़ुटर पाठ'), 'textarea']]],
  [T('होमपेज आँकड़े'), [['stat_members_extra', T('सदस्य संख्या में जोड़ें (पुराने रिकॉर्ड हेतु)')], ['stat_states_extra', T('राज्यों की संख्या में जोड़ें')]]],
];
VIEWS.settings = async (main) => {
  const [{ settings }, sys] = await Promise.all([api('/settings'), api('/system')]);
  main.innerHTML = head(T('सेटिंग्स')) + `<div class="card"><b>${T('भुगतान गेटवे स्थिति')}</b><table>
  <tr><td>${T('मोड')}</td><td><b>${esc(sys.paymentMode)}</b> ${sys.paymentMode === 'phonepe' ? '' : `<span class="mut">${T('(phonepe / manual / mock — सर्वर env <code>PAYMENT_MODE</code>)')}</span>`}</td></tr>
  <tr><td>${T('PhonePe परिवेश')}</td><td>${esc(sys.phonepeEnv)} ${T('• क्रेडेंशियल')} ${sys.phonepeConfigured ? T('✓ सेट') : T('✗ सेट नहीं')}</td></tr>
  <tr><td>${T('Webhook URL (PhonePe डैशबोर्ड में डालें)')}</td><td><code>${esc(sys.webhookUrl)}</code> • Auth ${sys.webhookConfigured ? '✓' : '✗'}</td></tr>
  <tr><td>${T('UPI ID (मैनुअल मोड)')}</td><td>${esc(sys.upiId || '—')}</td></tr><tr><td>${T('साइट URL')}</td><td>${esc(sys.siteUrl)}</td></tr></table><p class="mut sm">${T('गोपनीय कुंजियाँ (client secret आदि) सुरक्षा के लिए केवल सर्वर के environment variables में रखी जाती हैं, यहाँ नहीं।')}</p></div>
  <form id="sf">${SET_GROUPS.map(([t, items]) => `<div class="card"><b>${t}</b><div class="fg" style="margin-top:.6rem">${items.map(([k, l, ty]) => fieldHtml({ k, label: l, t: ty === 'textarea' ? 'textarea' : 'text', full: ty === 'textarea' }, settings[k])).join('')}</div></div>`).join('')}<p class="err"></p><button class="btn pri">${T('सेटिंग्स सहेजें')}</button></form>`;
  $('#sf').onsubmit = guard(async (e) => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.target)); await api('/settings', { method: 'PUT', body }); toast(T('सेटिंग्स सहेज ली गईं')); });
};
VIEWS.audit = async (main) => {
  const j = await api('/audit');
  main.innerHTML = head(T('गतिविधि लॉग')) + `<div class="tw"><table><tr><th>${T('समय (UTC)')}</th><th>${T('उपयोगकर्ता', 'User')}</th><th>${T('क्रिया')}</th><th>${T('विवरण')}</th><th>IP</th></tr>${j.rows.map((r) => `<tr><td>${dt(r.at)}</td><td>${esc(r.user)}</td><td>${esc(r.action)}</td><td>${esc(r.detail)}</td><td>${esc(r.ip)}</td></tr>`).join('')}</table></div>`;
};

boot();
})();
