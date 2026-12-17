// Läuft bei GitHub jeden Tag (Sicherheits-Updates für den Chromium-Motor).
// Gibt es eine neuere Electron-Version in derselben Hauptversion, wird sie eingebaut,
// die Vela-Version um 1 erhöht und ein neues Release ausgelöst.
const fs = require('fs');
const { execSync } = require('child_process');
const run = c => execSync(c, { stdio: 'inherit' });
const out = (k, v) => { if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); console.log(`${k}=${v}`); };
const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
(async () => {
  const now = require('electron/package.json').version;
  const major = now.split('.')[0];
  const tags = await (await fetch('https://registry.npmjs.org/-/package/electron/dist-tags')).json();
  const want = tags[`${major}-x-y`];
  if (!/^\d+\.\d+\.\d+$/.test(want || '') || cmp(want, now) <= 0) { console.log(`Electron ${now} ist aktuell.`); return out('tag', ''); }
  if (tags.latest && +tags.latest.split('.')[0] > +major) console.log(`Hinweis: neue Hauptversion ${tags.latest} – die muss von Hand getestet werden.`);
  console.log(`Sicherheits-Update: Electron ${now} -> ${want}`);
  run(`npm install --save-dev --ignore-scripts electron@${want}`);
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  pkg.devDependencies.electron = '^' + want;
  const v = pkg.version.split('.').map(Number); v[2]++; pkg.version = v.join('.');
  fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  run('npm install --package-lock-only --ignore-scripts');
  const tag = 'v' + pkg.version;
  run('git config user.name "github-actions[bot]"');
  run('git config user.email "41898282+github-actions[bot]@users.noreply.github.com"');
  run('git add package.json package-lock.json');
  run(`git commit -m "Sicherheits-Update: Electron ${want} (${tag})"`);
  run(`git tag ${tag}`);
  run('git push origin HEAD --follow-tags');
  out('tag', tag);
})().catch(err => { console.error(err); process.exit(1); });
