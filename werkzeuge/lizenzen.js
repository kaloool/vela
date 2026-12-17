// Sammelt die Lizenztexte aller Bausteine, die in Vela mitgeliefert werden (ohne Entwickler-Werkzeuge),
// in DRITTANBIETER-LIZENZEN.txt. Chromium/Electron bringen ihre eigenen Lizenzdateien mit.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const dir = path.resolve(__dirname, '..');
const list = JSON.parse(execSync('npm ls --omit=dev --all --json', { cwd: dir, encoding: 'utf8', maxBuffer: 64e6 }));
const seen = new Map();
(function walk(deps) {
  for (const [name, info] of Object.entries(deps || {})) {
    if (!info || !info.version) continue;
    const key = name + '@' + info.version;
    if (!seen.has(key)) seen.set(key, name);
    walk(info.dependencies);
  }
})(list.dependencies);
let out = 'Vela enthält die folgenden Open-Source-Bausteine. Danke an alle Autorinnen und Autoren!\n' +
  'Vela includes the following open source components. Thanks to all authors!\n\n' +
  'Chromium und Electron: siehe LICENSES.chromium.html und LICENSE.electron.txt im Programmordner.\n\n';
for (const [key, name] of [...seen].sort()) {
  const pdir = path.join(dir, 'node_modules', name);
  let pkg = {}; try { pkg = JSON.parse(fs.readFileSync(path.join(pdir, 'package.json'), 'utf8')); } catch { /* fehlt */ }
  const lic = typeof pkg.license === 'string' ? pkg.license : (pkg.license && pkg.license.type) || 'siehe Paket';
  const file = fs.existsSync(pdir) ? fs.readdirSync(pdir).find(f => /^(licen[cs]e|copying)(\.|$)/i.test(f)) : null;
  out += '='.repeat(72) + `\n${key}  (${lic})\n` + (pkg.homepage ? pkg.homepage + '\n' : '') + '='.repeat(72) + '\n';
  out += file ? fs.readFileSync(path.join(pdir, file), 'utf8').trim() + '\n\n' : `(Lizenz: ${lic})\n\n`;
}
fs.writeFileSync(path.join(dir, 'DRITTANBIETER-LIZENZEN.txt'), out);
console.log(`Lizenzen von ${seen.size} Bausteinen gesammelt.`);
