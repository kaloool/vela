// Brücke nur für die eigenen Seiten (Startseite, Lesezeichen, Verlauf, Downloads, Einstellungen, Notizen).
// Fremde Webseiten bekommen hiervon nichts. Der Hauptprozess prüft zusätzlich jeden Aufruf.
const { contextBridge, ipcRenderer, webUtils } = require('electron');

if (location.protocol === 'http:' && location.hostname === '127.0.0.1') {
  contextBridge.exposeInMainWorld('startseite', {
    load: () => ipcRenderer.invoke('start:load'),
    save: data => ipcRenderer.invoke('start:save', data),
    video: file => ipcRenderer.invoke('start:video', webUtils.getPathForFile(file))
  });
  contextBridge.exposeInMainWorld('vela', {
    call: (name, ...args) => ipcRenderer.invoke('intern', name, args),
    on: cb => ipcRenderer.on('intern:push', (_e, msg) => cb(msg))
  });
}
