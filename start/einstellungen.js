// Einstellungen-Seite
{
  let s = null;
  const draw = () => {
    if (!s) return;
    $('accents').innerHTML = s.accents.map(c => `<button style="--c:${c}" data-accent="${c}" aria-pressed="${c === s.accent}" aria-label="Akzentfarbe ${c}"></button>`).join('');
    $('search').value = s.search;
    for (const b of document.querySelectorAll('[data-key]')) b.setAttribute('aria-checked', !!s[b.dataset.key]);
    $('blocked').textContent = s.blocked.toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'));
    $('dldir').textContent = 'Sonst landen Downloads in: ' + s.downloadDir;
    $('ver').textContent = s.versions.vela;
    if (s.homepage) { $('home').href = s.homepage; $('home').hidden = false; }
    for (const b of document.querySelectorAll('[data-theme]')) b.setAttribute('aria-pressed', b.dataset.theme === s.theme);
    for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === (s.lang || 'auto'));
    $('eng').textContent = `Motor: Chromium ${s.versions.chromium} · Electron ${s.versions.electron}`;
    $('pwm').innerHTML = s.pwManagers.map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
    $('pwm').value = s.pwManager;
    drawUpdate(s.update);
  };
  const drawUpdate = u => {
    const v = s.versions;
    const parts = (...p) => p.filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(' · ');
    const when = u && u.checked ? new Date(u.checked).toLocaleTimeString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE'), { hour: '2-digit', minute: '2-digit' }) : '';
    const engine = `Chromium ${v.chromium}`;
    $('updrun').hidden = true;
    if (s.release) { // veröffentlichte Version: Updates kommen fertig von GitHub
      const st = u && u.state;
      if (st === 'ready') { $('updt').innerHTML = '<span style="color:#2f9e72">Update bereit!</span>'; $('upds').innerHTML = parts(`Vela ${v.vela} → ${u.latest}`, 'Wird beim nächsten Start installiert'); $('updrun').hidden = false; $('updrun').textContent = 'Jetzt neu starten'; }
      else if (st === 'downloading') { $('updt').textContent = 'Neue Version wird geladen …'; $('upds').innerHTML = parts(`Vela ${u.latest}`, `${u.pct || 0} %`); }
      else if (st === 'error') { $('updt').textContent = 'Prüfen hat nicht geklappt'; $('upds').innerHTML = parts(u.error, `Vela ${v.vela}`, engine); }
      else if (st === 'current') { $('updt').textContent = 'Alles aktuell ✓'; $('upds').innerHTML = parts(`Vela ${v.vela}`, engine, when && `geprüft um ${when} Uhr`); }
      else { $('updt').textContent = 'Wird geprüft …'; $('upds').innerHTML = parts(`Vela ${v.vela}`, engine); }
      return;
    }
    if (!u) { $('updt').textContent = 'Wird geprüft …'; $('upds').innerHTML = parts(engine, `Electron ${v.electron}`); return; }
    if (u.latest) {
      $('updt').innerHTML = '<span style="color:#2f9e72">Sicherheits-Update verfügbar!</span>';
      $('upds').innerHTML = parts(`Electron ${u.current} → ${u.latest}`, 'Vela schließt sich dafür kurz, baut sich neu und startet von selbst wieder.', s.canUpdate ? '' : 'Der Ordner Desktop\\Vela fehlt – Update nicht möglich.');
      $('updrun').hidden = !s.canUpdate; $('updrun').textContent = 'Jetzt aktualisieren';
    } else {
      $('updt').textContent = u.error ? 'Prüfen hat nicht geklappt' : 'Alles aktuell ✓';
      $('upds').innerHTML = parts(u.error, engine, `Electron ${u.current}`, when && `geprüft um ${when} Uhr`, u.newMajor && `Neue große Version ${u.newMajor} erschienen – die braucht erst einen Test, bevor sie eingebaut wird.`);
    }
  };
  const load = async () => { s = await lf.call('settings:get'); draw(); };
  const set = async (key, val) => { await lf.call('settings:set', key, val); await load(); };
  $('accents').addEventListener('click', e => { const b = e.target.closest('[data-accent]'); if (b) set('accent', b.dataset.accent); });
  $('search').addEventListener('change', () => set('search', $('search').value));
  for (const b of document.querySelectorAll('[data-key]')) b.addEventListener('click', () => set(b.dataset.key, b.getAttribute('aria-checked') !== 'true'));
  $('lang').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) set('lang', b.dataset.lang); });
  $('theme').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) set('theme', b.dataset.theme); });
  $('pwm').addEventListener('change', () => set('pwManager', $('pwm').value));
  $('pwopen').onclick = () => lf.call('panel:open', 'pw');
  $('updcheck').onclick = async () => { $('updmsg').textContent = 'Prüfe …'; const u = await lf.call('update:check'); if (s) { s.update = u; drawUpdate(u); } $('updmsg').textContent = ''; };
  $('updrun').onclick = async () => { const r = await lf.call('update:run'); $('updmsg').textContent = r && r.msg || ''; };
  lf.on(m => { if (m && m.type === 'update') load(); });
  $('wipe').onclick = () => { $('ask').hidden = false; $('yes').focus(); };
  $('no').onclick = () => { $('ask').hidden = true; };
  $('yes').onclick = async () => { $('ask').hidden = true; $('msg').textContent = 'Wird gelöscht …'; await lf.call('data:clearBrowsing'); $('msg').textContent = 'Cookies und Zwischenspeicher gelöscht.'; };
  setInterval(async () => { const n = await lf.call('settings:get'); if (n) $('blocked').textContent = n.blocked.toLocaleString((document.documentElement.lang === 'en' ? 'en-GB' : 'de-DE')); }, 3000);
  load();
  // Website-Berechtigungen
  const PN = { camera: 'Kamera', microphone: 'Mikrofon', geolocation: 'Standort', notifications: 'Benachrichtigungen', 'clipboard-read': 'Zwischenablage', midi: 'MIDI', popups: 'Popups' };
  const drawPerms = p => {
    const hosts = Object.keys(p || {}).sort();
    $('perms').innerHTML = hosts.length ? hosts.map(h => `<div class="perm"><b title="${esc(h)}">${esc(h)}</b><span class="tags">` +
      Object.entries(p[h]).map(([k, v]) => `<span class="tag ${v ? 'ok' : 'no'}">${esc(PN[k] || k)}: ${v ? 'erlaubt' : 'blockiert'}<button type="button" data-h="${esc(h)}" data-k="${esc(k)}" aria-label="${esc(PN[k] || k)} für ${esc(h)} vergessen" title="Vergessen (Vela fragt dann wieder)">×</button></span>`).join('') +
      '</span></div>').join('') : '<div class="empty" style="padding:18px">Noch keine Seite hat etwas gefragt.</div>';
  };
  const loadPerms = async () => drawPerms(await lf.call('perms:list'));
  $('perms').addEventListener('click', async e => { const b = e.target.closest('[data-h]'); if (b) drawPerms(await lf.call('perms:remove', b.dataset.h, b.dataset.k)); });
  lf.on(m => { if (m && m.type === 'perms') loadPerms(); });
  loadPerms();
}
