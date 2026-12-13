// PDF document library: private storage, upload validation and file delivery.
// Files live in DATA_DIR/documents (NOT under /uploads), so a draft can never be opened by guessing a URL:
// every byte goes through a route that checks the document's status first.
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const cfg = require('./config');
const { rand } = require('./util');

const DIR = path.join(cfg.DATA_DIR, 'documents');
const TMP = path.join(DIR, '.tmp');
fs.rmSync(TMP, { recursive: true, force: true }); // leftovers of uploads interrupted by a restart
fs.mkdirSync(TMP, { recursive: true });

const MAX_MB = Math.max(1, parseInt(process.env.PDF_MAX_MB) || 25);

const CATEGORIES = [
  ['notice', 'सूचना / परिपत्र', 'Notices & circulars'],
  ['constitution', 'संविधान / नियमावली', 'Constitution & rules'],
  ['form', 'फ़ॉर्म', 'Forms'],
  ['report', 'रिपोर्ट', 'Reports'],
  ['publication', 'पत्रिका / साहित्य', 'Publications'],
  ['other', 'अन्य', 'Other'],
].map(([key, hi, en]) => ({ key, hi, en }));
const category = (k) => CATEGORIES.find((c) => c.key === k);

// Streamed to disk so a large PDF never sits in memory.
const parse = multer({
  storage: multer.diskStorage({ destination: TMP, filename: (req, file, cb) => cb(null, rand(12)) }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1, fields: 20, fieldSize: 64 * 1024 },
}).single('file');
function upload(req, res, next) {
  parse(req, res, (e) => {
    if (!e) return next();
    if (e.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ ok: false, error: `PDF ${MAX_MB} MB से छोटी होनी चाहिए।` });
    if (e instanceof multer.MulterError) return res.status(400).json({ ok: false, error: 'अपलोड सही नहीं है।' });
    next(e);
  });
}

const rm = (f) => { if (f) fs.rmSync(f, { force: true }); };

// Checks content, not the extension or the browser-supplied MIME type.
function looksLikePdf(file, size) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(Math.min(1024, size)), tail = Buffer.alloc(Math.min(4096, size));
    fs.readSync(fd, head, 0, head.length, 0);
    fs.readSync(fd, tail, 0, tail.length, size - tail.length);
    return head.includes('%PDF-') && tail.includes('%%EOF');
  } finally { fs.closeSync(fd); }
}

// Validates an uploaded temp file and moves it into the library. Throws on anything that is not a complete PDF.
function store(f) {
  if (!f.size || !looksLikePdf(f.path, f.size)) throw new Error('यह मान्य PDF फ़ाइल नहीं है (या फ़ाइल अधूरी है)।');
  const file = `doc-${Date.now().toString(36)}-${rand(8)}.pdf`;
  fs.renameSync(f.path, path.join(DIR, file));
  return { file, size: f.size };
}
const remove = (file) => { try { if (file) rm(path.join(DIR, path.basename(file))); } catch (e) { console.error('[documents] delete', e.message); } };

// Readable download name built from the title (Hindi is kept; Express adds an ASCII fallback).
const downloadName = (d) => (String(d.title || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'document-' + d.id) + '.pdf';

function send(res, next, doc, { download = false } = {}) {
  res.attachment(downloadName(doc)); // sets a correctly encoded filename
  if (!download) res.setHeader('Content-Disposition', res.getHeader('Content-Disposition').replace(/^attachment/, 'inline'));
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'");
  res.setHeader('Cache-Control', 'private, no-cache'); // revalidate (ETag -> 304): unpublishing or replacing a PDF takes effect at once
  res.sendFile(path.basename(doc.file), { root: DIR, cacheControl: false }, (e) => {
    if (!e || res.headersSent) return; // sent, or the client went away midway
    ['Content-Disposition', 'Content-Security-Policy', 'Cache-Control', 'Content-Type'].forEach((h) => res.removeHeader(h));
    if (e.code === 'ENOENT' || e.status === 404) { console.error('[documents] missing file', doc.id, doc.file); return next(); }
    next(e);
  });
}

const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

module.exports = { CATEGORIES, MAX_MB, category, upload, store, remove, rm, send, fmtSize };
