// Oberfläche: Tab-Leiste, Adressleiste und Seitenleiste
{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const logo = '<svg class="logo" viewBox="0 0 24 24" style="stroke:none"><defs><linearGradient id="vg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d8bff"/><stop offset="1" stop-color="#a06cf6"/></linearGradient></defs><path d="M13 2.5c3.6 4.4 5.6 9.3 6 15.5h-6z" fill="url(#vg)"/><path d="M11 6c-2.3 3.6-3.8 7.6-4.5 12H11z" fill="url(#vg)" opacity=".7"/><path d="M3.5 19.5h17l-2.2 2.5H5.7z" fill="url(#vg)"/></svg>';
  const closeIc = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const plusIc = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  const sndIc = '<svg class="snd" viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9.5a3.5 3.5 0 0 1 0 5"/></svg>';
  const spk = n => `<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/>${n < 0 ? '<path d="M17 9l5 6M22 9l-5 6"/>' : (n > 0 ? '<path d="M16.5 9.5a3.5 3.5 0 0 1 0 5"/>' : '') + (n > 1 ? '<path d="M19 7a7 7 0 0 1 0 10"/>' : '')}</svg>`;
  const reloadIc = $('reload').innerHTML;
  const PAGE_OF = { 'vela://lesezeichen': 'lesezeichen', 'vela://verlauf': 'verlauf', 'vela://downloads': 'downloads', 'vela://einstellungen': 'einstellungen' };
  let st = null, typing = false, dragVol = false, drag = null, findTimer = 0;

  const render = () => {
    if (!st) return;
    document.documentElement.style.setProperty('--neon', st.accent);
    document.documentElement.classList.toggle('priv', !!st.priv);
    $('privb').hidden = !st.priv;
    if (!drag) $('tabs').innerHTML = logo + st.tabs.map((t, i) =>
      `<div class="tab${i === st.active ? ' on' : ''}${t.loading ? ' load' : ''}" data-i="${i}" title="${esc(t.title)}" tabindex="0">` +
      (t.favicon && !t.loading ? `<img src="${esc(t.favicon)}" alt="">` : '<i></i>') +
      `<span class="t" translate="no">${esc(t.title)}</span>${t.audible ? sndIc : ''}<button class="x" data-close="${i}" title="Tab schließen (Strg+W)">${closeIc}</button></div>`
    ).join('') + `<button class="plus" id="plus" title="Neuer Tab (Strg+T)">${plusIc}</button>`;
    if (!typing) $('url').value = st.url === 'vela://start' ? '' : st.url;
    $('url').placeholder = 'Suchen oder Adresse eingeben';
    $('lock').classList.toggle('no', !st.secure);
    $('back').disabled = !st.canBack;
    $('fwd').disabled = !st.canFwd;
    $('star').classList.toggle('on', st.bookmarked);
    $('star').style.visibility = st.intern ? 'hidden' : '';
    $('star').title = st.bookmarked ? 'Lesezeichen entfernen (Strg+D)' : 'Lesezeichen setzen (Strg+D)';
    const loading = st.tabs[st.active] && st.tabs[st.active].loading;
    $('reload').innerHTML = loading ? closeIc : reloadIc;
    $('reload').title = loading ? 'Laden abbrechen' : 'Neu laden (F5)';
    $('ram').textContent = st.ram ? (st.ram / 1048576).toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' GB' : '–';
    $('shield').classList.toggle('off', !st.adblock);
    $('blocked').textContent = st.adblock ? st.blocked.toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE')) : 'aus';
    // Seitenleiste
    const page = PAGE_OF[st.url] || '';
    for (const b of document.querySelectorAll('[data-page]')) b.classList.toggle('on', b.dataset.page === page);
    for (const b of document.querySelectorAll('[data-panel]')) b.classList.toggle('on', b.dataset.panel === st.panel);
    $('dl').classList.toggle('on', st.downloads >= 0);
    $('dl').style.setProperty('--p', Math.max(3, st.downloads));
    const m = st.music;
    $('volbox').classList.toggle('on', m.loaded);
    const v = Math.round(m.volume * 100);
    if (!dragVol) $('vol').value = m.muted ? 0 : v;
    $('volv').textContent = m.muted ? 'stumm' : v + ' %';
    $('mute').innerHTML = spk(m.muted || v === 0 ? -1 : v < 50 ? 1 : 2);
    $('mute').classList.toggle('on', m.muted);
    $('mute').title = m.muted ? 'Ton an' : 'Stumm schalten';
    // Suchleiste
    const f = st.find;
    $('findbar').hidden = !f.open;
    const none = f.open && !!f.text && f.matches === 0;
    $('findn').textContent = !f.text ? '' : f.matches ? `${f.ordinal} ${document.documentElement.lang === 'en' ? 'of' : 'von'} ${f.matches}` : 'Keine Treffer';
    $('findn').classList.toggle('none', none);
    $('findq').classList.toggle('none', none);
    // Frage-Leiste (Kamera erlauben? Popup blockiert …)
    document.documentElement.style.setProperty('--findh', f.open ? '40px' : '0px');
    const q = st.prompt;
    $('askbar').hidden = !q;
    if (q && $('askbar').dataset.id !== String(q.id)) {
      $('askbar').dataset.id = q.id;
      $('asktext').textContent = q.text; $('asktext').title = q.text;
      $('askbtns').innerHTML = q.buttons.map((b, i) => `<button type="button" data-c="${i}"${i === 0 ? ' class="pri"' : ''}>${esc(b)}</button>`).join('');
    }
    if (!q) $('askbar').dataset.id = '';
    // Update-Hinweis
    $('menu').classList.toggle('upd', !!st.update);
    $('menu').title = st.update ? 'Menü – Sicherheits-Update verfügbar!' : 'Menü';
  };

  lf.onState(s => { st = s; render(); });
  lf.onFocusUrl(() => { $('url').focus(); $('url').select(); });
  lf.onFocusFind(() => { $('findq').focus(); $('findq').select(); });

  $('tabs').addEventListener('click', e => {
    const c = e.target.closest('[data-close]');
    if (c) { e.stopPropagation(); return lf.send('close-tab', c.dataset.close); }
    if (e.target.closest('#plus')) return lf.send('new-tab');
  });

  // Tabs ziehen: zur Seite = neu sortieren, nach unten/oben aus der Leiste = eigenes Fenster
  // (oder über der Tab-Leiste eines anderen Vela-Fensters loslassen = dorthin verschieben)
  const tabEls = () => [...$('tabs').querySelectorAll('.tab')];
  $('tabs').addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.target.closest('[data-close]')) return;
    const t = e.target.closest('[data-i]'); if (!t) return;
    const i = +t.dataset.i;
    tabEls().forEach(x => x.classList.toggle('on', x === t));
    if (st && i !== st.active) lf.send('switch-tab', i);
    const r = t.getBoundingClientRect();
    drag = { i, el: t, x0: e.clientX, y0: e.clientY, moved: false, out: false, to: i, w: r.width,
      centers: tabEls().map(x => { const b = x.getBoundingClientRect(); return b.left + b.width / 2; }) };
    t.setPointerCapture(e.pointerId);
  });
  $('tabs').addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) { drag.moved = true; drag.el.classList.add('drag'); $('tabs').classList.add('dragging'); }
    drag.out = e.clientY < -30 || e.clientY > 95 || e.clientX < -30 || e.clientX > innerWidth + 30;
    drag.el.classList.toggle('out', drag.out);
    const strip = $('tabs').getBoundingClientRect();
    const left0 = drag.centers[drag.i] - drag.w / 2;
    const mx = Math.max(strip.left + 30 - left0, Math.min(strip.right - 40 - drag.w - left0, dx));
    drag.el.style.transform = `translateX(${mx}px)`;
    const c = drag.centers[drag.i] + mx;
    let to = 0;
    drag.centers.forEach((cx, j) => { if (j !== drag.i && cx < c) to++; });
    drag.to = drag.out ? drag.i : to;
    tabEls().forEach((el, j) => {
      if (j === drag.i) return;
      let s = 0;
      if (!drag.out && j > drag.i && j <= drag.to) s = -(drag.w + 2);
      if (!drag.out && j < drag.i && j >= drag.to) s = drag.w + 2;
      el.style.transform = s ? `translateX(${s}px)` : '';
    });
  });
  const endDrag = cancel => {
    if (!drag) return;
    const d = drag; drag = null;
    $('tabs').classList.remove('dragging');
    if (!cancel && d.moved) {
      if (d.out) lf.send('tab-out', d.i);
      else if (d.to !== d.i) lf.send('move-tab', [d.i, d.to]);
    }
    render();
  };
  $('tabs').addEventListener('pointerup', () => endDrag(false));
  $('tabs').addEventListener('pointercancel', () => endDrag(true));
  $('tabs').addEventListener('lostpointercapture', () => endDrag(false));
  $('tabs').addEventListener('auxclick', e => { const t = e.target.closest('[data-i]'); if (t && e.button === 1) lf.send('close-tab', t.dataset.i); });
  $('tabs').addEventListener('keydown', e => { const t = e.target.closest('[data-i]'); if (t && (e.key === 'Enter' || e.key === ' ')) lf.send('switch-tab', t.dataset.i); });
  $('tabs').addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.replaceWith(document.createElement('i')); }, true);
  $('tabs').addEventListener('dblclick', e => { if (!e.target.closest('[data-i]') && !e.target.closest('#plus')) lf.send('new-tab'); });

  $('back').onclick = () => lf.send('back');
  $('fwd').onclick = () => lf.send('forward');
  $('reload').onclick = () => lf.send('reload');
  $('home').onclick = () => lf.send('home');
  $('star').onclick = () => lf.send('bookmark');
  $('menu').onclick = () => { const r = $('menu').getBoundingClientRect(); lf.send('menu', r.right - 260); };
  $('shield').onclick = () => lf.send('page', 'einstellungen');
  // ---- Adressleiste mit Vorschlägen ----
  const IC = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/></svg>',
    go: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    history: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
    tab: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/></svg>'
  };
  let sug = [], sel = -1, sugSeq = 0, typed = '', sugTimer = 0;
  const hl = (text, q) => { // Treffer hervorheben
    const t = esc(text); const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 1).map(w => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return words.length ? t.replace(new RegExp('(' + words.join('|') + ')', 'gi'), '<mark>$1</mark>') : t;
  };
  const sugShow = on => {
    const was = !$('sug').hidden;
    if (on === was) return;
    document.documentElement.classList.toggle('ov', on);
    $('sug').hidden = !on;
    lf.send('suggest-open', on);
  };
  const sugDraw = () => {
    if (!sug.length || !typing) { sugShow(false); return; }
    const r = $('f').getBoundingClientRect();
    Object.assign($('sug').style, { left: r.left + 'px', top: (r.bottom + 6) + 'px', width: r.width + 'px' });
    $('sug').innerHTML = sug.map((x, i) => {
      const badge = x.type === 'tab' ? '<span class="sb">Zu Tab wechseln</span>' : '';
      const main = x.type === 'search' ? `${esc(x.title)}` : hl(x.title || x.url, typed);
      const sub = x.type === 'search' ? `– mit ${esc(x.engine)} suchen` : x.type === 'go' ? '– Seite öffnen' : hl(x.url, typed);
      return `<div class="sg${i === sel ? ' on' : ''}" role="option" aria-selected="${i === sel}" data-s="${i}">${IC[x.type] || IC.go}<span class="st"${x.type === 'search' || x.type === 'go' ? '' : ' translate="no"'}>${main}</span><span class="su"${x.type === 'search' || x.type === 'go' ? '' : ' translate="no"'}>${sub}</span>${badge}</div>`;
    }).join('');
    sugShow(true);
  };
  const sugLoad = async () => {
    const q = $('url').value, my = ++sugSeq;
    typed = q;
    if (!q.trim()) { sug = []; sel = -1; sugDraw(); return; }
    const list = await lf.suggest(q);
    if (my !== sugSeq || !typing) return;
    sug = Array.isArray(list) ? list : []; sel = sug.length ? 0 : -1;
    sugDraw();
  };
  const sugPick = i => {
    const x = sug[i]; if (!x) return;
    typing = false; sug = []; sugShow(false); $('url').blur();
    if (x.type === 'tab') lf.send('switch-to', x.id);
    else lf.send('go', x.type === 'search' || x.type === 'go' ? typed : x.url);
  };
  $('url').addEventListener('focus', () => { typing = true; setTimeout(() => $('url').select(), 0); });
  $('url').addEventListener('blur', () => { typing = false; sug = []; sugShow(false); render(); });
  $('url').addEventListener('input', () => { clearTimeout(sugTimer); sugTimer = setTimeout(sugLoad, 40); });
  $('url').addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('sug').hidden) { sug = []; sugShow(false); } else $('url').blur(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && sug.length) {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : sug.length - 1)) % sug.length;
      const x = sug[sel];
      $('url').value = x.type === 'search' || x.type === 'go' ? typed : x.url;
      sugDraw();
    }
  });
  $('sug').addEventListener('mousedown', e => { e.preventDefault(); const r = e.target.closest('[data-s]'); if (r) sugPick(+r.dataset.s); });
  $('sug').addEventListener('mousemove', e => { const r = e.target.closest('[data-s]'); if (r && +r.dataset.s !== sel) { sel = +r.dataset.s; sugDraw(); } });
  document.addEventListener('mousedown', e => { if (!$('sug').hidden && !e.target.closest('#sug') && !e.target.closest('#f')) $('url').blur(); });
  window.addEventListener('resize', () => { if (!$('sug').hidden) sugDraw(); });
  $('f').addEventListener('submit', e => {
    e.preventDefault();
    if (sug.length && sel > 0) return sugPick(sel);
    const v = $('url').value; typing = false; sug = []; sugShow(false); $('url').blur(); lf.send('go', v);
  });

  document.querySelector('.side').addEventListener('click', e => {
    const p = e.target.closest('[data-page]'), a = e.target.closest('[data-panel]');
    if (p) lf.send('page', p.dataset.page);
    else if (a) lf.send('panel', a.dataset.panel);
  });
  $('mute').onclick = () => lf.send('mute');
  $('vol').addEventListener('input', () => { dragVol = true; $('volv').textContent = $('vol').value + ' %'; lf.send('volume', $('vol').value / 100); });
  $('vol').addEventListener('change', () => { dragVol = false; });
  $('volbox').addEventListener('wheel', e => { e.preventDefault(); const v = Math.min(100, Math.max(0, +$('vol').value + (e.deltaY < 0 ? 5 : -5))); $('vol').value = v; lf.send('volume', v / 100); }, { passive: false });

  // Suchen auf der Seite
  $('findq').addEventListener('input', () => { clearTimeout(findTimer); findTimer = setTimeout(() => lf.send('find', $('findq').value), 120); });
  $('findq').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); lf.send('find-close'); }
    else if (e.key === 'Enter') { e.preventDefault(); clearTimeout(findTimer); if (st && st.find.text !== $('findq').value) lf.send('find', $('findq').value); else lf.send('find-next', e.shiftKey ? -1 : 1); }
  });
  $('findnext').onclick = () => lf.send('find-next', 1);
  $('findprev').onclick = () => lf.send('find-next', -1);
  $('findx').onclick = () => lf.send('find-close');
  // Frage-Leiste beantworten
  $('askbtns').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b && st && st.prompt) lf.send('prompt', { id: st.prompt.id, c: +b.dataset.c }); });
}
