// Verlauf-Seite: nach Tagen gruppiert, durchsuchbar
{
  let all = [], timer = 0;
  const dayName = t => {
    const d = new Date(t), now = new Date();
    const key = x => x.getFullYear() + '-' + x.getMonth() + '-' + x.getDate();
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (key(d) === key(now)) return 'Heute';
    if (key(d) === key(y)) return 'Gestern';
    return d.toLocaleDateString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  };
  const draw = () => {
    if (!all.length) { $('out').innerHTML = `<div class="list"><div class="empty">${$('q').value ? 'Nichts gefunden.' : 'Der Verlauf ist leer.'}</div></div>`; return; }
    let html = '', day = '';
    for (const h of all.slice(0, 1000)) {
      const dn = dayName(h.t);
      if (dn !== day) { html += (day ? '</div>' : '') + `<h2>${esc(dn)}</h2><div class="list">`; day = dn; }
      const time = new Date(h.t).toLocaleTimeString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { hour: '2-digit', minute: '2-digit' });
      html += `<div class="row"><span class="time">${time}</span><div class="main"><a href="${esc(h.url)}">${esc(h.title || h.url)}</a><small>${esc(hostOf(h.url))}</small></div><button class="mini" data-t="${h.t}" data-u="${esc(h.url)}" title="Aus dem Verlauf entfernen">${ICON.x}</button></div>`;
    }
    $('out').innerHTML = html + '</div>' + (all.length > 1000 ? '<p class="muted">Es werden die neuesten 1000 Einträge gezeigt. Nutze die Suche für ältere.</p>' : '');
  };
  const load = async () => { all = (await lf.call('history:list', $('q').value)) || []; draw(); };
  $('q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 200); });
  $('out').addEventListener('click', async e => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    await lf.call('history:remove', +b.dataset.t, b.dataset.u);
    b.closest('.row').remove();
    all = all.filter(h => !(h.t === +b.dataset.t && h.url === b.dataset.u));
  });
  $('clear').onclick = () => { $('ask').hidden = false; $('yes').focus(); };
  $('no').onclick = () => { $('ask').hidden = true; };
  $('yes').onclick = async () => { await lf.call('history:clear'); $('ask').hidden = true; $('msg').textContent = 'Verlauf gelöscht.'; load(); };
  load();
}
