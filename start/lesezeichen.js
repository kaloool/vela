// Lesezeichen-Seite
{
  let all = [], editing = '';
  const msg = t => { $('msg').textContent = t || ''; };
  const draw = () => {
    const q = $('q').value.trim().toLowerCase();
    const list = all.filter(b => !q || b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q) || (b.folder || '').toLowerCase().includes(q));
    const folders = [...new Set(all.map(b => b.folder || 'Lesezeichen'))].sort((a, b) => a.localeCompare(b, 'de'));
    $('folders').innerHTML = folders.map(f => `<option value="${esc(f)}">`).join('');
    if (!all.length) { $('out').innerHTML = '<div class="list"><div class="empty">Noch keine Lesezeichen gespeichert.</div></div>'; return; }
    if (!list.length) { $('out').innerHTML = '<div class="list"><div class="empty">Nichts gefunden.</div></div>'; return; }
    $('out').innerHTML = folders.map(f => {
      const rows = list.filter(b => (b.folder || 'Lesezeichen') === f).sort((a, b) => b.added - a.added);
      if (!rows.length) return '';
      return `<h2>${esc(f)} · ${rows.length}</h2><div class="list">` + rows.map(b => editing === b.id
        ? `<div class="row"><form class="edit" data-form="${esc(b.id)}"><input type="text" name="title" value="${esc(b.title)}" aria-label="Name" maxlength="200"><input type="text" name="folder" value="${esc(b.folder || 'Lesezeichen')}" list="folders" aria-label="Ordner" maxlength="60"><button class="wbtn pri">Speichern</button><button type="button" class="wbtn" data-cancel>Abbrechen</button></form></div>`
        : `<div class="row">${b.favicon ? `<img class="fav" src="${esc(b.favicon)}" alt="">` : '<span class="fav"></span>'}<div class="main"><a href="${esc(b.url)}">${esc(b.title)}</a><small>${esc(b.url)}</small></div>` +
          `<button class="mini" data-start="${esc(b.id)}" title="Als Karte auf die Startseite">${ICON.home}</button><button class="mini" data-edit="${esc(b.id)}" title="Umbenennen / Ordner ändern">${ICON.edit}</button><button class="mini" data-del="${esc(b.id)}" title="Lesezeichen löschen">${ICON.trash}</button></div>`
      ).join('') + '</div>';
    }).join('');
    const fm = $('out').querySelector('[data-form] input');
    if (fm) { fm.focus(); fm.select(); }
  };
  const load = async () => { all = (await lf.call('bookmarks:list')) || []; draw(); };
  $('q').addEventListener('input', draw);
  $('out').addEventListener('click', async e => {
    const s = e.target.closest('[data-start]'), ed = e.target.closest('[data-edit]'), d = e.target.closest('[data-del]');
    if (s) { const r = await lf.call('bookmarks:toStart', s.dataset.start); msg(r && r.msg); }
    else if (ed) { editing = ed.dataset.edit; draw(); }
    else if (d) { const b = all.find(x => x.id === d.dataset.del); await lf.call('bookmarks:remove', d.dataset.del); msg(b ? `„${b.title}“ gelöscht.` : ''); load(); }
    else if (e.target.closest('[data-cancel]')) { editing = ''; draw(); }
  });
  $('out').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target.closest('[data-form]');
    await lf.call('bookmarks:update', f.dataset.form, { title: f.elements.namedItem('title').value, folder: f.elements.namedItem('folder').value });
    editing = ''; msg('Gespeichert.'); load();
  });
  $('out').addEventListener('keydown', e => { if (e.key === 'Escape' && editing) { editing = ''; draw(); } });
  $('out').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.replaceWith(Object.assign(document.createElement('span'), { className: 'fav' })); }, true);
  lf.on(m => { if (m && m.type === 'bookmarks' && !editing) load(); });
  load();
}
