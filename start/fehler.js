// Fehlerseite: erklärt verständlich, warum eine Seite nicht lädt
{
  const q = new URLSearchParams(location.search);
  const code = q.get('c') || '';
  const raw = q.get('u') || '';
  const url = /^https?:\/\//i.test(raw) ? raw : '';
  let host = ''; try { host = new URL(url).hostname; } catch { /* keine Adresse */ }
  const n = parseInt(code, 10);
  const I = {
    wlan: '<svg viewBox="0 0 24 24"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M3 3l18 18"/></svg>',
    such: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M9 9l4 4M13 9l-4 4"/></svg>',
    uhr: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    schloss: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3M12 14v3"/></svg>',
    schild: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
    blitz: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>',
    kreis: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>'
  };
  let t = 'Seite nicht erreichbar', d = 'Die Seite konnte nicht geladen werden. Versuch es gleich nochmal.', ic = I.uhr, warn = false;
  if (code === 'absturz') { t = 'Diese Seite ist abgestürzt'; d = 'Das passiert, wenn eine Seite einen Fehler hat oder zu viel Arbeitsspeicher braucht. Neu laden hilft meistens.'; ic = I.blitz; }
  else if (n === -106) { t = 'Keine Internetverbindung'; d = 'Prüf dein WLAN oder Netzwerkkabel und versuch es dann nochmal.'; ic = I.wlan; }
  else if (n === -105 || n === -137) { t = 'Seite nicht gefunden'; d = `Die Adresse ${host || ''} gibt es nicht. Vielleicht ist sie falsch geschrieben?`; ic = I.such; }
  else if (n <= -200 && n > -300) { t = 'Verbindung nicht sicher'; d = 'Vela hat diese Seite blockiert, weil ihr Sicherheitszertifikat nicht stimmt. Jemand könnte versuchen, deine Passwörter oder Daten mitzulesen. Gib hier nichts ein. Tipp: Prüf auch, ob Datum und Uhrzeit an deinem PC stimmen.'; ic = I.schloss; warn = true; }
  else if (n === -20) { t = 'Vom Werbeblocker blockiert'; d = 'Diese Adresse steht auf der Liste für Werbung oder Tracker. Wenn du sie wirklich brauchst, kannst du den Werbeblocker in den Einstellungen kurz ausschalten.'; ic = I.schild; }
  else if (n === -310) { t = 'Diese Seite leitet endlos weiter'; d = 'Oft hilft es, die Cookies dieser Seite zu löschen (Einstellungen → Cookies löschen).'; ic = I.kreis; }
  else if (n === -21) { t = 'Das Netzwerk hat gewechselt'; d = 'Deine Internetverbindung hat sich gerade geändert. Einfach nochmal versuchen.'; ic = I.wlan; }
  else if ([-7, -118, -100, -101, -102, -104, -109, -324, -15].includes(n)) { t = 'Die Seite antwortet nicht'; d = `${host || 'Der Server'} ist gerade nicht erreichbar oder überlastet. Versuch es in ein paar Minuten nochmal.`; }
  document.title = t;
  $('t').textContent = t;
  $('d').textContent = d;
  $('u').textContent = url || '(keine Adresse)';
  $('ico').innerHTML = ic;
  $('ico').classList.toggle('warn', warn);
  $('c').textContent = code === 'absturz' ? '' : `Fehlercode ${n || code}`;
  if (url) $('retry').onclick = () => { location.href = url; };
  else $('retry').hidden = true;
  if (warn) $('retry').classList.remove('pri');
}
