// Notizen pro Webseite (im Fenster der Seitenleiste)
{
  let notes = {}, host = '', timer = 0;
  const drawOthers = () => {
    const keys = Object.keys(notes).filter(h => h !== host).sort();
    $('others').innerHTML = keys.length ? keys.map(h => `<div class="row" data-h="${esc(h)}"><div class="main"><b>${esc(h)}</b><small>${esc(notes[h].slice(0, 140))}</small></div></div>`).join('') : '<div class="empty">Noch keine anderen Notizen.</div>';
  };
  const show = (h, title) => {
    host = h || '';
    $('site').textContent = host || 'Keine Webseite offen';
    $('hint').textContent = host ? (title || '') : 'Öffne eine Webseite, dann kannst du dir hier etwas zu ihr notieren.';
    $('txt').disabled = !host;
    $('txt').value = host ? (notes[host] || '') : '';
    $('saved').textContent = '';
    drawOthers();
  };
  const save = async () => { if (!host) return; const t = $('txt').value; if (t.trim()) notes[host] = t; else delete notes[host]; await lf.call('notes:set', host, t); $('saved').textContent = 'Gespeichert'; drawOthers(); };
  $('txt').addEventListener('input', () => { $('saved').textContent = '…'; clearTimeout(timer); timer = setTimeout(save, 500); });
  $('others').addEventListener('click', e => { const r = e.target.closest('[data-h]'); if (r) { clearTimeout(timer); save(); show(r.dataset.h, 'Notiz einer anderen Seite'); } });
  lf.on(m => { if (m && m.type === 'notes-host' && m.host !== host) { clearTimeout(timer); save(); show(m.host, m.title); } });
  (async () => { notes = (await lf.call('notes:get')) || {}; show(''); lf.call('notes:current'); })();
}
