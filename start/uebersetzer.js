// Übersetzer für Vela-Seiten: tauscht deutsche Texte beim Anzeigen gegen die gewählte Sprache.
// Wörterbuch: start/sprache-en.json. Platzhalter {0}, {1} … stehen für wechselnde Teile (Namen, Zahlen).
(function () {
  const D = window.__velaI18n || (window.lf && window.lf.i18n);
  if (!D || typeof D !== 'object') return;
  document.documentElement.lang = 'en';
  const exact = new Map(), pats = [];
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [k, v] of Object.entries(D)) {
    if (typeof v !== 'string') continue;
    if (/\{\d\}/.test(k)) {
      const order = [];
      const src = k.split(/(\{\d\})/).map(p => /^\{\d\}$/.test(p) ? (order.push(+p[1]), '([\\s\\S]+?)') : reEsc(p)).join('');
      pats.push([new RegExp('^' + src + '$'), order, v]);
    } else exact.set(k, v);
  }
  const one = (t, depth = 0) => {
    const r = exact.get(t);
    if (r != null) return r;
    for (const [re, order, v] of pats) {
      const m = re.exec(t);
      if (m) return v.replace(/\{(\d)\}/g, (_, i) => { const x = m[order.indexOf(+i) + 1] || ''; return depth < 2 ? (one(x, depth + 1) ?? x) : x; });
    }
    return null;
  };
  const tr = s => {
    const t = s.trim(); if (!t || !/[A-Za-zÄÖÜäöüß]/.test(t)) return s;
    const r = one(t);
    return r == null || r === t ? s : s.replace(t, r);
  };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE']);
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const skip = el => !el || SKIP.has(el.tagName) || el.isContentEditable || (el.closest && el.closest('[translate="no"]'));
  const doText = n => { if (!skip(n.parentElement)) { const x = tr(n.data); if (x !== n.data) n.data = x; } };
  const doEl = el => {
    if (!el || (el.tagName !== 'TEXTAREA' && skip(el))) return; // Textfelder: Inhalt nie, Hinweistext schon
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const x = tr(v); if (x !== v) el.setAttribute(a, x); } }
    if (el.tagName === 'INPUT' && /^(button|submit)$/i.test(el.type) && el.value) { const x = tr(el.value); if (x !== el.value) el.value = x; }
  };
  const walk = root => {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    doEl(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? doText(n) : doEl(n);
  };
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doEl(m.target);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  walk(document.documentElement);
  window.velaT = s => (one(String(s)) ?? String(s)); // für Texte, die Skripte selbst brauchen (z. B. confirm)
})();
