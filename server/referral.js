// "Invite a member" links. Every active member has a short code; whoever joins through /r/<code> is linked to
// that member (members.referred_by), who may have been invited by someone else, and so on: a tree.
// Only approved (active) members are counted, so fake applications never raise anyone's number.
const crypto = require('crypto');
const { db } = require('./db');
const cfg = require('./config');

const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0/O, 1/I/L: codes are also read out and typed
const LEN = 7;
const COOKIE = 'bmm_ref', DAYS = 30;

const newCode = () => Array.from({ length: LEN }, () => ABC[crypto.randomInt(ABC.length)]).join('');
/** Accepts a code, or a whole invite link pasted into the box. */
const clean = (v) => { const s = String(v || '').trim().split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop().toUpperCase(); return new RegExp(`^[${ABC}]{${LEN}}$`).test(s) ? s : ''; };

/** The member's code, created the first time it is needed (so members from before this feature get one too). */
function codeOf(id) {
  const have = db.prepare('SELECT ref_code FROM members WHERE id=?').get(id);
  if (!have) throw new Error('Member not found');
  if (have.ref_code) return have.ref_code;
  for (let i = 0; ; i++) {
    const code = newCode();
    try { db.prepare('UPDATE members SET ref_code=? WHERE id=? AND ref_code IS NULL').run(code, id); break; } catch (e) { if (i > 5 || !/UNIQUE/.test(e.message)) throw e; }
  }
  return db.prepare('SELECT ref_code FROM members WHERE id=?').get(id).ref_code;
}
const linkOf = (code) => `${cfg.SITE_URL}/r/${code}`;

/** The inviting member behind a code; only an active member can invite. */
function inviter(v) {
  const code = clean(v);
  return (code && db.prepare(`SELECT id,name,member_no,district,state FROM members WHERE ref_code=? AND status='active'`).get(code)) || null;
}

const TEAM = 'WITH RECURSIVE t(id) AS (SELECT id FROM members WHERE referred_by=? UNION SELECT m.id FROM members m JOIN t ON m.referred_by=t.id)';
/** direct = joined through this member's own link; team = those plus everyone below them. */
function stats(id) {
  const d = db.prepare(`SELECT COALESCE(SUM(status='active'),0) direct, COALESCE(SUM(status='pending'),0) pending FROM members WHERE referred_by=?`).get(id);
  const team = db.prepare(`${TEAM} SELECT COUNT(*) n FROM t JOIN members m ON m.id=t.id WHERE m.status='active' AND m.id<>?`).get(id, id).n;
  return { ...d, team };
}
/** Who invited this member, who invited them, … nearest first. */
const chain = (id) => db.prepare(`WITH RECURSIVE u(id,lvl) AS (SELECT referred_by,1 FROM members WHERE id=? UNION SELECT m.referred_by,u.lvl+1 FROM members m JOIN u ON m.id=u.id WHERE m.referred_by IS NOT NULL AND u.lvl<50)
  SELECT m.id,m.name,m.member_no,u.lvl FROM u JOIN members m ON m.id=u.id ORDER BY u.lvl`).all(id);

/** Set or clear who invited a member. Nobody may end up below themselves. */
function setInviter(id, parentId) {
  if (parentId) {
    if (+parentId === +id) throw new Error('सदस्य स्वयं को नहीं जोड़ सकता।');
    if (db.prepare(`${TEAM} SELECT 1 FROM t WHERE id=?`).get(id, parentId)) throw new Error('यह सदस्य इसी की टीम में है, इसलिए निमंत्रक नहीं बन सकता।');
  }
  db.prepare('UPDATE members SET referred_by=? WHERE id=?').run(parentId || null, id);
}

module.exports = { COOKIE, DAYS, clean, codeOf, linkOf, inviter, stats, chain, setInviter };
