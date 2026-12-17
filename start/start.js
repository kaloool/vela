// Vela-Startseite: Karten „Meine Seiten“ und bewegter Hintergrund
(async () => {
  const $ = id => document.getElementById(id);
  const api = window.startseite; // nur vorhanden, wenn die Seite in Vela läuft
  const OLD_COLS = ['#ff2a4d', '#22d3ee', '#39ff88', '#ff8a1f', '#b066ff', '#ffd23f']; // Farben aus der Gaming-Zeit
  const COLS = ['#e0567f', '#5b7cfa', '#2f9e72', '#e8833a', '#8b6cf6', '#d4a020'];
  const newCol = c => COLS.includes(c) ? c : OLD_COLS.includes(c) ? COLS[OLD_COLS.indexOf(c)] : COLS[1];
  const PER = 10, MAX = 60;
  // Standard-Karten für neue Nutzer (neutral, je nach Sprache)
  const EN = document.documentElement.lang === 'en';
  const DEF = [['YouTube', 'https://www.youtube.com/', COLS[0]], ['Wikipedia', EN ? 'https://en.wikipedia.org/' : 'https://de.wikipedia.org/', COLS[2]], [EN ? 'News' : 'Nachrichten', EN ? 'https://www.bbc.com/news' : 'https://www.tagesschau.de/', COLS[1]], [EN ? 'Weather' : 'Wetter', EN ? 'https://weather.com/' : 'https://www.dwd.de/', COLS[5]], ['Reddit', 'https://www.reddit.com/', COLS[3]], ['Twitch', 'https://www.twitch.tv/', COLS[4]], ['Steam', 'https://store.steampowered.com/', COLS[1]], ['Discord', 'https://discord.com/app', COLS[4]], ['GitHub', 'https://github.com/', COLS[2]]].map(([n, u, c]) => ({ n, u, c, img: '' }));

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const okUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
  const okImg = s => typeof s === 'string' && s.length < 600000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const toUrl = t => {
    t = t.trim();
    if (/^https?:\/\//i.test(t)) return t;
    if (!/\s/.test(t) && /^[^/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(t)) return 'https://' + t;
    return 'https://duckduckgo.com/?q=' + encodeURIComponent(t);
  };

  // ---------- Daten laden ----------
  let loaded = null;
  try { loaded = api ? await api.load() : null; } catch { loaded = null; }
  const d = (loaded && loaded.data) || {};
  if (loaded && loaded.accent) document.documentElement.style.setProperty('--wn', loaded.accent);
  const thumbs = (loaded && loaded.thumbs) || {};
  let tiles = Array.isArray(d.tiles)
    ? d.tiles.filter(t => t && typeof t.n === 'string' && okUrl(t.u)).slice(0, MAX).map(t => ({ n: t.n.slice(0, 24), u: okUrl(t.u), c: newCol(t.c), img: okImg(t.img) }))
    : DEF.map(t => ({ ...t }));
  let bg = ['grid', 'yt', 'video', 'glow'].includes(d.bg) ? d.bg : 'glow';
  let ytid = /^[A-Za-z0-9_-]{11}$/.test(d.yt || '') ? d.yt : '';
  let hasVideo = !!(loaded && loaded.hasVideo);
  const save = async () => { if (!api) return true; try { return await api.save({ tiles, bg, yt: ytid }); } catch { return false; } };

  // ---------- Suche ----------
  $('sf').addEventListener('submit', e => { e.preventDefault(); const v = $('q').value.trim(); if (v) location.href = toUrl(v); });
  $('q').focus();

  // ---------- Hintergrund ----------
  const bgc = $('bgc'), bgv = $('bgv'), bgy = $('bgy'), bgb = $('bgb'), bgpop = $('bgpop');
  const ctx = bgc.getContext('2d');
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let drawn = false;
  const ytId = s => {
    s = s.trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return ''; }
    const h = u.hostname.replace(/^(www|m|music)\./, '');
    let id = '';
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com') { id = u.searchParams.get('v') || ''; const m = u.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/); if (m) id = m[2]; }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
  };
  const YT = 'https://www.youtube-nocookie.com';
  const ytSrc = id => `${YT}/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&disablekb=1&fs=0&iv_load_policy=3&rel=0&playsinline=1&cc_load_policy=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
  const note = m => { $('bgnote').textContent = m; $('bgnote').hidden = !m; };
  // Der YouTube-Player meldet Fehler per Nachricht, z. B. wenn ein Video nicht auf anderen Seiten laufen darf.
  addEventListener('message', e => {
    if (e.origin !== YT) return;
    let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
    if (m && m.event === 'onError') {
      const why = [101, 150, 153].includes(+m.info) ? 'Dieses YouTube-Video erlaubt keine Wiedergabe auf anderen Seiten (oft bei Musikvideos von Plattenfirmen).' : 'Dieses YouTube-Video kann nicht abgespielt werden.';
      note(why + ' Nimm unter „Hintergrund“ ein anderes Video, z. B. ein Natur-, Reise- oder Lo-Fi-Video.');
      $('ytmsg').textContent = why;
    }
    if (m && (m.event === 'onReady' || m.event === 'initialDelivery')) {
      if (m.event === 'onReady') note('');
      // Sicherheitshalber: stumm schalten und abspielen
      const f = bgy.querySelector('iframe');
      const cmd = (func, args = []) => f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), YT);
      if (f) { cmd('mute'); cmd('playVideo'); cmd('unloadModule', ['captions']); cmd('unloadModule', ['cc']); } // ohne Ton, ohne Untertitel
    }
    if (m && m.event === 'infoDelivery' && m.info && typeof m.info.playerState === 'number') console.log('yt-status', m.info.playerState); // 1 = läuft
  });

  const apply = () => {
    if (bg === 'video' && !hasVideo) bg = 'glow';
    if (bg === 'yt' && !ytid) bg = 'glow';
    document.body.dataset.bg = bg;
    for (const r of document.querySelectorAll('input[name=bg]')) r.checked = r.value === bg;
    // YouTube nur laden, wenn es gewählt ist (spart Leistung)
    const want = bg === 'yt' ? ytSrc(ytid) : '';
    const fr = bgy.querySelector('iframe');
    if (!want && fr) fr.remove();
    if (!want) note('');
    if (want && (!fr || fr.src !== want)) {
      bgy.innerHTML = `<iframe src="${esc(want)}" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" title="YouTube-Hintergrund" tabindex="-1"></iframe>`;
      const f = bgy.querySelector('iframe');
      f.addEventListener('load', () => f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT));
    }
    if (bg === 'video') { if (!bgv.src) bgv.src = '/hintergrund-video?' + Date.now(); bgv.play().catch(() => {}); } else bgv.pause();
    drawn = false;
  };
  const choose = v => { bg = v; apply(); save(); };

  bgb.addEventListener('click', () => { bgpop.hidden = !bgpop.hidden; bgb.setAttribute('aria-expanded', !bgpop.hidden); });
  document.addEventListener('click', e => { if (!bgpop.hidden && !e.target.closest('.bgbar')) { bgpop.hidden = true; bgb.setAttribute('aria-expanded', 'false'); } });
  bgpop.addEventListener('keydown', e => { if (e.key === 'Escape') { bgpop.hidden = true; bgb.focus(); } });
  bgpop.addEventListener('change', e => {
    if (e.target.name !== 'bg') return;
    if (e.target.value === 'video' && !hasVideo) { e.target.checked = false; apply(); $('bgfile').click(); return; }
    if (e.target.value === 'yt' && !ytid) { e.target.checked = false; apply(); $('ytmsg').textContent = 'Füge zuerst einen YouTube-Link ein.'; $('ytin').focus(); return; }
    choose(e.target.value);
  });
  const takeYt = () => {
    const id = ytId($('ytin').value);
    if (!id) { $('ytmsg').textContent = 'Das ist kein YouTube-Link. Beispiel: youtube.com/watch?v=…'; $('ytin').focus(); return; }
    ytid = id; $('ytin').value = '';
    $('ytmsg').textContent = 'Läuft jetzt im Hintergrund, nur das Bild, ohne Ton. Manche Videos erlauben das nicht, dann zeigt YouTube einen Hinweis.';
    choose('yt');
  };
  $('ytok').addEventListener('click', takeYt);
  $('ytin').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); takeYt(); } });
  $('bgfile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !api) return;
    $('bgmsg').textContent = 'Video wird übernommen …';
    const r = await api.video(f).catch(() => ({ ok: false, msg: 'Das hat nicht geklappt.' }));
    if (!r.ok) { $('bgmsg').textContent = r.msg; return; }
    hasVideo = true; bgv.src = '/hintergrund-video?' + Date.now();
    $('bgmsg').textContent = `„${f.name}“ läuft jetzt im Hintergrund, ohne Ton.`;
    choose('video');
  });
  bgv.addEventListener('error', () => { if (bg === 'video') { $('bgmsg').textContent = 'Dieses Video kann nicht abgespielt werden.'; bg = 'glow'; apply(); } });

  // Sanfte Wellen: ruhige, langsam fließende Farbbänder in der Akzentfarbe
  const fit = () => { const dpr = Math.min(devicePixelRatio || 1, 1.5); bgc.width = Math.round(innerWidth * dpr); bgc.height = Math.round(innerHeight * dpr); drawn = false; };
  addEventListener('resize', fit); fit();
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const waves = t => {
    const W = bgc.width, H = bgc.height, cs = getComputedStyle(document.documentElement);
    const base = cs.getPropertyValue('--wb').trim() || '#18191c', acc = cs.getPropertyValue('--wn').trim() || '#5b7cfa';
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    const cols = [acc, '#a06cf6', '#3fb6a8'];
    ctx.globalAlpha = dark.matches ? .16 : .12;
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = cols[k];
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const y = H * (.55 + k * .1) + Math.sin(x / W * Math.PI * (1.4 + k * .5) + t * (.12 + k * .05) + k) * H * .08 + Math.sin(x / W * 7 + t * .2) * H * .015;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  let lastT = 0;
  const loop = ts => {
    requestAnimationFrame(loop);
    if (bg !== 'grid' || document.hidden || (rm && drawn) || ts - lastT < 33) return; // ~30 Bilder/s reichen für ruhige Wellen
    lastT = ts; waves(rm ? 0 : ts / 1000); drawn = true;
  };
  dark.addEventListener('change', () => { drawn = false; });
  requestAnimationFrame(loop);
  // Begrüßung je nach Tageszeit
  { const h = new Date().getHours(); $('hello').textContent = h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend'; }

  // ---------- Karten „Meine Seiten“ ----------
  let edit = false, ei = -1, col = COLS[1], img = '', page = 0, last = null, tt = 0;
  const tEl = $('tiles'), pg = $('pager'), tf = $('tf'), tn = $('tn'), tu = $('tu'), terr = $('terr'), toast = $('toast'), eb = $('edit');
  const pages = () => Math.max(1, Math.ceil(tiles.length / PER));
  const card = (t, i) => {
    const pic = t.img || okImg(thumbs[host(t.u)]);
    const shot = pic ? `<img src="${esc(pic)}" alt="">` : `<i class="ln" style="top:24%;width:56%"></i><i class="ln" style="top:36%;width:38%"></i><i class="ln" style="top:48%;width:47%"></i><b class="big">${esc((t.n.trim()[0] || '?').toUpperCase())}</b>`;
    const inner = `<span class="shot">${shot}</span><span class="cap"><span><em>${esc(t.n)}</em><small>${esc(host(t.u))}</small></span></span>`;
    return `<div class="tw${edit ? ' ed' : ''}" style="--c:${t.c}">` + (edit
      ? `<button type="button" class="tile" data-e="${i}" aria-label="${esc(t.n)} bearbeiten">${inner}</button><button type="button" class="del" data-d="${i}" aria-label="${esc(t.n)} entfernen">×</button>`
      : `<a class="tile" href="${esc(t.u)}">${inner}</a>`) + '</div>';
  };
  const draw = () => {
    const n = pages(); page = Math.min(Math.max(page, 0), n - 1);
    const from = page * PER;
    tEl.innerHTML = tiles.length ? tiles.slice(from, from + PER).map((t, k) => card(t, from + k)).join('') : '<div class="empty">Noch keine Seiten gespeichert. Klick oben auf „+ Seite“.</div>';
    pg.innerHTML = n < 2 ? '' : `<button type="button" class="wbtn" data-p="${page - 1}" aria-label="Vorherige Seite"${page === 0 ? ' disabled' : ''}>‹</button>` +
      Array.from({ length: n }, (_, k) => `<button type="button" class="dot" data-p="${k}" aria-label="Seite ${k + 1}" aria-current="${k === page}"></button>`).join('') +
      `<button type="button" class="wbtn" data-p="${page + 1}" aria-label="Nächste Seite"${page === n - 1 ? ' disabled' : ''}>›</button><small>Seite ${page + 1} von ${n}</small>`;
  };
  const drawCols = () => { $('cols').innerHTML = COLS.map(c => `<button type="button" style="--c:${c}" data-c="${c}" aria-pressed="${c === col}" aria-label="Farbe ${c}"></button>`).join(''); };
  const drawThumb = () => { $('thumb').style.backgroundImage = img ? `url("${img}")` : 'none'; $('timgdel').hidden = !img; };
  const openF = i => { ei = i; const t = tiles[i]; tn.value = t ? t.n : ''; tu.value = t ? t.u : ''; col = t ? t.c : COLS[tiles.length % COLS.length]; img = t ? t.img || '' : ''; $('tft').textContent = t ? 'Seite bearbeiten' : 'Neue Seite'; terr.hidden = true; drawCols(); drawThumb(); tf.hidden = false; tf.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); tn.focus(); };
  const closeF = () => { tf.hidden = true; ei = -1; };
  const fail = (m, el) => { terr.textContent = m; terr.hidden = false; if (el) el.focus(); };
  const toPrev = async f => {
    const src = URL.createObjectURL(f);
    try {
      const im = new Image(); im.src = src; await im.decode();
      const W = 400, H = 250, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const s = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
      const x = cv.getContext('2d'); x.fillStyle = '#18191c'; x.fillRect(0, 0, W, H); x.drawImage(im, (W - w) / 2, 0, w, h);
      return cv.toDataURL('image/jpeg', .8);
    } finally { URL.revokeObjectURL(src); }
  };
  const setImg = async f => {
    if (!f || !/^image\//.test(f.type)) return fail('Das ist leider kein Bild.');
    try { img = okImg(await toPrev(f)); terr.hidden = true; drawThumb(); } catch { fail('Dieses Bild konnte nicht gelesen werden.'); }
  };
  tEl.addEventListener('click', e => {
    const dl = e.target.closest('[data-d]'), ed = e.target.closest('[data-e]');
    if (dl) {
      const i = +dl.dataset.d; last = { t: tiles[i], i }; tiles.splice(i, 1); save(); draw(); closeF();
      $('tmsg').textContent = `„${last.t.n}“ entfernt`; toast.hidden = false; clearTimeout(tt); tt = setTimeout(() => { toast.hidden = true; }, 6000);
    } else if (ed) openF(+ed.dataset.e);
  });
  pg.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b && !b.disabled) { page = +b.dataset.p; draw(); } });
  $('cols').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { col = b.dataset.c; drawCols(); } });
  $('tfile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; setImg(f); });
  $('timgdel').addEventListener('click', () => { img = ''; drawThumb(); });
  tf.addEventListener('paste', e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it) { e.preventDefault(); setImg(it.getAsFile()); } });
  tf.addEventListener('dragover', e => { e.preventDefault(); tf.classList.add('drop'); });
  tf.addEventListener('dragleave', () => tf.classList.remove('drop'));
  tf.addEventListener('drop', e => { e.preventDefault(); tf.classList.remove('drop'); setImg(e.dataTransfer.files[0]); });
  tf.addEventListener('submit', async e => {
    e.preventDefault();
    const n = tn.value.trim(); let u = tu.value.trim();
    if (u && !/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) u = 'https://' + u;
    const ok = okUrl(u), h = ok ? new URL(ok).hostname : '';
    if (!n) return fail('Bitte gib einen Namen ein.', tn);
    if (!ok || !(h.includes('.') || h === 'localhost')) return fail('Diese Adresse sieht nicht richtig aus. Beispiel: youtube.com', tu);
    if (ei < 0 && tiles.length >= MAX) return fail(`Mehr als ${MAX} Seiten gehen nicht.`);
    const prev = tiles.slice(), t = { n: n.slice(0, 24), u: ok, c: col, img };
    if (ei >= 0) tiles[ei] = t; else { tiles.push(t); page = Math.floor((tiles.length - 1) / PER); }
    if (!(await save())) { tiles = prev; return fail('Speichern hat nicht geklappt. Nimm ein kleineres Bild.'); }
    closeF(); draw();
  });
  tf.addEventListener('keydown', e => { if (e.key === 'Escape') closeF(); });
  $('tcancel').addEventListener('click', closeF);
  $('addb').addEventListener('click', () => openF(-1));
  eb.addEventListener('click', () => { edit = !edit; eb.textContent = edit ? 'Fertig' : 'Bearbeiten'; eb.setAttribute('aria-pressed', edit); closeF(); draw(); });
  $('undo').addEventListener('click', () => { if (last) { tiles.splice(Math.min(last.i, tiles.length), 0, last.t); last = null; save(); draw(); } toast.hidden = true; });

  apply();
  draw();
})();
