// Lizenzen-Seite: Texte kommen vom kleinen Vela-Server
(async () => {
  const get = async u => { try { const r = await fetch(u); return r.ok ? await r.text() : ''; } catch { return ''; } };
  $('vela').textContent = await get('/lizenz-vela.txt') || '(fehlt)';
  $('drittanbieter').textContent = await get('/lizenzen-drittanbieter.txt') || '(fehlt)';
})();
