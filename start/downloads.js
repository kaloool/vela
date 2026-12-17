// Downloads-Seite: Fortschritt live, öffnen, im Ordner zeigen
{
  const size = b => {
    if (!(b > 0)) return '';
    const u = ['B', 'KB', 'MB', 'GB']; let i = 0;
    while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
    return b.toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { maximumFractionDigits: i > 1 ? 1 : 0 }) + ' ' + u[i];
  };
  const STATE = { completed: ['Fertig', 'ok'], cancelled: ['Abgebrochen', 'bad'], interrupted: ['Unterbrochen', 'bad'] };
  const draw = list => {
    if (!list.length) { $('out').innerHTML = '<div class="empty">Noch keine Downloads.</div>'; return; }
    $('out').innerHTML = list.map(d => {
      const ext = (d.name.split('.').pop() || '').slice(0, 4);
      const prog = d.state === 'progressing';
      const pct = d.total > 0 ? Math.round(100 * d.received / d.total) : 0;
      const info = prog ? `${size(d.received)}${d.total > 0 ? ' von ' + size(d.total) + ' · ' + pct + ' %' : ''}` : `${size(d.total || d.received)} · ${new Date(d.t).toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { dateStyle: 'short', timeStyle: 'short' })}`;
      const [label, cls] = STATE[d.state] || ['Lädt …', ''];
      return `<div class="row"><span class="ftype">${esc(ext)}</span><div class="main"><b>${esc(d.name)}</b><small>${esc(info)}</small>${prog ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</div>` +
        `<span class="st ${cls}">${label}</span><div class="acts">` +
        (prog ? `<button class="wbtn" data-act="cancel" data-id="${esc(d.id)}">Abbrechen</button>` : '') +
        (d.state === 'completed' ? `<button class="wbtn pri" data-act="open" data-id="${esc(d.id)}">Öffnen</button><button class="wbtn" data-act="show" data-id="${esc(d.id)}">Im Ordner zeigen</button>` : '') +
        (!prog ? `<button class="mini" data-act="remove" data-id="${esc(d.id)}" title="Aus der Liste entfernen (die Datei bleibt)">${ICON.x}</button>` : '') + '</div></div>';
    }).join('');
  };
  const load = async () => draw((await lf.call('downloads:list')) || []);
  $('out').addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const r = await lf.call('downloads:' + b.dataset.act, b.dataset.id);
    $('msg').textContent = r && r.msg ? r.msg : '';
    if (b.dataset.act === 'remove') load();
  });
  $('clear').onclick = async () => { await lf.call('downloads:clear'); load(); };
  lf.on(m => { if (m && m.type === 'downloads') load(); });
  lf.call('settings:get').then(s => { if (s) $('dir').textContent = s.askDownload ? 'Vela fragt bei jedem Download, wo er gespeichert werden soll.' : 'Downloads landen im Ordner: ' + s.downloadDir; });
  load();
}
