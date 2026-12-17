// Vor dem Bauen: schreibt quelle.json.
//  • normal (eigener PC): merkt sich den Vela-Ordner, damit sich Vela dort selbst neu bauen kann
//  • mit --release (GitHub): markiert die Version als veröffentlicht -> Updates kommen von GitHub
const fs = require('fs');
const path = require('path');
const dir = path.resolve(__dirname, '..');
const release = process.argv.includes('--release');
fs.writeFileSync(path.join(dir, 'quelle.json'), JSON.stringify(release ? { release: true } : { dir }));
console.log(release ? 'Veröffentlichte Version (Updates über GitHub)' : 'Quellordner: ' + dir);
