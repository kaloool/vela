// Brücke zwischen der Oberfläche (Tab-Leiste, Adressleiste) und dem Hauptprozess
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lf', {
  send: (cmd, arg) => ipcRenderer.send('ui', cmd, arg),
  onState: cb => ipcRenderer.on('state', (_e, s) => cb(s)),
  onFocusUrl: cb => ipcRenderer.on('focus-url', () => cb()),
  onFocusFind: cb => ipcRenderer.on('focus-find', () => cb()),
  i18n: ipcRenderer.sendSync('ui:i18n'), // Wörterbuch (nur bei Englisch), sonst null
  suggest: q => ipcRenderer.invoke('ui:suggest', String(q || '').slice(0, 200))
});
