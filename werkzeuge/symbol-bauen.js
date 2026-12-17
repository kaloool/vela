// Baut aus symbol.svg das Programmsymbol build/icon.ico (und build/icon.png).
// Aufruf:  node_modules\electron\dist\electron.exe werkzeuge\symbol-bauen.js
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(__dirname, 'symbol.svg'), 'utf8');
  const pngs = [];
  const win = new BrowserWindow({ width: 256, height: 256, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden"><div id="b">${svg}</div></body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  for (const s of SIZES) {
    await win.webContents.executeJavaScript(`(()=>{const v=document.querySelector('svg');v.setAttribute('width',${s});v.setAttribute('height',${s});v.style.display='block'})()`);
    await new Promise(r => setTimeout(r, 250));
    let img = await win.webContents.capturePage({ x: 0, y: 0, width: s, height: s });
    if (img.getSize().width !== s) img = img.resize({ width: s, height: s, quality: 'best' });
    pngs.push({ s, buf: img.toPNG() });
  }
  win.destroy();
  // ICO-Datei: Kopf + Verzeichnis + PNG-Bilder
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + 16 * i;
    head.writeUInt8(p.s >= 256 ? 0 : p.s, o); head.writeUInt8(p.s >= 256 ? 0 : p.s, o + 1);
    head.writeUInt8(0, o + 2); head.writeUInt8(0, o + 3);
    head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(p.buf.length, o + 8); head.writeUInt32LE(off, o + 12);
    off += p.buf.length;
  });
  const out = path.join(__dirname, '..', 'build');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'icon.ico'), Buffer.concat([head, ...pngs.map(p => p.buf)]));
  fs.writeFileSync(path.join(out, 'icon.png'), pngs[pngs.length - 1].buf);
  console.log('Symbol gebaut:', SIZES.join(', '));
  app.quit();
});
