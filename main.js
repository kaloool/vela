// Vela – Hauptprozess („der Chef“)
// Fenster, Tabs, Startseite, Lesezeichen, Verlauf, Downloads, Einstellungen, Seitenleisten-Apps,
// Werbeblocker, Suchen auf der Seite, Passwort-Tresor und Sicherheits-Updates.
const { app, BaseWindow, BrowserWindow, WebContentsView, ipcMain, Menu, clipboard, dialog, shell, session, screen, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

// Testhilfe: eigener Datenordner (damit Tests deine echten Daten nicht anfassen)
if (process.env.LF_DATA) app.setPath('userData', process.env.LF_DATA);
// Umzug: Vela hieß früher „Leuchtfeuer“. Beim ersten Start alle Daten (Lesezeichen, Logins, Einstellungen …) mitnehmen.
else {
  try {
    const neu = app.getPath('userData'), alt = path.join(app.getPath('appData'), 'Leuchtfeuer'), mark = path.join(neu, 'umzug-fertig.txt');
    if (fs.existsSync(path.join(alt, 'einstellungen.json')) && !fs.existsSync(mark)) {
      fs.cpSync(alt, neu, { recursive: true, force: true, filter: f => !/^(lockfile|Singleton\w*)$/i.test(path.basename(f)) });
      fs.writeFileSync(mark, 'Daten aus Leuchtfeuer übernommen am ' + new Date().toLocaleString('de-DE'));
    }
  } catch (err) { console.log('Umzug:', err.message); }
}

// Google/YouTube blocken Anmeldungen aus „unbekannten“ Browsern: Electron-Kennung entfernen.
app.userAgentFallback = app.userAgentFallback.replace(/\s?Electron\/\S+/, '').replace(/\s?(leuchtfeuer|vela)\/\S+/i, '');
app.setAppUserModelId('de.leuchtfeuer.browser'); // bleibt gleich, damit Windows Vela als Nachfolger erkennt

const TOP_H = 84;      // Tab-Leiste + Adressleiste
const SIDE_W = 52;     // Seitenleiste links
const FIND_H = 40;     // Suchleiste (Strg+F)
const ASK_H = 44;      // Frage-Leiste (Kamera erlauben? Popup blockiert …)
const PANEL_W = { pw: 440 };
const panelW = key => PANEL_W[key] || 380;
const ACCENTS = ['#5b7cfa', '#8b6cf6', '#2f9e72', '#e8833a', '#e0567f'];
const THEMES = ['system', 'light', 'dark'];
// Hintergrundfarben, solange eine Seite noch lädt (passend zu hell/dunkel)
const chromeBg = () => nativeTheme.shouldUseDarkColors ? '#1e1f23' : '#f7f8fa';
const pageBg = () => nativeTheme.shouldUseDarkColors ? '#18191c' : '#f4f5f7';
const ENGINES = {
  duckduckgo: 'https://duckduckgo.com/?q=',
  google: 'https://www.google.com/search?q=',
  bing: 'https://www.bing.com/search?q=',
  ecosia: 'https://www.ecosia.org/search?q=',
  startpage: 'https://www.startpage.com/do/search?q='
};
// Bewährte Passwortmanager: Vela speichert selbst KEINE Passwörter, es zeigt nur deren Tresor an.
const PW_MANAGERS = {
  'bitwarden-eu': { name: 'Bitwarden (Konto in Europa)', url: 'https://vault.bitwarden.eu/' },
  'bitwarden': { name: 'Bitwarden (Konto in den USA)', url: 'https://vault.bitwarden.com/' },
  'proton': { name: 'Proton Pass', url: 'https://pass.proton.me/' },
  '1password': { name: '1Password', url: 'https://start.1password.com/' }
};
const PAGES = { start: '/', lesezeichen: '/lesezeichen.html', verlauf: '/verlauf.html', downloads: '/downloads.html', einstellungen: '/einstellungen.html', lizenzen: '/lizenzen.html', datenschutz: '/datenschutz.html' };
const PAGE_TITLES = { '/': 'Startseite', '/index.html': 'Startseite', '/lesezeichen.html': 'Lesezeichen', '/verlauf.html': 'Verlauf', '/downloads.html': 'Downloads', '/einstellungen.html': 'Einstellungen', '/notizen.html': 'Notizen', '/fehler.html': 'Nicht erreichbar', '/lizenzen.html': 'Lizenzen', '/datenschutz.html': 'Datenschutz' };

// ---------- Sprache (Deutsch oder Englisch) ----------
// Alle Texte sind auf Deutsch geschrieben. start/sprache-en.json übersetzt sie; {0}, {1} … sind Platzhalter.
const LANGS = ['auto', 'de', 'en'];
let LANG = 'de', DICT = null;
function pickLang() {
  const want = LANGS.includes(settings.lang) ? settings.lang : 'auto';
  LANG = want === 'auto' ? (/^de\b/i.test(app.getLocale()) ? 'de' : 'en') : want;
  if (LANG === 'en' && !DICT) { try { DICT = JSON.parse(fs.readFileSync(path.join(__dirname, 'start', 'sprache-en.json'), 'utf8')); } catch { DICT = {}; } }
}
function T(text, ...args) {
  let r = LANG === 'en' && DICT && typeof DICT[text] === 'string' ? DICT[text] : text;
  return args.length ? r.replace(/\{(\d)\}/g, (_, i) => args[+i] == null ? '' : String(args[+i])) : r;
}
const RISKY = /\.(exe|msi|bat|cmd|com|scr|ps1|vbs|js|jse|wsf|hta|lnk|jar|reg)$/i;
const ICON_FILE = path.join(__dirname, 'build', 'icon.ico');

// ---------- Dateien für deine Daten ----------
const file = name => path.join(app.getPath('userData'), name);
const readJson = (name, fallback) => { try { return JSON.parse(fs.readFileSync(file(name), 'utf8')); } catch { return fallback; } };
const writeJson = (name, data) => { try { fs.writeFileSync(file(name), JSON.stringify(data)); return true; } catch { return false; } };
const timers = {};
const saveSoon = (name, getData, ms = 1500) => { clearTimeout(timers[name]); timers[name] = setTimeout(() => writeJson(name, getData()), ms); };
const VIDEO_BASE = () => file('hintergrund-video');

let settings = {
  volume: 0.7, muted: false,
  search: 'duckduckgo', lang: 'auto', adblock: true, accent: ACCENTS[0], theme: 'system',
  restoreTabs: true, clearHistoryOnExit: false, askDownload: false,
  pwManager: 'bitwarden-eu',
  windows: []          // offene Fenster mit ihren Tabs (für „Tabs wiederherstellen“)
};
let bookmarks = [];  // { id, url, title, folder, favicon, added }
let history = [];    // { url, title, t }
let downloads = [];  // { id, name, path, url, state, received, total, t }
let notes = {};      // Hostname -> Text
let thumbs = {};     // Hostname -> Vorschaubild
const saveSettings = () => saveSoon('einstellungen.json', () => settings, 300);

let startOrigin = '', blocker = null, blockedCount = 0, quitting = false, updateInfo = null;
const wins = [];     // offene Fenster: { win, ui, tabs, active, panel, find }
let lastW = null, nextId = 1;
const apps = {};     // Seitenleisten-Apps: Schlüssel -> WebContentsView (gibt es nur einmal)
const appHost = {};  // Schlüssel -> Fenster, in dem die App gerade steckt
const items = new Map(); // laufende Downloads: id -> DownloadItem

// ---------- Helfer ----------
const isIntern = url => !!url && !!startOrigin && url.startsWith(startOrigin + '/');
const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const niceUrl = url => {
  if (!isIntern(url)) return url;
  const p = new URL(url).pathname;
  const key = Object.keys(PAGES).find(k => PAGES[k] === p) || (p === '/index.html' ? 'start' : '');
  return key ? 'vela://' + key : url;
};
function toUrl(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const m = /^(?:vela|leuchtfeuer):\/\/(\w+)\/?$/i.exec(t);
  if (m && PAGES[m[1].toLowerCase()]) return startOrigin + PAGES[m[1].toLowerCase()];
  if (/^https?:\/\//i.test(t)) return t;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(t)) return 'http://' + t;
  if (!/\s/.test(t) && /^[^/]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(t)) return 'https://' + t;
  return (ENGINES[settings.search] || ENGINES.duckduckgo) + encodeURIComponent(t);
}
const alive = W => !!W && !W.win.isDestroyed();
const mainW = () => (alive(lastW) && wins.includes(lastW)) ? lastW : wins.find(alive);
const cur = W => W && W.tabs[W.active] ? W.tabs[W.active].view.webContents : null;
const allTabs = () => wins.flatMap(W => W.tabs);
// Zu welchem Fenster gehört diese Ansicht?
function winOf(wc) {
  for (const W of wins) if (W.ui.webContents === wc || W.tabs.some(t => t.view.webContents === wc)) return W;
  for (const k of Object.keys(apps)) if (apps[k].webContents === wc && alive(appHost[k])) return appHost[k];
  return mainW();
}

// ---------- kleiner Server für die eigenen Seiten (nur auf diesem PC erreichbar) ----------
function startServer() {
  const root = path.join(__dirname, 'start');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm' };
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (urlPath === '/hintergrund-video') return sendVideo(req, res, types);
    // Lizenztexte (liegen neben main.js bzw. bei Chromium im Programmordner)
    const LIC = { '/lizenz-vela.txt': path.join(__dirname, 'LICENSE'), '/lizenzen-drittanbieter.txt': path.join(__dirname, 'DRITTANBIETER-LIZENZEN.txt'),
      '/chromium-lizenzen': app.isPackaged ? path.join(path.dirname(process.execPath), 'LICENSES.chromium.html') : path.join(path.dirname(process.execPath), 'LICENSES.chromium.html') };
    if (LIC[urlPath]) {
      return fs.readFile(LIC[urlPath], (err, buf) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': urlPath.endsWith('.txt') ? 'text/plain; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "sandbox; script-src 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' });
        res.end(buf);
      });
    }
    if (urlPath === '/i18n.js') { // Wörterbuch + Übersetzer, nur bei Englisch
      res.writeHead(200, { 'Content-Type': types['.js'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(LANG === 'en' ? `window.__velaI18n=${JSON.stringify(DICT || {})};\n` + fs.readFileSync(path.join(root, 'uebersetzer.js'), 'utf8') : '');
    }
    const f = path.join(root, urlPath === '/' ? 'index.html' : urlPath);
    if (!f.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(f, (err, buf) => {
      if (err) { res.writeHead(404); return res.end('Nicht gefunden'); }
      res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff' });
      if (LANG === 'en' && path.extname(f) === '.html') buf = Buffer.from(String(buf).replace('<html lang="de">', '<html lang="en">').replace('<head>', '<head>\n<script src="/i18n.js"></script>'));
      res.end(buf);
    });
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}
function sendVideo(req, res, types) {
  const f = ['.mp4', '.webm'].map(e => VIDEO_BASE() + e).find(x => fs.existsSync(x));
  if (!f) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(f).size, type = types[path.extname(f)];
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = m[1] ? +m[1] : 0, end = m[2] ? Math.min(+m[2], size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    fs.createReadStream(f, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(f).pipe(res);
  }
}

// ---------- Fenster-Aufteilung ----------
function layout(W) {
  if (!alive(W)) return;
  const { width, height } = W.win.getContentBounds();
  W.ui.setBounds({ x: 0, y: 0, width, height });
  const top = TOP_H + (W.find.open ? FIND_H : 0) + (curPrompt(W) ? ASK_H : 0);
  const open = W.panel && apps[W.panel] && appHost[W.panel] === W ? W.panel : '';
  for (const [k, v] of Object.entries(apps)) {
    if (appHost[k] !== W) continue;
    v.setVisible(k === open);
    if (k === open) v.setBounds({ x: SIDE_W, y: top, width: panelW(k), height: Math.max(0, height - top) });
  }
  const left = SIDE_W + (open ? panelW(open) : 0);
  W.tabs.forEach((t, i) => t.view.setVisible(i === W.active));
  const t = W.tabs[W.active];
  if (t) t.view.setBounds({ x: left, y: top, width: Math.max(0, width - left), height: Math.max(0, height - top) });
}

// Zustand an die Oberfläche eines Fensters schicken
function sendState(W) {
  if (!alive(W) || W.ui.webContents.isDestroyed()) return;
  const wc = cur(W);
  const url = wc ? wc.getURL() : '';
  const tab = W.tabs[W.active];
  const failed = isFehler(url) && tab && tab.failed ? tab.failed.url : '';
  const p = curPrompt(W);
  const running = downloads.filter(d => d.state === 'progressing');
  W.ui.webContents.send('state', {
    tabs: W.tabs.map(x => {
      const w = x.view.webContents, u = w.getURL();
      const title = isIntern(u) ? T(PAGE_TITLES[new URL(u).pathname] || 'Vela') : (w.getTitle() || u || T('Neuer Tab'));
      return { id: x.id, title, favicon: isIntern(u) ? '' : (x.favicon || ''), loading: w.isLoading(), audible: w.isCurrentlyAudible() };
    }),
    active: W.active,
    url: failed || niceUrl(url),
    intern: isIntern(url),
    secure: !failed && (url.startsWith('https://') || isIntern(url)),
    bookmarked: !!url && bookmarks.some(b => b.url === url),
    canBack: !!(wc && wc.navigationHistory.canGoBack()),
    canFwd: !!(wc && wc.navigationHistory.canGoForward()),
    panel: W.panel,
    music: { loaded: !!apps.ytm, volume: settings.volume, muted: settings.muted },
    downloads: running.length ? Math.round(100 * running.reduce((s, d) => s + d.received, 0) / Math.max(1, running.reduce((s, d) => s + d.total, 0))) : -1,
    accent: settings.accent,
    adblock: settings.adblock, blocked: blockedCount,
    zoom: wc ? Math.round(wc.getZoomFactor() * 100) : 100,
    find: W.find,
    priv: W.priv,
    canReopen: closed.length > 0,
    prompt: p ? { id: p.id, kind: p.kind, text: p.text, buttons: p.buttons } : null,
    update: updateReady() ? updateInfo.latest : '',
    ram: app.getAppMetrics().reduce((s, m) => s + (m.memory ? m.memory.workingSetSize : 0), 0)
  });
}
const sendAll = () => wins.forEach(sendState);

// Nachricht an alle eigenen Seiten (Lesezeichen, Verlauf, Downloads, Einstellungen, Notizen)
function pushIntern(msg) {
  const views = [...allTabs().map(t => t.view), ...Object.values(apps)];
  for (const v of views) {
    const w = v.webContents;
    if (!w.isDestroyed() && isIntern(w.getURL())) w.send('intern:push', msg);
  }
}

// Hell/dunkel gewechselt: Hintergründe aller Ansichten anpassen
function recolor() {
  for (const W of wins) {
    if (!alive(W)) continue;
    W.win.setBackgroundColor(chromeBg()); 
    for (const t of W.tabs) t.view.setBackgroundColor(pageBg());
  }
  for (const v of Object.values(apps)) v.setBackgroundColor(pageBg());
}

// ---------- Fenster ----------
function onScreen(b) {
  if (!b || !(b.width > 300) || !(b.height > 200)) return undefined;
  const ok = screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 60 && b.x + b.width > a.x + 60 && b.y >= a.y - 20 && b.y < a.y + a.height - 60;
  });
  return ok ? { x: b.x, y: b.y, width: b.width, height: b.height } : { width: b.width, height: b.height };
}

function createWindow(o = {}) {
  const b = o.bounds || {};
  const win = new BaseWindow({
    width: b.width || 1400, height: b.height || 900, x: b.x, y: b.y,
    minWidth: 760, minHeight: 500, title: o.priv ? T('Vela – Privat') : 'Vela', backgroundColor: chromeBg(),
    ...(fs.existsSync(ICON_FILE) ? { icon: ICON_FILE } : {})
  });
  win.setMenu(null);
  const ui = new WebContentsView({ webPreferences: safePrefs({ preload: path.join(__dirname, 'preload-ui.js') }) });
  ui.setBackgroundColor('#00000000'); // durchsichtig, damit die Vorschlagsliste über der Seite liegen kann
  win.contentView.addChildView(ui);
  const W = { win, ui, tabs: [], active: 0, panel: '', prompts: [], priv: !!o.priv, find: { open: false, text: '', matches: 0, ordinal: 0 } };
  wins.push(W); lastW = W;
  wireContents(ui.webContents);
  ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ui.webContents.on('will-navigate', e => e.preventDefault());
  ui.webContents.on('did-finish-load', () => sendState(W));
  ui.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'));

  win.on('focus', () => { lastW = W; });
  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen']) win.on(ev, () => layout(W));
  win.on('close', () => {
    if (!quitting && !W.priv && wins.filter(x => alive(x) && !x.priv).length === 1) saveSession();
    // Fenster mit mehreren Tabs zugemacht: für Strg+Umschalt+T merken
    if (!quitting && !W.priv && W.tabs.length > 1) rememberClosed({ win: true, tabs: W.tabs.map(snapshot).filter(Boolean), bounds: W.win.getNormalBounds(), t: Date.now() });
    // Seitenleisten-Apps (z. B. laufende Musik) in ein anderes Fenster retten
    const other = wins.find(x => x !== W && alive(x));
    for (const k of Object.keys(apps)) {
      if (appHost[k] !== W) continue;
      try { win.contentView.removeChildView(apps[k]); } catch { /* schon weg */ }
      if (other) { other.win.contentView.addChildView(apps[k]); appHost[k] = other; apps[k].setVisible(false); layout(other); sendState(other); }
      else { if (!apps[k].webContents.isDestroyed()) apps[k].webContents.close(); delete apps[k]; delete appHost[k]; }
    }
  });
  win.on('closed', () => {
    const i = wins.indexOf(W); if (i >= 0) wins.splice(i, 1);
    for (const t of W.tabs) if (!t.view.webContents.isDestroyed()) t.view.webContents.close();
    if (!ui.webContents.isDestroyed()) ui.webContents.close();
    if (lastW === W) lastW = wins[0] || null;
    if (W.priv && !wins.some(x => x.priv)) endPrivate();
    sendAll();
  });

  for (const t of o.adopt || []) attachTab(W, t);
  for (const u of o.urls || []) newTab(W, u, false);
  for (const h of o.restore || []) newTab(W, h.url, false, undefined, h);
  if (!W.tabs.length) newTab(W, o.url);
  W.active = Math.max(0, Math.min(+o.active || 0, W.tabs.length - 1));
  if (o.panel && APP_URLS[o.panel] && !appHost[o.panel]) togglePanel(W, o.panel);
  if (o.max) win.maximize();
  layout(W); sendState(W); pushNotesHost();
  return W;
}

// Alle offenen Fenster und Tabs merken (für den nächsten Start)
function saveSession() {
  settings.windows = wins.filter(x => alive(x) && !x.priv).map(W => ({
    tabs: W.tabs.map(t => niceUrl(t.view.webContents.getURL())).filter(Boolean).slice(0, 40),
    active: W.active, panel: W.panel,
    bounds: W.win.getNormalBounds(), max: W.win.isMaximized()
  })).filter(w => w.tabs.length);
  delete settings.openTabs; delete settings.activeTab; delete settings.panel; // alte Felder aus 0.2
  if (settings.clearHistoryOnExit) history = [];
  for (const n of Object.keys(timers)) clearTimeout(timers[n]);
  writeJson('einstellungen.json', settings);
  writeJson('verlauf.json', history);
  writeJson('notizen.json', notes); writeJson('vorschau.json', thumbs); saveDownloads();
}

// ---------- Tabs ----------
const safePrefs = extra => ({ contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', ...extra });

function attachTab(W, tab, index = W.tabs.length) {
  tab.W = W;
  if (tab.prompts) { W.prompts.push(...tab.prompts); tab.prompts = null; }
  W.tabs.splice(Math.max(0, Math.min(index, W.tabs.length)), 0, tab);
  W.win.contentView.addChildView(tab.view);
}
function detachTab(W, i) {
  const t = W.tabs[i]; if (!t) return null;
  const was = W.tabs[W.active];
  if (W.find.open && !t.view.webContents.isDestroyed()) t.view.webContents.stopFindInPage('clearSelection');
  try { W.win.contentView.removeChildView(t.view); } catch { /* Fenster schon zu */ }
  t.prompts = W.prompts.filter(p => p.wc === t.view.webContents);
  W.prompts = W.prompts.filter(p => p.wc !== t.view.webContents);
  W.tabs.splice(i, 1);
  W.active = was === t ? Math.min(i, W.tabs.length - 1) : W.tabs.indexOf(was);
  if (W.active < 0) W.active = 0;
  return t;
}
const afterTabChange = W => { layout(W); sendState(W); pushNotesHost(); if (W.find.open) runFind(W, true); };

function newTab(W, url, focus = true, index, hist) {
  if (!alive(W)) W = mainW();
  if (!W) return null;
  const view = new WebContentsView({ webPreferences: safePrefs({ preload: path.join(__dirname, 'preload-start.js'), plugins: true, ...(W.priv ? { partition: privateSession().partition } : {}) }) });
  view.setBackgroundColor(pageBg());
  const tab = { id: nextId++, view, favicon: '', W };
  attachTab(W, tab, index == null ? W.tabs.length : index);
  const wc = view.webContents;
  wireContents(wc);
  wc.setWindowOpenHandler(d => windowOpen(wc, d, tab.W, tab.W.tabs.indexOf(tab) + 1));
  // Seite nicht erreichbar: verständliche Fehlerseite statt leerer Seite
  wc.on('did-fail-load', (_e, code, _desc, u, isMain) => {
    if (!isMain || code === -3 || !/^https?:/i.test(u) || isIntern(u)) return;
    tab.failed = { url: u, code };
    wc.loadURL(`${startOrigin}/fehler.html?c=${code}&u=${encodeURIComponent(u)}`);
  });
  wc.on('render-process-gone', (_e, d) => {
    if (d.reason === 'clean-exit' || wc.isDestroyed()) return;
    const u = tab.lastUrl || startOrigin + '/';
    tab.failed = { url: u, code: 'absturz' };
    setTimeout(() => { if (!wc.isDestroyed()) wc.loadURL(`${startOrigin}/fehler.html?c=absturz&u=${encodeURIComponent(u)}`); }, 50);
  });
  const upd = () => sendState(tab.W);
  ['did-start-loading', 'did-stop-loading', 'page-title-updated', 'did-navigate-in-page', 'audio-state-changed'].forEach(ev => wc.on(ev, upd));
  wc.on('page-favicon-updated', (_e, icons) => { tab.favicon = icons.find(i => /^https:/.test(i)) || ''; upd(); });
  wc.on('did-navigate', (_e, u) => {
    tab.favicon = '';
    dropPrompts(wc);
    if (isFehler(u) && tab.failed) { // den kaputten Eintrag aus „Zurück“ entfernen
      try {
        const h = wc.navigationHistory, i = h.getActiveIndex(), all = h.getAllEntries();
        if (i > 0 && all[i - 1] && all[i - 1].url === tab.failed.url) h.removeEntryAtIndex(i - 1);
      } catch { /* egal */ }
    } else if (!isIntern(u)) { tab.failed = null; tab.lastUrl = u; }
    wc.setAudioMuted(isIntern(u)); // Startseite immer stumm: das Hintergrund-Video läuft nur als Bild
    if (!tab.W.priv) addHistory(u, wc.getTitle());
    const F = tab.W.find;
    if (F.open && tab.W.tabs[tab.W.active] === tab) { F.matches = 0; F.ordinal = 0; }
    upd(); pushNotesHost();
  });
  wc.on('found-in-page', (_e, r) => {
    const T = tab.W;
    if (!T.find.open || T.tabs[T.active] !== tab) return;
    if (r.matches != null) T.find.matches = r.matches;
    if (r.activeMatchOrdinal != null) T.find.ordinal = r.activeMatchOrdinal;
    sendState(T);
  });
  wc.on('page-title-updated', (_e, title) => { if (!tab.W.priv) updateHistoryTitle(wc.getURL(), title); });
  wc.on('did-stop-loading', () => { if (!tab.W.priv) grabThumb(wc); });
  wc.on('destroyed', () => dropPrompts(wc));
  if (hist && Array.isArray(hist.entries) && hist.entries.length) {
    wc.navigationHistory.restore({ entries: hist.entries, index: hist.index }).catch(() => { if (!wc.isDestroyed()) wc.loadURL(hist.url || startOrigin + '/'); });
  } else wc.loadURL(url || startOrigin + '/');
  if (focus) W.active = W.tabs.indexOf(tab);
  afterTabChange(W);
  return tab;
}
function closeTab(W, i) {
  const t = W.tabs[i];
  if (!t) return;
  if (!W.priv) rememberClosed({ ...snapshot(t), pos: i, t: Date.now() });
  if (W.tabs.length === 1) {
    if (wins.filter(alive).length > 1) { W.win.close(); return; }  // mehrere Fenster: dieses Fenster zu
    t.view.webContents.loadURL(startOrigin + '/'); return;         // letztes Fenster: zur Startseite
  }
  detachTab(W, i);
  t.view.webContents.close();
  afterTabChange(W);
}
function switchTab(W, i) {
  if (i < 0 || i >= W.tabs.length) return;
  const old = cur(W);
  if (W.find.open && old && i !== W.active) old.stopFindInPage('keepSelection');
  W.active = i;
  afterTabChange(W);
}
// Tab innerhalb der Leiste verschieben
function moveTab(W, from, to) {
  if (!W.tabs[from] || to < 0 || to >= W.tabs.length || from === to) return;
  const act = W.tabs[W.active];
  const [t] = W.tabs.splice(from, 1);
  W.tabs.splice(to, 0, t);
  W.active = W.tabs.indexOf(act);
  sendState(W);
}
// Tab aus dem Fenster gezogen: in ein anderes Fenster legen oder ein neues Fenster daraus machen
async function tabOut(W, i) {
  const t = W.tabs[i]; if (!t) return;
  const p = (process.env.LF_DATA && global.__lfCursor) || screen.getCursorScreenPoint(); // Testhilfe: Mausposition vorgeben
  const target = wins.find(o => o !== W && alive(o) && o.priv === W.priv && !o.win.isMinimized() && (() => {
    const b = o.win.getContentBounds();
    return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + TOP_H;
  })());
  if (target) {
    let idx = target.tabs.length;
    try {
      const b = target.win.getContentBounds();
      const centers = await target.ui.webContents.executeJavaScript("[...document.querySelectorAll('.tab')].map(e=>{const r=e.getBoundingClientRect();return r.left+r.width/2})");
      idx = centers.filter(c => c < p.x - b.x).length;
    } catch { /* dann ans Ende */ }
    if (!W.tabs.includes(t)) return;
    detachTab(W, W.tabs.indexOf(t));
    attachTab(target, t, idx);
    target.active = target.tabs.indexOf(t);
    if (!W.tabs.length) W.win.close(); else afterTabChange(W);
    afterTabChange(target);
    target.win.focus();
    return;
  }
  const b = W.win.getNormalBounds();
  if (W.tabs.length === 1) { // nur ein Tab: einfach das Fenster dorthin schieben
    if (W.win.isMaximized()) W.win.unmaximize();
    W.win.setPosition(Math.round(p.x - 160), Math.round(p.y - 20));
    return;
  }
  detachTab(W, i);
  afterTabChange(W);
  createWindow({ adopt: [t], priv: W.priv, bounds: { x: Math.round(p.x - 160), y: Math.round(p.y - 20), width: b.width, height: b.height } });
}

// Eigene Seite öffnen: vorhandenen Tab nehmen, sonst die Startseite ersetzen, sonst neuer Tab
function openPage(W, key) {
  if (!alive(W)) W = mainW();
  const target = startOrigin + PAGES[key];
  const i = W.tabs.findIndex(t => t.view.webContents.getURL() === target);
  if (i >= 0) return switchTab(W, i);
  const w = cur(W);
  if (w && w.getURL() === startOrigin + '/') { w.loadURL(target); return; }
  newTab(W, target);
}

// Vorschaubild einer besuchten Seite für die Startseiten-Karten
function grabThumb(wc) {
  const url = wc.getURL();
  if (!/^https?:/.test(url) || isIntern(url)) return;
  const host = hostOf(url);
  setTimeout(async () => {
    if (wc.isDestroyed() || hostOf(wc.getURL()) !== host) return;
    try {
      const img = await wc.capturePage();
      if (img.isEmpty()) return;
      thumbs[host] = 'data:image/jpeg;base64,' + img.resize({ width: 400, quality: 'good' }).toJPEG(72).toString('base64');
      const keys = Object.keys(thumbs);
      if (keys.length > 80) delete thumbs[keys[0]];
      saveSoon('vorschau.json', () => thumbs);
    } catch { /* Seite schon zu */ }
  }, 1800);
}

// ---------- Suchen auf der Seite (Strg+F) ----------
function findOpen(W) {
  W.find.open = true;
  layout(W); sendState(W);
  W.ui.webContents.focus();
  W.ui.webContents.send('focus-find');
  if (W.find.text) runFind(W, true);
}
function findClose(W) {
  if (!W.find.open) return;
  W.find.open = false; W.find.matches = 0; W.find.ordinal = 0;
  const c = cur(W);
  if (c) { c.stopFindInPage('keepSelection'); c.focus(); }
  layout(W); sendState(W);
}
function runFind(W, fresh, forward = true) {
  const c = cur(W); if (!c) return;
  if (!W.find.text) { c.stopFindInPage('clearSelection'); W.find.matches = 0; W.find.ordinal = 0; sendState(W); return; }
  c.findInPage(W.find.text, { forward, findNext: !!fresh });
}

// ---------- Verlauf ----------
function addHistory(url, title) {
  if (!/^https?:/.test(url) || isIntern(url)) return;
  const last = history[history.length - 1];
  if (last && last.url === url && Date.now() - last.t < 30000) return;
  history.push({ url, title: title || url, t: Date.now() });
  if (history.length > 5000) history.splice(0, history.length - 5000);
  saveSoon('verlauf.json', () => history);
}
function updateHistoryTitle(url, title) {
  for (let i = history.length - 1; i >= Math.max(0, history.length - 5); i--) {
    if (history[i].url === url) { history[i].title = title; saveSoon('verlauf.json', () => history); return; }
  }
}

// ---------- Lesezeichen ----------
function toggleBookmark(W) {
  const w = cur(W); if (!w) return;
  const url = w.getURL();
  if (!/^https?:/.test(url) || isIntern(url)) return;
  const i = bookmarks.findIndex(b => b.url === url);
  if (i >= 0) bookmarks.splice(i, 1);
  else bookmarks.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), url, title: w.getTitle() || url, folder: 'Lesezeichen', favicon: W.tabs[W.active].favicon || '', added: Date.now() });
  writeJson('lesezeichen.json', bookmarks);
  sendAll(); pushIntern({ type: 'bookmarks' });
}

// ---------- Downloads ----------
const saveDownloads = () => writeJson('downloads.json', downloads.filter(d => !d.priv)); // private Downloads nie speichern
function setupDownloads(ses, priv = false) {
  ses.on('will-download', (_e, item) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (!settings.askDownload) {
      const dir = app.getPath('downloads');
      const ext = path.extname(item.getFilename()), base = path.basename(item.getFilename(), ext);
      let p = path.join(dir, item.getFilename()), n = 1;
      while (fs.existsSync(p)) p = path.join(dir, `${base} (${n++})${ext}`);
      item.setSavePath(p);
    }
    const d = { id, name: item.getFilename(), path: '', url: item.getURL(), state: 'progressing', received: 0, total: item.getTotalBytes(), t: Date.now(), ...(priv ? { priv: true } : {}) };
    downloads.unshift(d); items.set(id, item);
    if (downloads.length > 100) downloads.length = 100;
    const upd = () => { d.path = item.getSavePath(); d.name = path.basename(d.path || d.name); d.received = item.getReceivedBytes(); d.total = item.getTotalBytes(); pushIntern({ type: 'downloads' }); sendAll(); };
    item.on('updated', (_ev, state) => { d.state = state === 'interrupted' ? 'interrupted' : 'progressing'; upd(); });
    item.once('done', (_ev, state) => { d.state = state; items.delete(id); upd(); saveDownloads(); });
    upd();
  });
}

// ---------- Werbeblocker ----------
async function loadBlocker() {
  const { ElectronBlocker } = require('@ghostery/adblocker-electron');
  const cache = file('werbeblocker.bin'), old = cache + '.alt';
  const load = () => ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, { path: cache, read: fs.promises.readFile, write: fs.promises.writeFile });
  // Filterlisten älter als 7 Tage: neu holen (alte Liste bleibt als Notreserve, falls kein Internet)
  try { if (Date.now() - fs.statSync(cache).mtimeMs > 7 * 864e5) fs.renameSync(cache, old); } catch { /* keine Liste da */ }
  try {
    const b = await load();
    try { fs.unlinkSync(old); } catch { /* gab keine alte */ }
    return b;
  } catch (err) {
    if (!fs.existsSync(old)) throw err;
    fs.renameSync(old, cache);
    return load();
  }
}
async function setAdblock(on) {
  settings.adblock = on; saveSettings();
  try {
    if (on) {
      if (!blocker) {
        blocker = await loadBlocker();
        blocker.on('request-blocked', () => { blockedCount++; });
      }
      for (const ses of adSessions()) if (settings.adblock && !blocker.isBlockingEnabled(ses)) blocker.enableBlockingInSession(ses);
    } else if (blocker) { for (const ses of adSessions()) if (blocker.isBlockingEnabled(ses)) blocker.disableBlockingInSession(ses); }
  } catch (err) { console.log('Werbeblocker:', err.message); }
  sendAll();
}

// ---------- Privates Fenster ----------
// Alle privaten Fenster teilen sich eine Sitzung nur im Arbeitsspeicher. Wenn das letzte zugeht, ist alles weg.
let privGen = 0, privSes = null;
const prepared = new WeakSet();
function prepSession(ses, priv = false) {
  if (prepared.has(ses)) return ses;
  prepared.add(ses);
  setupDownloads(ses, priv);
  ses.setPermissionRequestHandler(onPermissionRequest);
  ses.setPermissionCheckHandler(onPermissionCheck);
  if (settings.adblock && blocker && !blocker.isBlockingEnabled(ses)) { try { blocker.enableBlockingInSession(ses); } catch { /* egal */ } }
  return ses;
}
function privateSession() {
  if (!privSes) {
    const partition = `vela-privat-${privGen}`; // ohne „persist:“ = nichts landet auf der Festplatte
    privSes = { partition, ses: prepSession(session.fromPartition(partition), true) };
  }
  return privSes;
}
function endPrivate() {
  if (!privSes) return;
  const ses = privSes.ses;
  privSes = null; privGen++;
  ses.clearStorageData().catch(() => {}); ses.clearCache().catch(() => {});
  for (let i = downloads.length - 1; i >= 0; i--) if (downloads[i].priv && downloads[i].state !== 'progressing') downloads.splice(i, 1);
  pushIntern({ type: 'downloads' });
}
const adSessions = () => [session.defaultSession, ...(privSes ? [privSes.ses] : [])];
const normalW = () => (lastW && alive(lastW) && !lastW.priv ? lastW : wins.find(x => alive(x) && !x.priv)) || createWindow();

// ---------- Zuletzt geschlossen (Strg+Umschalt+T) ----------
let closed = []; // nur im Arbeitsspeicher, neuester zuletzt
function snapshot(t) {
  const wc = t.view.webContents;
  if (wc.isDestroyed()) return null;
  let entries = [], index = 0;
  try {
    entries = wc.navigationHistory.getAllEntries().map(e => ({ url: e.url, title: e.title, pageState: e.pageState })).filter(e => !isFehler(e.url));
    index = Math.min(Math.max(0, wc.navigationHistory.getActiveIndex()), entries.length - 1);
  } catch { /* egal */ }
  const url = t.failed ? t.failed.url : wc.getURL();
  if (entries.length > 50) { const cut = entries.length - 50; entries = entries.slice(cut); index = Math.max(0, index - cut); }
  return { url, title: isIntern(url) ? (PAGE_TITLES[new URL(url).pathname] || 'Vela') : (wc.getTitle() || url), entries, index };
}
function rememberClosed(x) {
  if (!x || (!x.win && (!x.url || x.url === startOrigin + '/'))) return; // leere Startseite lohnt nicht
  closed.push(x);
  if (closed.length > 25) closed.shift();
}
function reopenClosed(W, n = closed.length - 1) {
  const x = closed[n]; if (!x) return;
  closed.splice(n, 1);
  if (x.win) { const N = createWindow({ restore: x.tabs, bounds: onScreen(x.bounds) }); N.win.focus(); return; }
  if (!alive(W) || W.priv) W = normalW();
  const i = W.tabs.length === 1 && W.tabs[0].view.webContents.getURL() === startOrigin + '/' ? -1 : 0;
  newTab(W, x.url, true, Math.min(x.pos == null ? W.tabs.length : x.pos, W.tabs.length), x);
  if (i < 0 && W.tabs.length === 2) closeTabQuiet(W, W.tabs.findIndex(t => t.view.webContents.getURL() === startOrigin + '/')); // leere Startseite ersetzen
}
function closeTabQuiet(W, i) { const t = detachTab(W, i); if (t) { t.view.webContents.close(); afterTabChange(W); } }
function closedMenu(W) {
  if (!closed.length) return [{ label: T('Noch nichts geschlossen'), enabled: false }];
  const short = s => (s.length > 50 ? s.slice(0, 50) + '…' : s);
  return closed.slice().reverse().slice(0, 10).map((x, k) => ({
    label: x.win ? T('Fenster mit {0} Tabs', x.tabs.length) : short(x.title || x.url),
    accelerator: k === 0 ? 'Ctrl+Shift+T' : undefined,
    click: () => reopenClosed(W, closed.length - 1 - k)
  }));
}

// ---------- Drucken und PDF ----------
function printPage(W) {
  const c = cur(W); if (!c) return;
  c.print({ silent: false, printBackground: true }, (ok, why) => { if (!ok && why && why !== 'cancelled' && why !== 'Print job canceled') console.log('Drucken:', why); });
}
async function savePdf(W) {
  const c = cur(W); if (!c) return;
  const name = (c.getTitle() || 'Seite').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Seite';
  const r = await dialog.showSaveDialog(W.win, { title: T('Als PDF speichern'), defaultPath: path.join(app.getPath('downloads'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return;
  try { fs.writeFileSync(r.filePath, await c.printToPDF({ printBackground: true })); shell.showItemInFolder(r.filePath); }
  catch (err) { dialog.showMessageBox(W.win, { type: 'error', message: T('PDF konnte nicht gespeichert werden.'), detail: err.message }); }
}

// ---------- Vorschläge in der Adressleiste ----------
// Die Oberfläche liegt normalerweise unter den Webseiten. Für die Vorschlagsliste kommt sie kurz nach oben.
function setOverlay(W, on) {
  if (!!W.overlay === on) return;
  W.overlay = on;
  // addChildView mit einer schon vorhandenen Ansicht sortiert nur um (kein Entfernen, sonst verliert die Adressleiste den Fokus)
  if (on) W.win.contentView.addChildView(W.ui);
  else for (const v of [...W.tabs.map(t => t.view), ...Object.keys(apps).filter(k => appHost[k] === W).map(k => apps[k])]) W.win.contentView.addChildView(v);
}
function suggest(W, q) {
  q = String(q || '').trim().slice(0, 200);
  if (!q) return [];
  const low = q.toLowerCase(), words = low.split(/\s+/).filter(Boolean);
  const out = [], seen = new Set();
  const strip = u => u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  const score = (url, title) => {
    const u = strip(url).toLowerCase(), t = (title || '').toLowerCase();
    if (!words.every(w => u.includes(w) || t.includes(w))) return 0;
    let s = 1;
    if (u.startsWith(low)) s += 6; else if (u.split('/')[0].includes(low)) s += 3;
    if (t.startsWith(low)) s += 2;
    return s;
  };
  // offene Tabs (alle normalen Fenster, bzw. nur private im privaten Fenster)
  for (const o of wins) {
    if (!alive(o) || o.priv !== W.priv) continue;
    o.tabs.forEach((t, i) => {
      if (o === W && i === W.active) return;
      const wc = t.view.webContents, u = wc.getURL();
      if (!/^https?:/.test(u) || isIntern(u)) return;
      const sc = score(u, wc.getTitle());
      if (sc) { out.push({ type: 'tab', url: u, title: wc.getTitle() || u, id: t.id, s: sc + 8 }); seen.add(u); }
    });
  }
  for (const b of bookmarks) { const sc = score(b.url, b.title); if (sc && !seen.has(b.url)) { out.push({ type: 'bookmark', url: b.url, title: b.title, s: sc + 4 }); seen.add(b.url); } }
  const hist = new Map(); // URL -> { Anzahl, zuletzt, Titel }
  for (let i = history.length - 1; i >= 0 && i >= history.length - 3000; i--) {
    const h = history[i]; const m = hist.get(h.url);
    if (m) m.n++; else hist.set(h.url, { n: 1, t: h.t, title: h.title });
  }
  for (const [url, m] of hist) {
    if (seen.has(url)) continue;
    const sc = score(url, m.title);
    if (sc) out.push({ type: 'history', url, title: m.title, s: sc + Math.min(4, Math.log2(1 + m.n)) + (Date.now() - m.t < 864e5 ? 1 : 0) });
  }
  out.sort((a, b) => b.s - a.s);
  const target = toUrl(q) || '', eng = ENGINES[settings.search] ? settings.search : 'duckduckgo';
  const NAMES = { duckduckgo: 'DuckDuckGo', google: 'Google', bing: 'Bing', ecosia: 'Ecosia', startpage: 'Startpage' };
  const first = target.startsWith(ENGINES[eng]) ? { type: 'search', url: q, title: q, engine: NAMES[eng] || eng } : { type: 'go', url: niceUrl(target), title: q };
  return [first, ...out.slice(0, 7).map(({ s, ...x }) => ({ ...x, url: niceUrl(x.url) }))];
}
ipcMain.on('ui:i18n', e => { e.returnValue = LANG === 'en' ? (DICT || {}) : null; });
ipcMain.handle('ui:suggest', (e, q) => {
  const W = wins.find(x => x.ui.webContents === e.sender);
  return alive(W) ? suggest(W, q) : [];
});

// ---------- Website-Berechtigungen (Kamera, Mikrofon, Standort …) ----------
// Electron würde jeder Seite alles erlauben. Vela fragt wie Chrome nach und merkt sich die Antwort pro Seite.
let perms = {};       // Hostname -> { camera: true/false, microphone, geolocation, notifications, 'clipboard-read', midi, popups }
const savePerms = () => saveSoon('berechtigungen.json', () => perms, 200);
const PERM_TEXT = { camera: 'deine Kamera benutzen', microphone: 'dein Mikrofon benutzen', geolocation: 'deinen Standort sehen', notifications: 'dir Benachrichtigungen schicken', 'clipboard-read': 'deine Zwischenablage lesen', midi: 'MIDI-Geräte benutzen' };
const ALWAYS_OK = new Set(['fullscreen', 'clipboard-sanitized-write', 'pointerLock', 'speaker-selection', 'fileSystem']);
const isFehler = u => isIntern(u) && /^\/fehler\.html/.test(new URL(u).pathname);
function permKeys(permission, details = {}) {
  if (permission === 'media') {
    const t = details.mediaTypes || (details.mediaType ? [details.mediaType] : []), k = [];
    if (t.includes('video')) k.push('camera');
    if (t.includes('audio')) k.push('microphone');
    return k.length ? k : null;
  }
  if (permission === 'midi' || permission === 'midiSysex') return ['midi'];
  if (['geolocation', 'notifications', 'clipboard-read'].includes(permission)) return [permission];
  return null; // alles andere (USB, Bildschirm aufnehmen, …) wird abgelehnt
}
function onPermissionRequest(wc, permission, callback, details = {}) {
  const url = details.requestingUrl || (wc && !wc.isDestroyed() ? wc.getURL() : '');
  if (ALWAYS_OK.has(permission)) return callback(true);
  if (isIntern(url)) return callback(permission === 'clipboard-read');
  if (permission === 'openExternal') {
    const ext = String(details.externalURL || '');
    const scheme = (/^([a-z][a-z0-9+.-]*):/i.exec(ext) || [])[1] || '';
    if (!scheme || /^(javascript|data|file|vbscript|ms-msdt|search-ms|ms-officecmd)$/i.test(scheme)) return callback(false);
    return ask(wc, { kind: 'external', text: T('{0} möchte ein Programm auf deinem PC öffnen ({1}:).', hostOf(url) || T('Diese Seite'), scheme), buttons: [T('Öffnen'), T('Abbrechen')] }, c => callback(c === 0));
  }
  const keys = permKeys(permission, details), host = hostOf(url);
  if (!keys || !host) return callback(false);
  const saved = perms[host] || {};
  if (keys.some(k => saved[k] === false)) return callback(false);
  const open = keys.filter(k => saved[k] !== true);
  if (!open.length) return callback(true);
  ask(wc, { kind: 'perm', text: T('{0} möchte {1}.', host, open.map(k => T(PERM_TEXT[k])).join(T(' und '))), buttons: [T('Erlauben'), T('Blockieren')] }, c => {
    if (c === 0 || c === 1) { perms[host] = perms[host] || {}; for (const k of open) perms[host][k] = c === 0; savePerms(); pushIntern({ type: 'perms' }); }
    callback(c === 0);
  });
}
function onPermissionCheck(_wc, permission, origin, details = {}) {
  if (ALWAYS_OK.has(permission)) return true;
  if (isIntern(String(origin) + '/')) return permission === 'clipboard-read';
  const keys = permKeys(permission, details);
  const saved = perms[hostOf(origin)] || {};
  return !!keys && keys.every(k => saved[k] === true);
}

// ---------- Frage-Leiste unter der Adressleiste ----------
let nextPromptId = 1;
const curPrompt = W => W && W.prompts && W.prompts.find(p => p.wc === cur(W) || (W.panel && apps[W.panel] && appHost[W.panel] === W && apps[W.panel].webContents === p.wc));
function ask(wc, p, done) {
  if (!wc || wc.isDestroyed()) return done(-1);
  let W = wins.find(x => x.tabs.some(t => t.view.webContents === wc));
  if (!W) { const k = Object.keys(apps).find(k => apps[k].webContents === wc); if (k) W = appHost[k]; }
  if (!alive(W)) { // z. B. ein Anmelde-Popup: normales Windows-Fenster zum Fragen
    const parent = BrowserWindow.fromWebContents(wc) || undefined;
    dialog.showMessageBox(parent, { type: 'question', message: p.text, buttons: [p.buttons[1] || T('Abbrechen'), p.buttons[0]], defaultId: 0, cancelId: 0, title: 'Vela' })
      .then(r => done(r.response === 1 ? 0 : 1)).catch(() => done(-1));
    return;
  }
  let fired = false;
  p.id = nextPromptId++; p.wc = wc; p.done = c => { if (!fired) { fired = true; done(c); } };
  if (W.prompts.length > 20) W.prompts.shift().done(-1);
  W.prompts.push(p);
  layout(W); sendState(W);
}
function answerPrompt(W, id, c) {
  const p = W.prompts.find(x => x.id === id); if (!p) return;
  W.prompts = W.prompts.filter(x => x !== p);
  p.done(Number.isInteger(c) && c >= 0 && c < p.buttons.length ? c : -1);
  layout(W); sendState(W);
}
function dropPrompts(wc) { // Seite gewechselt oder Tab zu: offene Fragen ablehnen
  for (const W of wins) {
    const gone = W.prompts.filter(p => p.wc === wc);
    if (!gone.length) continue;
    W.prompts = W.prompts.filter(p => p.wc !== wc);
    gone.forEach(p => p.done(-1));
    if (alive(W)) { layout(W); sendState(W); }
  }
}

// ---------- Neue Fenster/Tabs von Webseiten (Popup-Blocker, Anmelde-Fenster) ----------
const lastInput = new WeakMap(); // wann zuletzt geklickt/getippt wurde (pro Ansicht)
function popupOptions(features) {
  const f = {};
  String(features || '').split(',').forEach(x => { const [k, v] = x.split('='); if (k) f[k.trim().toLowerCase()] = (v || '').trim(); });
  const num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, parseInt(v, 10) || d));
  return {
    width: num(f.width, 520, 320, 1400), height: num(f.height, 680, 320, 1000),
    autoHideMenuBar: true, backgroundColor: pageBg(), title: 'Vela',
    ...(fs.existsSync(ICON_FILE) ? { icon: ICON_FILE } : {}),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  };
}
function windowOpen(wc, d, W, index) {
  const u = d.url || '', from = wc.getURL(), popup = d.disposition === 'new-window';
  const web = /^https?:/i.test(u) || (popup && u === 'about:blank');
  if (!web || (isIntern(u) && !isIntern(from))) return { action: 'deny' }; // fremde Seiten dürfen Vela-Seiten nicht öffnen
  const host = hostOf(from);
  const clicked = Date.now() - (lastInput.get(wc) || 0) < 5000;
  if (!clicked && !isIntern(from) && !(perms[host] && perms[host].popups)) {
    ask(wc, { kind: 'popup', text: T('Vela hat ein Popup von {0} blockiert.', host || T('dieser Seite')), buttons: [T('Öffnen'), T('Immer erlauben'), T('Schließen')] }, c => {
      if (c === 1) { perms[host] = perms[host] || {}; perms[host].popups = true; savePerms(); pushIntern({ type: 'perms' }); }
      if ((c === 0 || c === 1) && /^https?:/i.test(u)) newTab(W, u, true, index);
    });
    return { action: 'deny' };
  }
  // Anmelde-Fenster („Mit Google anmelden“ …) als echtes kleines Fenster, damit die Seite die Antwort bekommt
  if (popup) return { action: 'allow', overrideBrowserWindowOptions: popupOptions(d.features) };
  if (/^https?:/i.test(u)) newTab(W, u, d.disposition !== 'background-tab', index);
  return { action: 'deny' };
}
// Popup-Fenster einrichten: Titel zeigt immer die echte Adresse (Schutz vor gefälschten Anmeldefenstern)
app.on('web-contents-created', (_e, wc) => {
  wc.on('input-event', (_ev, input) => { if (/^(mouseDown|rawKeyDown|keyDown|gestureTap|touchStart)$/.test(input.type)) lastInput.set(wc, Date.now()); });
  wc.on('will-navigate', (e, u) => { if (isIntern(u) && !isIntern(wc.getURL()) && wc.getURL()) e.preventDefault(); });
  wc.on('will-redirect', (e, u) => { if (isIntern(u)) e.preventDefault(); });
  wc.on('did-create-window', (win) => {
    win.setMenu(null);
    const pw = win.webContents;
    const title = () => { if (!win.isDestroyed()) win.setTitle(`${hostOf(pw.getURL()) || 'Popup'} – ${pw.getTitle() || 'Vela'}`); };
    pw.on('page-title-updated', e => { e.preventDefault(); title(); });
    pw.on('did-navigate', title);
    pw.setWindowOpenHandler(d => windowOpen(pw, d, winOf(wc)));
  });
});

// ---------- Seitenleisten-Apps (YouTube Music, Discord, WhatsApp, Notizen, Passwort-Tresor) ----------
const pwManager = () => PW_MANAGERS[settings.pwManager] || PW_MANAGERS['bitwarden-eu'];
const APP_URLS = {
  ytm: 'https://music.youtube.com/', dc: 'https://discord.com/app', wa: 'https://web.whatsapp.com/',
  notes: () => startOrigin + '/notizen.html',
  pw: () => pwManager().url
};
function ensureApp(key, W) {
  if (apps[key] || !APP_URLS[key]) return;
  // Der Tresor bekommt einen eigenen, abgeschotteten Speicher (eigene Cookies, kein Werbeblocker dazwischen).
  const extra = key === 'notes' ? { preload: path.join(__dirname, 'preload-start.js') } : key === 'pw' ? { partition: 'persist:tresor' } : {};
  const v = new WebContentsView({ webPreferences: safePrefs(extra) });
  v.setBackgroundColor(pageBg());
  apps[key] = v; appHost[key] = W;
  W.win.contentView.addChildView(v);
  const wc = v.webContents;
  wireContents(wc);
  wc.setWindowOpenHandler(d => windowOpen(wc, d, appHost[key] && !appHost[key].priv ? appHost[key] : normalW()));
  if (key === 'ytm') wc.on('did-stop-loading', applyVolume);
  if (key === 'notes') wc.on('did-finish-load', pushNotesHost);
  const u = APP_URLS[key];
  wc.loadURL(typeof u === 'function' ? u() : u);
}
function togglePanel(W, key) {
  if (W.panel === key) W.panel = '';
  else {
    W.panel = key;
    if (!apps[key]) ensureApp(key, W);
    else if (appHost[key] !== W) { // App steckt in einem anderen Fenster: herüberholen
      const host = appHost[key];
      if (alive(host)) { try { host.win.contentView.removeChildView(apps[key]); } catch {} if (host.panel === key) host.panel = ''; }
      W.win.contentView.addChildView(apps[key]); appHost[key] = W;
      if (alive(host)) { layout(host); sendState(host); }
    }
  }
  layout(W); sendState(W);
  if (key === 'notes') pushNotesHost();
}
function applyVolume() {
  const v = apps.ytm; if (!v) return;
  const wc = v.webContents;
  wc.setAudioMuted(settings.muted);
  const vol = Math.min(1, Math.max(0, settings.volume));
  wc.executeJavaScript(`(()=>{window.__lfVol=${vol};document.querySelectorAll('video,audio').forEach(m=>{m.volume=${vol}});
    if(!window.__lfHook){window.__lfHook=1;const set=e=>{const m=e.target;if(m&&'volume' in m&&Math.abs(m.volume-window.__lfVol)>0.001)m.volume=window.__lfVol};
    document.addEventListener('play',set,true);document.addEventListener('loadedmetadata',set,true);}})()`).catch(() => {});
}
// Notizen-Fenster wissen lassen, welche Seite gerade offen ist
function pushNotesHost() {
  const v = apps.notes; if (!v || v.webContents.isDestroyed()) return;
  const w = cur(appHost.notes); const u = w ? w.getURL() : '';
  v.webContents.send('intern:push', { type: 'notes-host', host: isIntern(u) ? '' : hostOf(u), title: w && !isIntern(u) ? w.getTitle() : '' });
}

// ---------- Sicherheits-Updates ----------
// Vela schaut regelmäßig nach, ob es für seinen Chromium-Motor (Electron) eine neuere Version gibt.
const cmpVer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
// Zwei Wege:
//  • Veröffentlichte Version (quelle.json enthält "release": true): fertige neue Versionen kommen von GitHub
//    (electron-updater lädt sie im Hintergrund, installiert beim Neustart).
//  • Selbst gebaute Version auf dem Entwickler-PC: baut sich mit werkzeuge/aktualisieren.bat selbst neu.
const QUELLE = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'quelle.json'), 'utf8')); } catch { return {}; } })();
const isRelease = () => app.isPackaged && QUELLE.release === true;
let updater = null;
function setupReleaseUpdates() {
  const { autoUpdater } = require('electron-updater');
  updater = autoUpdater;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true; // wer Vela einfach schließt, bekommt das Update beim nächsten Start
  autoUpdater.logger = null;
  const set = x => { updateInfo = { mode: 'release', current: app.getVersion(), latest: '', pct: 0, error: '', ...(updateInfo || {}), ...x }; sendAll(); pushIntern({ type: 'update' }); };
  autoUpdater.on('checking-for-update', () => set({ state: 'checking', error: '' }));
  autoUpdater.on('update-available', i => set({ state: 'downloading', latest: i.version, pct: 0 }));
  autoUpdater.on('download-progress', p => set({ state: 'downloading', pct: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', i => set({ state: 'ready', latest: i.version, pct: 100 }));
  autoUpdater.on('update-not-available', () => set({ state: 'current', latest: '', checked: Date.now() }));
  autoUpdater.on('error', () => set({ state: 'error', error: 'Keine Verbindung zum Update-Server.', checked: Date.now() }));
}
async function checkUpdate() {
  if (isRelease()) {
    if (!updater) setupReleaseUpdates();
    if (!updateInfo || updateInfo.state !== 'downloading') { try { await updater.checkForUpdates(); } catch { /* steht schon im error-Ereignis */ } }
    return updateInfo;
  }
  try {
    const r = await fetch('https://registry.npmjs.org/-/package/electron/dist-tags', { signal: AbortSignal.timeout(15000) });
    const tags = await r.json();
    const now = process.versions.electron, major = now.split('.')[0];
    const same = tags[`${major}-x-y`], newest = tags.latest;
    const ok = v => typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v);
    updateInfo = {
      current: now,
      latest: ok(same) && cmpVer(same, now) > 0 ? same : '',
      newMajor: ok(newest) && +newest.split('.')[0] > +major ? newest : '',
      checked: Date.now(), error: ''
    };
  } catch (err) {
    updateInfo = { ...(updateInfo || { current: process.versions.electron, latest: '', newMajor: '' }), error: 'Keine Verbindung zum Update-Server.', checked: Date.now() };
  }
  sendAll(); pushIntern({ type: 'update' });
  return updateInfo;
}
function sourceDir() {
  let dir = __dirname;
  if (app.isPackaged) { try { dir = JSON.parse(fs.readFileSync(path.join(__dirname, 'quelle.json'), 'utf8')).dir; } catch { return ''; } }
  return dir && fs.existsSync(path.join(dir, 'werkzeuge', 'aktualisieren.bat')) && fs.existsSync(path.join(dir, 'package.json')) ? dir : '';
}
async function runUpdate(W) {
  if (isRelease()) { // fertiges Update von GitHub: Vela neu starten
    if (!updater || !updateInfo || updateInfo.state !== 'ready') return { ok: false, msg: 'Es gibt gerade kein Update.' };
    quitting = true; saveSession();
    setImmediate(() => updater.quitAndInstall(true, true));
    return { ok: true, msg: 'Update startet …' };
  }
  const v = updateInfo && updateInfo.latest;
  if (!v || !/^\d+\.\d+\.\d+$/.test(v)) return { ok: false, msg: 'Es gibt gerade kein Update.' };
  const src = sourceDir();
  if (!src) return { ok: false, msg: 'Der Vela-Ordner (Desktop\\Vela) wurde nicht gefunden.' };
  const r = await dialog.showMessageBox(alive(W) ? W.win : undefined, {
    type: 'question', buttons: [T('Später'), T('Jetzt aktualisieren')], defaultId: 1, cancelId: 0,
    title: T('Sicherheits-Update'), message: T('Sicherheits-Update für den Chromium-Motor installieren?'),
    detail: `Electron ${process.versions.electron} → ${v}\n\n` + T('Vela schließt sich, baut sich in einem Fenster neu und startet danach von selbst wieder. Das dauert ein paar Minuten.') + '\n' + T('Deine Tabs, Lesezeichen und Einstellungen bleiben erhalten.')
  });
  if (r.response !== 1) return { ok: false, msg: '' };
  const bat = path.join(src, 'werkzeuge', 'aktualisieren.bat');
  const mode = app.isPackaged ? 'installer' : 'ordner';
  const line = `"start "Vela-Update" "${bat}" ${v} ${mode} ${process.pid}"`;
  spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', line], { cwd: src, detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
  setTimeout(() => app.quit(), 400);
  return { ok: true, msg: 'Update startet …' };
}

const updateReady = () => !!(updateInfo && updateInfo.latest && (updateInfo.mode !== 'release' || updateInfo.state === 'ready'));

// ---------- Menüs ----------
function zoom(W, delta) {
  const w = cur(W); if (!w) return;
  const z = delta === 0 ? 1 : Math.min(3, Math.max(0.3, Math.round((w.getZoomFactor() + delta) * 10) / 10));
  w.setZoomFactor(z); sendState(W);
}
function mainMenu(W) {
  const z = cur(W) ? Math.round(cur(W).getZoomFactor() * 100) : 100;
  const t = [
    { label: T('Neuer Tab'), accelerator: 'Ctrl+T', click: () => newTab(W) },
    { label: T('Neues Fenster'), accelerator: 'Ctrl+N', click: () => createWindow() },
    { label: T('Neues privates Fenster'), accelerator: 'Ctrl+Shift+N', click: () => createWindow({ priv: true }) },
    { label: T('Zuletzt geschlossen'), submenu: closedMenu(W) },
    { type: 'separator' },
    { label: T('Auf der Seite suchen …'), accelerator: 'Ctrl+F', click: () => findOpen(W) },
    { label: T('Drucken …'), accelerator: 'Ctrl+P', enabled: !!cur(W), click: () => printPage(W) },
    { label: T('Als PDF speichern …'), enabled: !!cur(W), click: () => savePdf(W) },
    { type: 'separator' },
    { label: T('Lesezeichen'), click: () => openPage(W, 'lesezeichen') },
    { label: T('Verlauf'), click: () => openPage(W, 'verlauf') },
    { label: T('Downloads'), click: () => openPage(W, 'downloads') },
    { label: T('Passwort-Tresor'), click: () => togglePanel(W, 'pw') },
    { label: T('Einstellungen'), click: () => openPage(W, 'einstellungen') },
    { type: 'separator' },
    { label: T('Zoom: {0} %', z), enabled: false },
    { label: T('Vergrößern'), accelerator: 'Ctrl+Plus', click: () => zoom(W, 0.1) },
    { label: T('Verkleinern'), accelerator: 'Ctrl+-', click: () => zoom(W, -0.1) },
    { label: T('Zoom zurücksetzen'), accelerator: 'Ctrl+0', click: () => zoom(W, 0) },
    { label: T('Vollbild'), accelerator: 'F11', click: () => W.win.setFullScreen(!W.win.isFullScreen()) },
    { type: 'separator' }
  ];
  if (updateReady()) t.push({ label: '⬆  ' + T(isRelease() ? 'Update installieren – Vela {0} (Neustart)' : 'Sicherheits-Update installieren ({0})', updateInfo.latest), click: () => runUpdate(W) }, { type: 'separator' });
  t.push({ label: T('Seite untersuchen (Entwickler)'), accelerator: 'F12', click: () => cur(W) && cur(W).toggleDevTools() },
    { label: T('Beenden'), click: () => app.quit() });
  return Menu.buildFromTemplate(t);
}
function contextMenu(wc, p) {
  const W = winOf(wc);
  const t = [];
  if (p.linkURL && /^https?:/.test(p.linkURL)) {
    t.push({ label: T('Link in neuem Tab öffnen'), click: () => newTab(W, p.linkURL, false) },
      { label: T('Link in neuem Fenster öffnen'), click: () => createWindow({ url: p.linkURL }) },
      { label: T('Link in privatem Fenster öffnen'), click: () => { const P = wins.find(x => alive(x) && x.priv); if (P) { newTab(P, p.linkURL); P.win.focus(); } else createWindow({ url: p.linkURL, priv: true }); } },
      { label: T('Link-Adresse kopieren'), click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
  }
  if (p.mediaType === 'image' && p.srcURL) {
    t.push({ label: T('Bild in neuem Tab öffnen'), click: () => newTab(W, p.srcURL, false) }, { label: T('Bild speichern …'), click: () => wc.downloadURL(p.srcURL) }, { label: T('Bildadresse kopieren'), click: () => clipboard.writeText(p.srcURL) }, { type: 'separator' });
  }
  if (p.isEditable) t.push({ label: T('Ausschneiden'), role: 'cut' }, { label: T('Kopieren'), role: 'copy' }, { label: T('Einfügen'), role: 'paste' }, { label: T('Alles auswählen'), role: 'selectAll' }, { type: 'separator' });
  else if (p.selectionText && p.selectionText.trim()) {
    const s = p.selectionText.trim().slice(0, 60);
    t.push({ label: T('Kopieren'), role: 'copy' }, { label: T('Suchen nach „{0}“', s.length > 30 ? s.slice(0, 30) + '…' : s), click: () => newTab(W, toUrl(s)) }, { type: 'separator' });
  }
  t.push({ label: T('Zurück'), enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
    { label: T('Vor'), enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() },
    { label: T('Neu laden'), click: () => wc.reload() });
  if (allTabs().some(x => x.view.webContents === wc) && /^https?:/.test(wc.getURL()) && !isIntern(wc.getURL())) {
    t.push({ label: T(bookmarks.some(b => b.url === wc.getURL()) ? 'Lesezeichen entfernen' : 'Lesezeichen setzen'), click: () => toggleBookmark(W) });
  }
  t.push({ type: 'separator' }, { label: T('Untersuchen'), click: () => wc.inspectElement(p.x, p.y) });
  Menu.buildFromTemplate(t).popup(alive(W) ? { window: W.win } : {});
}

// ---------- Tastenkürzel und Rechtsklick für jede Ansicht ----------
function wireContents(wc) {
  wc.on('context-menu', (_e, p) => {
    const W = winOf(wc);
    if (!W || wc !== W.ui.webContents || p.isEditable) contextMenu(wc, p);
  });
  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const W = winOf(wc); if (!alive(W)) return;
    const k = input.key.toLowerCase(), ctrl = input.control || input.meta, c = cur(W);
    let hit = true;
    if (ctrl && input.shift && k === 't') reopenClosed(W);
    else if (ctrl && k === 't') newTab(W);
    else if (ctrl && input.shift && k === 'n') createWindow({ priv: true });
    else if (ctrl && k === 'n') createWindow();
    else if (ctrl && k === 'p' && !input.shift) printPage(W);
    else if (ctrl && k === 'w') closeTab(W, W.active);
    else if (ctrl && k === 'f') findOpen(W);
    else if (k === 'f3') { if (W.find.open && W.find.text) runFind(W, false, !input.shift); else findOpen(W); }
    else if (ctrl && k === 'd') toggleBookmark(W);
    else if (ctrl && k === 'h') openPage(W, 'verlauf');
    else if (ctrl && k === 'j') openPage(W, 'downloads');
    else if (ctrl && input.shift && k === 'o') openPage(W, 'lesezeichen');
    else if (ctrl && k === 'l') { W.ui.webContents.focus(); W.ui.webContents.send('focus-url'); }
    else if ((ctrl && k === 'r') || k === 'f5') c && c.reload();
    else if (ctrl && k === 'tab') switchTab(W, (W.active + (input.shift ? W.tabs.length - 1 : 1)) % W.tabs.length);
    else if (ctrl && (k === '+' || k === '=')) zoom(W, 0.1);
    else if (ctrl && k === '-') zoom(W, -0.1);
    else if (ctrl && k === '0') zoom(W, 0);
    else if (input.alt && k === 'arrowleft') c && c.navigationHistory.canGoBack() && c.navigationHistory.goBack();
    else if (input.alt && k === 'arrowright') c && c.navigationHistory.canGoForward() && c.navigationHistory.goForward();
    else if (k === 'f11') W.win.setFullScreen(!W.win.isFullScreen());
    else if (k === 'f12') c && c.toggleDevTools();
    else hit = false;
    if (hit) e.preventDefault();
  });
}

// ---------- Befehle von der Oberfläche ----------
ipcMain.on('ui', (e, cmd, arg) => {
  const W = wins.find(x => x.ui.webContents === e.sender); // nur die eigene Oberfläche
  if (!alive(W)) return;
  const c = cur(W);
  switch (cmd) {
    case 'go': { const u = toUrl(arg); if (u && c) { c.loadURL(u); c.focus(); } break; }
    case 'back': c && c.navigationHistory.canGoBack() && c.navigationHistory.goBack(); break;
    case 'forward': c && c.navigationHistory.canGoForward() && c.navigationHistory.goForward(); break;
    case 'reload': c && (c.isLoading() ? c.stop() : c.reload()); break;
    case 'home': c && c.loadURL(startOrigin + '/'); break;
    case 'new-tab': newTab(W); break;
    case 'new-window': createWindow(); break;
    case 'reopen': reopenClosed(W); break;
    case 'suggest-open': setOverlay(W, !!arg); return;
    case 'switch-to': { // Vorschlag „Zu Tab wechseln“
      const id = +arg, o = wins.find(x => alive(x) && x.tabs.some(t => t.id === id));
      if (o) { switchTab(o, o.tabs.findIndex(t => t.id === id)); o.win.focus(); }
      break;
    }
    case 'close-tab': closeTab(W, +arg); break;
    case 'switch-tab': if (+arg !== W.active) switchTab(W, +arg); break;
    case 'move-tab': if (Array.isArray(arg)) moveTab(W, +arg[0], +arg[1]); break;
    case 'tab-out': tabOut(W, +arg); break;
    case 'bookmark': toggleBookmark(W); break;
    case 'page': if (PAGES[arg]) openPage(W, arg); break;
    case 'panel': if (APP_URLS[arg]) togglePanel(W, arg); break;
    case 'volume': settings.volume = Math.min(1, Math.max(0, +arg || 0)); settings.muted = false; applyVolume(); saveSettings(); break;
    case 'mute': settings.muted = !settings.muted; applyVolume(); saveSettings(); break;
    case 'menu': mainMenu(W).popup({ window: W.win, x: Math.round(+arg || 0), y: TOP_H - 4 }); break;
    case 'find': W.find.text = String(arg || '').slice(0, 300); runFind(W, true); break;
    case 'find-next': runFind(W, false, +arg >= 0); break;
    case 'find-close': findClose(W); return;
    case 'prompt': if (arg && typeof arg === 'object') answerPrompt(W, +arg.id, +arg.c); return;
    case 'update': runUpdate(W); break;
  }
  sendState(W);
});

// ---------- Schnittstelle für die eigenen Seiten ----------
const fromIntern = e => e.senderFrame && isIntern(e.senderFrame.url);

ipcMain.handle('start:load', e => {
  if (!fromIntern(e)) return null;
  return { data: readJson('startseite.json', null), thumbs, hasVideo: ['.mp4', '.webm'].some(x => fs.existsSync(VIDEO_BASE() + x)), accent: settings.accent };
});
ipcMain.handle('start:save', (e, data) => {
  if (!fromIntern(e) || JSON.stringify(data).length > 30e6) return false;
  return writeJson('startseite.json', data);
});
ipcMain.handle('start:video', async (e, f) => {
  if (!fromIntern(e) || typeof f !== 'string') return { ok: false, msg: 'Kein Video.' };
  const ext = path.extname(f).toLowerCase();
  if (!['.mp4', '.webm'].includes(ext)) return { ok: false, msg: 'Bitte eine MP4- oder WebM-Datei nehmen.' };
  try {
    if (fs.statSync(f).size > 1024 ** 3) return { ok: false, msg: 'Das Video ist größer als 1 GB.' };
    ['.mp4', '.webm'].forEach(x => { try { fs.unlinkSync(VIDEO_BASE() + x); } catch {} });
    await fs.promises.copyFile(f, VIDEO_BASE() + ext);
    return { ok: true };
  } catch { return { ok: false, msg: 'Das Video konnte nicht kopiert werden.' }; }
});

const str = (v, max = 500) => String(v == null ? '' : v).slice(0, max);
ipcMain.handle('intern', async (e, name, args = []) => {
  if (!fromIntern(e)) return null;
  const [a, b] = args;
  const W = winOf(e.sender);
  switch (name) {
    // Lesezeichen
    case 'bookmarks:list': return bookmarks;
    case 'bookmarks:update': {
      const bm = bookmarks.find(x => x.id === a); if (!bm || !b) return false;
      if (b.title != null) bm.title = str(b.title, 200) || bm.url;
      if (b.folder != null) bm.folder = str(b.folder, 60).trim() || 'Lesezeichen';
      writeJson('lesezeichen.json', bookmarks); pushIntern({ type: 'bookmarks' }); return true;
    }
    case 'bookmarks:remove': bookmarks = bookmarks.filter(x => x.id !== a); writeJson('lesezeichen.json', bookmarks); sendAll(); pushIntern({ type: 'bookmarks' }); return true;
    case 'bookmarks:toStart': {
      const bm = bookmarks.find(x => x.id === a); if (!bm) return false;
      const d = readJson('startseite.json', {}) || {};
      if (!Array.isArray(d.tiles)) return { ok: false, msg: 'Öffne zuerst einmal die Startseite.' };
      if (d.tiles.some(t => t.u === bm.url)) return { ok: true, msg: 'Ist schon auf der Startseite.' };
      d.tiles.push({ n: bm.title.slice(0, 24), u: bm.url, c: settings.accent, img: '' });
      writeJson('startseite.json', d); return { ok: true, msg: 'Zur Startseite hinzugefügt.' };
    }
    // Verlauf
    case 'history:list': {
      const q = str(a, 200).toLowerCase();
      const out = [];
      for (let i = history.length - 1; i >= 0 && out.length < 1500; i--) {
        const h = history[i];
        if (!q || h.url.toLowerCase().includes(q) || (h.title || '').toLowerCase().includes(q)) out.push(h);
      }
      return out;
    }
    case 'history:remove': history = history.filter(h => !(h.t === a && h.url === b)); saveSoon('verlauf.json', () => history, 200); return true;
    case 'history:clear': history = []; writeJson('verlauf.json', history); return true;
    // Downloads
    case 'downloads:list': return downloads;
    case 'downloads:open': {
      const d = downloads.find(x => x.id === a); if (!d || d.state !== 'completed' || !fs.existsSync(d.path)) return { ok: false, msg: 'Die Datei gibt es nicht mehr.' };
      if (RISKY.test(d.path)) {
        const r = await dialog.showMessageBox(alive(W) ? W.win : undefined, { type: 'warning', buttons: [T('Abbrechen'), T('Trotzdem öffnen')], defaultId: 0, cancelId: 0, title: T('Programm ausführen?'), message: T('„{0}“ ist ein Programm oder Skript.', d.name), detail: T('Öffne es nur, wenn du der Quelle wirklich vertraust. Programme aus dem Internet können deinen PC beschädigen.') });
        if (r.response !== 1) return { ok: false, msg: '' };
      }
      const err = await shell.openPath(d.path); return { ok: !err, msg: err };
    }
    case 'downloads:show': { const d = downloads.find(x => x.id === a); if (d && d.path && fs.existsSync(d.path)) shell.showItemInFolder(d.path); return true; }
    case 'downloads:cancel': { const it = items.get(a); if (it) it.cancel(); return true; }
    case 'downloads:remove': downloads = downloads.filter(x => x.id !== a || x.state === 'progressing'); writeJson('downloads.json', downloads); pushIntern({ type: 'downloads' }); return true;
    case 'downloads:clear': downloads = downloads.filter(x => x.state === 'progressing'); writeJson('downloads.json', downloads); pushIntern({ type: 'downloads' }); return true;
    // Einstellungen
    case 'settings:get': {
      const { windows, ...rest } = settings;
      return {
        ...rest, engines: Object.keys(ENGINES), accents: ACCENTS, blocked: blockedCount,
        pwManagers: Object.entries(PW_MANAGERS).map(([id, m]) => ({ id, name: T(m.name) })), langNow: LANG,
        update: updateInfo, canUpdate: isRelease() ? !!(updateInfo && updateInfo.state === 'ready') : !!sourceDir(), release: isRelease(),
        versions: { vela: app.getVersion(), chromium: process.versions.chrome, electron: process.versions.electron },
        homepage: (() => { try { const h = require('./package.json').homepage; return /^https:\/\/[a-z0-9-]+\.github\.io\//i.test(h) && !h.includes('VELA_GITHUB_OWNER') ? h : ''; } catch { return ''; } })(),
        downloadDir: app.getPath('downloads')
      };
    }
    case 'settings:set': {
      const ok = { search: v => ENGINES[v], accent: v => ACCENTS.includes(v), theme: v => THEMES.includes(v), restoreTabs: v => typeof v === 'boolean', clearHistoryOnExit: v => typeof v === 'boolean', askDownload: v => typeof v === 'boolean', adblock: v => typeof v === 'boolean', pwManager: v => !!PW_MANAGERS[v], lang: v => LANGS.includes(v) };
      if (!ok[a] || !ok[a](b)) return false;
      if (a === 'adblock') await setAdblock(b); else { settings[a] = b; saveSettings(); }
      if (a === 'theme') nativeTheme.themeSource = b;
      if (a === 'pwManager' && apps.pw) apps.pw.webContents.loadURL(pwManager().url);
      if (a === 'lang') { // Sprache sofort umschalten: Oberflächen und eigene Seiten neu laden
        pickLang();
        for (const W of wins) if (alive(W)) { W.ui.webContents.reload(); W.tabs.forEach(t => { if (isIntern(t.view.webContents.getURL())) t.view.webContents.reload(); }); }
        if (apps.notes) apps.notes.webContents.reload();
        return true;
      }
      sendAll(); pushIntern({ type: 'settings' }); return true;
    }
    case 'data:clearBrowsing':
      for (const s of [session.defaultSession, session.fromPartition('persist:tresor')]) { await s.clearStorageData(); await s.clearCache(); }
      return true;
    case 'panel:open': if (APP_URLS[a] && alive(W) && W.panel !== a) togglePanel(W, a); return true;
    // Sicherheits-Updates
    case 'update:check': return checkUpdate();
    case 'update:run': return runUpdate(W);
    // Notizen
    case 'notes:get': return notes;
    case 'notes:set': {
      const h = str(a, 200); if (!h) return false;
      const text = str(b, 20000);
      if (text.trim()) notes[h] = text; else delete notes[h];
      saveSoon('notizen.json', () => notes, 400); return true;
    }
    case 'notes:current': { pushNotesHost(); return true; }
    // Website-Berechtigungen
    case 'perms:list': return perms;
    case 'perms:remove': {
      const h = str(a, 200);
      if (perms[h]) { if (b) delete perms[h][str(b, 40)]; else delete perms[h]; if (perms[h] && !Object.keys(perms[h]).length) delete perms[h]; savePerms(); }
      return perms;
    }
  }
  return null;
});

// ---------- Start und Ende ----------
// Nur ein Vela gleichzeitig: ein zweiter Start öffnet stattdessen ein neues Fenster.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (startOrigin) { const W = createWindow(); W.win.focus(); } });

app.whenReady().then(async () => {
  if (!gotLock) return;
  const port = await startServer();
  startOrigin = 'http://127.0.0.1:' + port;
  settings = { ...settings, ...readJson('einstellungen.json', {}) };
  if (!ACCENTS.includes(settings.accent)) settings.accent = ACCENTS[0]; // alte Neon-Farben -> ruhiges Blau
  if (!THEMES.includes(settings.theme)) settings.theme = 'system';
  pickLang();
  nativeTheme.themeSource = settings.theme;
  nativeTheme.on('updated', recolor);
  if (!PW_MANAGERS[settings.pwManager]) settings.pwManager = 'bitwarden-eu';
  bookmarks = readJson('lesezeichen.json', []);
  history = readJson('verlauf.json', []);
  downloads = readJson('downloads.json', []).map(d => d.state === 'progressing' ? { ...d, state: 'interrupted' } : d);
  notes = readJson('notizen.json', {});
  perms = readJson('berechtigungen.json', {}) || {};
  thumbs = readJson('vorschau.json', {});

  prepSession(session.defaultSession);
  prepSession(session.fromPartition('persist:tresor'));
  if (settings.adblock) setAdblock(true);

  // Fenster und Tabs vom letzten Mal wiederherstellen (auch das alte Format aus 0.2)
  let saved = Array.isArray(settings.windows) && settings.windows.length ? settings.windows
    : Array.isArray(settings.openTabs) && settings.openTabs.length ? [{ tabs: settings.openTabs, active: settings.activeTab, panel: settings.panel }] : [];
  const firstPanel = saved[0] && APP_URLS[saved[0].panel] ? saved[0].panel : (APP_URLS[settings.panel] ? settings.panel : '');
  saved = settings.restoreTabs ? saved.slice(0, 8).map(w => ({
    urls: (Array.isArray(w.tabs) ? w.tabs : []).map(toUrl).filter(Boolean).slice(0, 40),
    active: +w.active || 0, panel: APP_URLS[w.panel] ? w.panel : '', bounds: onScreen(w.bounds), max: !!w.max
  })).filter(w => w.urls.length) : [];
  if (!saved.length) saved = [{ panel: firstPanel }];
  saved.forEach(o => createWindow(o));
  if (wins[0]) wins[0].win.focus();

  setInterval(sendAll, 4000); // RAM und Werbeblocker-Zähler auffrischen
  setTimeout(checkUpdate, 15000);
  setInterval(checkUpdate, 6 * 3600e3);
});
app.on('before-quit', () => { if (!quitting) { quitting = true; if (wins.some(alive)) saveSession(); } });
app.on('window-all-closed', () => app.quit());
