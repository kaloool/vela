// Einmalig: Vela für GitHub vorbereiten.
//   node werkzeuge/github-einrichten.js DEIN-GITHUB-NAME
// Trägt deinen GitHub-Namen überall ein, legt das Git-Archiv an und macht den ersten Commit.
// Hochladen (git push) musst du danach selbst – siehe Ausgabe am Ende.
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const dir = path.resolve(__dirname, '..');
const name = (process.argv[2] || '').trim();
if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(name)) { console.error('Bitte so aufrufen: node werkzeuge/github-einrichten.js DEIN-GITHUB-NAME'); process.exit(1); }
const files = ['package.json', 'LICENSE', 'README.md', 'docs/index.html', 'docs/seite.js'];
for (const f of files) {
  const p = path.join(dir, f), s = fs.readFileSync(p, 'utf8');
  if (s.includes('VELA_GITHUB_OWNER')) { fs.writeFileSync(p, s.split('VELA_GITHUB_OWNER').join(name)); console.log('eingetragen:', f); }
}
const todo = ['docs/impressum.html', 'docs/datenschutz.html'].filter(f => fs.readFileSync(path.join(dir, f), 'utf8').includes('[['));
const git = c => execSync('git ' + c, { cwd: dir, stdio: 'inherit' });
if (!fs.existsSync(path.join(dir, '.git'))) git('init -b main');
git('add -A');
try { git('commit -m "Vela ' + require(path.join(dir, 'package.json')).version + '"'); } catch { console.log('(nichts Neues zum Speichern)'); }
try { execSync('git remote get-url origin', { cwd: dir, stdio: 'ignore' }); } catch { git(`remote add origin https://github.com/${name}/vela.git`); }
console.log(`
Fertig vorbereitet. Nächste Schritte:
  1. Auf github.com ein neues, öffentliches Repository "vela" anlegen (ohne README).
  2. git push -u origin main
  3. Auf GitHub: Settings → Pages → Branch "main", Ordner "/docs" → Save
  4. Erstes Release: git tag v${require(path.join(dir, 'package.json')).version} && git push --tags`);
if (todo.length) console.log(`\nACHTUNG: In ${todo.join(' und ')} stehen noch Platzhalter [[...]]. Vor dem Veröffentlichen der Webseite ausfüllen!`);
