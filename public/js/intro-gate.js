// Runs before first paint on the home page: decides whether the 3D opening plays, so nothing flashes.
// It also guarantees the page is never stuck behind it, even if the 3D code fails or loads slowly.
(() => {
  'use strict';
  const h = document.documentElement, force = /[?&]intro=1\b/.test(location.search), c = navigator.connection || {};
  let switched = false; // same tab, other language than last time
  try { const was = sessionStorage.getItem('bmm_lang'); switched = !!was && was !== h.lang; sessionStorage.setItem('bmm_lang', h.lang); } catch (e) { /* private mode */ }
  if (!force) {
    // plays every time Home is opened (menu, address bar, refresh), but not for the browser's
    // Back button, a language switch, or a link to a section of the page
    const nav = performance.getEntriesByType('navigation')[0];
    if (location.hash || switched || (nav && nav.type === 'back_forward')) return;
    if (c.saveData || /(^|-)2g$/.test(c.effectiveType || '')) return;
    if ((navigator.deviceMemory || 4) < 2) return;
    if (/bot|crawl|spider|slurp|lighthouse|facebookexternalhit|whatsapp|preview/i.test(navigator.userAgent)) return;
  }
  if (!window.WebGLRenderingContext) return;
  h.classList.add('intro-on');
  let revealed = false, ended = false;
  const api = window.bmmIntro = {
    started: false,
    calm: !force && matchMedia('(prefers-reduced-motion: reduce)').matches, // no flying or spinning: the emblem and name just fade in
    reveal() { if (revealed) return; revealed = true; dispatchEvent(new Event('intro:reveal')); },
    end() {
      if (ended) return; ended = true; api.reveal(); h.classList.remove('intro-on');
      const el = document.getElementById('intro'); el && el.remove();
      dispatchEvent(new Event('intro:done'));
    },
  };
  // 3D not running 4.5 s after the HTML arrived -> show the site; and a hard limit for everything
  addEventListener('DOMContentLoaded', () => { setTimeout(() => { if (!api.started) api.end(); }, 4500); setTimeout(api.end, 16000); });
  addEventListener('click', (e) => { if (!api.started && e.target.closest && e.target.closest('.intro-skip')) api.end(); });
})();
