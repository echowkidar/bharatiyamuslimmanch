// Site-wide search over PUBLIC content only (never members, donations, messages or drafts).
// A small in-memory index: tolerant of Hindi spelling variants (ज़/ज, ँ/ं) and of Hindi typed
// in Roman letters ("mumtaz" finds "मुमताज़"), which plain SQL LIKE cannot do.
const { db } = require('./db');
const { esc, plain } = require('./util');
const D = require('./documents');

const TYPES = [
  { key: 'leader', hi: 'नेतृत्व', en: 'Leadership', icon: '👤' },
  { key: 'press', hi: 'प्रेस विज्ञप्ति', en: 'Press', icon: '📰' },
  { key: 'document', hi: 'दस्तावेज़', en: 'Documents', icon: '📄' },
  { key: 'event', hi: 'कार्यक्रम', en: 'Events', icon: '📅' },
  { key: 'video', hi: 'वीडियो', en: 'Videos', icon: '▶️' },
  { key: 'gallery', hi: 'गैलरी', en: 'Gallery', icon: '🖼️' },
  { key: 'unit', hi: 'राज्य इकाइयाँ', en: 'State units', icon: '📍' },
  { key: 'page', hi: 'पेज', en: 'Pages', icon: '🔗' },
];
const MAX_Q = 80, TTL = 60e3;

// fixed pages: [url, hi title, en title, extra keywords, hi text, en text]
const STATIC = [
  ['/about', 'मंच परिचय', 'About us', 'about history उद्देश्य इतिहास', 'मंच का परिचय, उद्देश्य और काम', 'Who we are, our aims and our work'],
  ['/leaders', 'नेतृत्व', 'Leadership', 'leaders team पदाधिकारी संरक्षक संयोजक convenor patron', 'संरक्षक, राष्ट्रीय संयोजक और पदाधिकारी', 'Patron, National Convenor and office bearers'],
  ['/press', 'प्रेस विज्ञप्ति', 'Press releases', 'news media समाचार ख़बर khabar', 'मंच के बयान और समाचार', 'Statements and news'],
  ['/gallery', 'फ़ोटो गैलरी', 'Photo gallery', 'photos images pictures तस्वीर', 'कार्यक्रमों की तस्वीरें', 'Pictures from our programmes'],
  ['/gallery?tab=video', 'वीडियो', 'Videos', 'youtube bhashan भाषण', 'मंच के वीडियो', 'Videos of the Manch'],
  ['/documents', 'दस्तावेज़ एवं प्रकाशन', 'Documents & publications', 'pdf download circular form report फ़ॉर्म रिपोर्ट परिपत्र', 'PDF पढ़ें या डाउनलोड करें', 'Read or download PDFs'],
  ['/events', 'कार्यक्रम', 'Events', 'meeting sabha बैठक सम्मेलन programme', 'आने वाले और पिछले कार्यक्रम', 'Upcoming and past programmes'],
  ['/units', 'राज्य एवं ज़िला इकाइयाँ', 'State & district units', 'state district branch office', 'अपने क्षेत्र की इकाई खोजें', 'Find the unit in your area'],
  ['/join', 'सदस्य बनें', 'Become a member', 'join membership register सदस्यता फॉर्म', 'सदस्यता फॉर्म भरें', 'Fill in the membership form'],
  ['/card', 'अपना सदस्यता कार्ड पाएँ', 'Get your member card', 'membership card id download कार्ड', 'डिजिटल सदस्यता कार्ड', 'Digital member card'],
  ['/donate', 'दान करें', 'Donate', 'donation support chanda चंदा सहयोग upi', 'मंच का सहयोग करें', 'Support the Manch'],
  ['/contact', 'संपर्क करें', 'Contact us', 'phone email address पता फ़ोन ईमेल office', 'फ़ोन, ईमेल और पता', 'Phone, email and address'],
];

// ------------------------------------------------------------ text folding
const foldCh = (ch) => {
  const s = ch.normalize('NFD').replace(/[\u0300-\u036f\u093c\u200b-\u200d\ufeff]/g, '').replace(/ँ/g, 'ं').toLowerCase();
  return /^[\s.,;:!?'"“”‘’()[\]{}|/\\\-–—_•।॥*#&+~<>]$/.test(s) ? ' ' : s;
};
const fold = (s) => Array.from(String(s || ''), foldCh).join('').replace(/\s+/g, ' ').trim();
// fold, but remembering which original character each folded one came from (for highlighting)
const foldMap = (s) => {
  let out = ''; const at = [];
  for (let i = 0; i < s.length; i++) for (const c of foldCh(s[i])) { out += c; at.push(i); }
  return { out, at };
};

// Consonant skeleton shared by Devanagari and Roman spellings: मुमताज़ / mumtaz -> "nntj"
const DEV = { क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n', त: 't', थ: 't', द: 'd', ध: 'd', न: 'n', प: 'p', फ: 'f', ब: 'b', भ: 'b', म: 'n', य: 'y', र: 'r', ल: 'l', ळ: 'l', व: 'v', श: 's', ष: 's', स: 's', ह: 'h', 'ं': 'n', 'ृ': 'r' };
const skel = (word) => {
  if (/[\u0900-\u097f]/.test(word)) {
    let o = /^[अ-औ]/.test(word) ? 'a' : '';
    const w = word.replace(/ज्ञ/g, 'गय').replace(/([क-ह])्\1/g, '$1');
    for (const c of w) o += DEV[c] || '';
    return o;
  }
  if (!/^[a-z]+$/.test(word)) return '';
  const w = word.replace(/chh/g, 'ch').replace(/(.)\1+/g, '$1').replace(/x/g, 'ks').replace(/ph/g, 'f').replace(/ck/g, 'k')
    .replace(/c(?!h)/g, 'k').replace(/([bcdfgjklmnprstvwz])h/g, '$1').replace(/q/g, 'k').replace(/z/g, 'j').replace(/w/g, 'v').replace(/m/g, 'n');
  return (/^[aeiou]/.test(w) ? 'a' : '') + w.replace(/[aeiou]/g, '');
};
const skels = (f) => new Set(f.split(' ').map(skel).filter((x) => x.length > 2));

// ------------------------------------------------------------------ index
let cache = null, builtAt = 0;
const invalidate = () => { cache = null; };

function build() {
  const out = [];
  const add = (type, url, r) => {
    const title = r.title || '', titleEn = r.titleEn || '', text = plain(r.text, 20000), keys = r.keys || '';
    const fTitle = fold(`${title} ${titleEn}`), fKeys = fold(keys), fText = fold(text);
    out.push({ type, url, title, titleEn, sub: r.sub || '', subEn: r.subEn || r.sub || '', text, textEn: r.textEn || '', date: r.date || '', img: r.img || '', video: r.video || '', fTitle, fKeys, fText, sTitle: skels(fTitle + ' ' + fKeys), sText: skels(fText) });
  };
  const all = (sql) => db.prepare(sql).all();
  all('SELECT * FROM leaders WHERE active=1').forEach((l) => add('leader', '/leaders', { title: l.name, titleEn: l.name_en, sub: l.title, subEn: l.title_en, keys: `${l.title || ''} ${l.title_en || ''}`, text: l.bio, img: l.photo }));
  all(`SELECT * FROM press WHERE status='published'`).forEach((p) => add('press', '/press/' + p.id, { title: p.title, text: `${p.summary || ''} ${p.body || ''}`, date: p.published_at }));
  all(`SELECT * FROM documents WHERE status='published'`).forEach((d) => { const c = D.category(d.category) || {}; add('document', '/documents/' + d.id, { title: d.title, titleEn: d.title_en, sub: c.hi, subEn: c.en, keys: `pdf ${c.hi || ''} ${c.en || ''}`, text: d.description, date: d.published_at }); });
  all(`SELECT * FROM events WHERE status='published'`).forEach((e) => add('event', '/events', { title: e.title, sub: e.venue, keys: e.venue, text: e.description, date: e.event_date }));
  all(`SELECT * FROM media WHERE type='video' AND youtube_id IS NOT NULL`).forEach((v) => add('video', '/gallery?tab=video', { title: v.caption || 'वीडियो', titleEn: v.caption ? '' : 'Video', video: v.youtube_id, keys: 'video वीडियो' }));
  all('SELECT * FROM albums WHERE active=1').forEach((a) => {
    const caps = db.prepare(`SELECT DISTINCT caption FROM media WHERE album_id=? AND type='photo' AND caption IS NOT NULL LIMIT 200`).all(a.id).map((m) => m.caption).join(' • ');
    add('gallery', '/gallery/' + a.id, { title: a.title, text: [a.description, caps].filter(Boolean).join(' — '), date: a.event_date, keys: 'photo फ़ोटो' });
  });
  all('SELECT * FROM units WHERE active=1').forEach((u) => add('unit', '/units', { title: [u.district, u.state].filter(Boolean).join(', '), sub: [u.head_name, u.head_title].filter(Boolean).join(' — '), keys: `${u.head_name || ''} ${u.head_title || ''}`, text: u.address }));
  all('SELECT * FROM pages').forEach((p) => add('page', '/p/' + encodeURIComponent(p.slug), { title: p.title, titleEn: '', keys: p.slug.replace(/-/g, ' '), text: p.body }));
  STATIC.forEach(([url, hi, en, keys, t, tEn]) => add('page', url, { title: hi, titleEn: en, keys, text: t, textEn: tEn }));
  return out;
}
const index = () => { if (!cache || Date.now() - builtAt > TTL) { cache = build(); builtAt = Date.now(); } return cache; };

// ---------------------------------------------------------------- matching
const wordAt = (f, t) => f.startsWith(t) || f.includes(' ' + t);
const near = (set, s) => { if (set.has(s)) return 2; if (s.length > 3) for (const x of set) if (x.startsWith(s)) return 1; return 0; };

function scoreOf(e, terms, phrase) {
  let sum = 0;
  for (const { t, s } of terms) {
    let v = 0;
    if (wordAt(e.fTitle, t)) v = 12; else if (t.length > 1 && e.fTitle.includes(t)) v = 8;
    else if (wordAt(e.fKeys, t)) v = 7;
    else if (wordAt(e.fText, t)) v = 4; else if (t.length > 2 && e.fText.includes(t)) v = 2;
    if (v < 6 && s) { const a = near(e.sTitle, s); if (a) v = Math.max(v, a === 2 ? 6 : 4); else if (!v && e.sText.has(s)) v = 1.5; }
    if (!v) return 0; // every word must match somewhere
    sum += v;
  }
  if (e.fTitle === phrase) sum += 20; else if (e.fTitle.startsWith(phrase)) sum += 8; else if (terms.length > 1 && e.fTitle.includes(phrase)) sum += 6;
  return sum;
}

// escaped HTML with the matched words in <mark>
function mark(s, terms) {
  s = String(s || '');
  const { out, at } = foldMap(s), on = new Uint8Array(s.length);
  for (const { t, s: sk } of terms) {
    let hit = false;
    for (let i = out.indexOf(t); i >= 0; i = out.indexOf(t, i + t.length)) {
      if (t.length < 3 && i && out[i - 1] !== ' ') continue;
      hit = true;
      for (let k = at[i], z = at[i + t.length - 1]; k <= z; k++) on[k] = 1;
      // keep a Devanagari letter together with the vowel signs that follow it
      for (let k = at[i + t.length - 1] + 1; k < s.length && /[\u0900-\u0903\u093a-\u094f]/.test(s[k]); k++) on[k] = 1;
    }
    if (!hit && sk) for (const m of out.matchAll(/[^ ]+/g)) {
      const x = skel(m[0]);
      if (x === sk || (sk.length > 3 && x.startsWith(sk))) for (let k = at[m.index], z = at[m.index + m[0].length - 1]; k <= z || s[k] === '\u093c'; k++) on[k] = 1;
    }
  }
  let h = '';
  for (let i = 0; i < s.length;) { let j = i; while (j < s.length && on[j] === on[i]) j++; const part = esc(s.slice(i, j)); h += on[i] ? `<mark>${part}</mark>` : part; i = j; }
  return h;
}
function snippet(text, terms, len = 150) {
  if (text.length <= len) return mark(text, terms);
  const { out, at } = foldMap(text);
  let p = -1;
  for (const { t, s } of terms) {
    let i = out.indexOf(t);
    if (i < 0 && s) for (const m of out.matchAll(/[^ ]+/g)) if (skel(m[0]) === s) { i = m.index; break; }
    if (i >= 0 && (p < 0 || at[i] < p)) p = at[i];
  }
  let a = p > 50 ? text.indexOf(' ', p - 50) + 1 : 0;
  if (a > p && p >= 0) a = p;
  let b = text.lastIndexOf(' ', a + len); if (b <= a + 40) b = a + len;
  return (a ? '…' : '') + mark(text.slice(a, b), terms) + (b < text.length ? '…' : '');
}

const cleanQ = (q) => (typeof q === 'string' ? q : '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_Q);

function search(q, { type = '', limit = 12, offset = 0, lang = 'hi' } = {}) {
  q = cleanQ(q);
  const phrase = fold(q);
  const terms = [...new Set(phrase.split(' ').filter(Boolean))].slice(0, 8).map((t) => { const s = skel(t); return { t, s: s.length > 2 ? s : '' }; });
  if (phrase.length < 2) return { q, total: 0, counts: {}, items: [] };
  const hits = [];
  for (const e of index()) { const n = scoreOf(e, terms, phrase); if (n) hits.push([n, e]); }
  hits.sort((a, b) => b[0] - a[0] || String(b[1].date).localeCompare(String(a[1].date)));
  const counts = {};
  hits.forEach(([, e]) => { counts[e.type] = (counts[e.type] || 0) + 1; });
  const list = type ? hits.filter(([, e]) => e.type === type) : hits;
  const en = lang === 'en';
  return {
    q, total: list.length, counts,
    items: list.slice(offset, offset + limit).map(([, e]) => ({
      type: e.type, url: e.url, video: e.video, img: e.img, date: e.date,
      title: mark((en && e.titleEn) || e.title, terms), sub: mark(en ? e.subEn : e.sub, terms), text: snippet((en && e.textEn) || e.text, terms),
    })),
  };
}

module.exports = { search, invalidate, TYPES, cleanQ };
