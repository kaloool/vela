// Vela-Webseite: Sprache umschalten und den Download-Knopf auf die neueste Version zeigen lassen
(() => {
  const REPO = 'kaloool/vela';
  const $ = id => document.getElementById(id);
  // --- Sprache: Deutsch steht im HTML, Englisch in data-en ---
  const nodes = [...document.querySelectorAll('[data-en]')].map(el => ({ el, de: el.textContent, en: el.dataset.en }));
  const alts = [...document.querySelectorAll('[data-en-alt]')].map(el => ({ el, de: el.alt, en: el.dataset.enAlt }));
  let lang = localStorage.getItem('vela-lang') || (/^de\b/i.test(navigator.language || '') ? 'de' : 'en');
  let meta = { de: '', en: '' };
  const apply = () => {
    document.documentElement.lang = lang;
    nodes.forEach(n => { n.el.textContent = n[lang]; });
    alts.forEach(n => { n.el.alt = n[lang]; });
    if ($('lang')) $('lang').textContent = lang === 'de' ? 'EN' : 'DE';
    if (meta[lang] && $('dlmeta')) $('dlmeta').textContent = meta[lang];
  };
  if ($('lang')) $('lang').onclick = () => { lang = lang === 'de' ? 'en' : 'de'; localStorage.setItem('vela-lang', lang); apply(); };
  apply();
  // --- Neueste Version von GitHub holen (wenn das nicht klappt, führt der Knopf zur Release-Seite) ---
  if (!$('dl') || REPO.startsWith('VELA_')) return;
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`).then(r => r.ok ? r.json() : null).then(rel => {
    const exe = rel && (rel.assets || []).find(a => /\.exe$/i.test(a.name));
    if (!exe) return;
    $('dl').href = exe.browser_download_url;
    const mb = Math.round(exe.size / 1048576), v = String(rel.tag_name || '').replace(/^v/, '');
    meta = { de: `Version ${v} · ${mb} MB · Windows 10 und 11 (64-Bit)`, en: `Version ${v} · ${mb} MB · Windows 10 and 11 (64-bit)` };
    apply();
  }).catch(() => {});
})();
