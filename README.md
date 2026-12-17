<p align="center"><img src="build/icon.png" width="96" alt=""></p>
<h1 align="center">Vela</h1>
<p align="center"><b>A calm web browser for Windows</b> · <b>Ein ruhiger Browser für Windows</b></p>
<p align="center"><a href="https://kaloool.github.io/vela/">Website / Download</a> · <a href="https://github.com/kaloool/vela/releases/latest">Latest release</a></p>

![Vela](docs/bild-dunkel.png)

## Features

- **Built-in ad & tracker blocker** (Ghostery filter lists)
- **Automatic security updates** – a daily GitHub Action checks for new Chromium/Electron patches, builds a new release and every installed Vela updates itself
- **Asks before sites may** use camera, microphone, location, notifications or open pop-ups
- **Private windows**, reopen closed tabs (Ctrl+Shift+T), address bar suggestions (local only)
- **Password manager in the sidebar** – Bitwarden, Proton Pass or 1Password web vault (Vela itself stores no passwords)
- Start page with your sites, calm gradients or your own video background
- Drag tabs between windows, find in page, print / save as PDF, built-in PDF viewer
- German and English
- No accounts, no telemetry, no crash reports

## Build it yourself

Requirements: Windows 10/11, [Node.js](https://nodejs.org/) 22+

```powershell
npm install
npm start            # run from source
npm run dist         # build the installer into dist\
```

## How releases work

| What | How |
|---|---|
| New version by hand | raise `version` in `package.json`, commit, then `git tag vX.Y.Z` and `git push --follow-tags` |
| Chromium security fixes | `.github/workflows/sicherheit.yml` runs every day, bumps Electron within the same major version and publishes a release automatically |
| Updates on users' PCs | `electron-updater` downloads new releases from GitHub and installs them on the next start |

New **major** Electron versions are never installed automatically – test them first, then raise the version by hand.

## Privacy

Vela only connects to GitHub (updates, ad-block lists) and to the sites you open. Everything else stays in `%APPDATA%\Vela`. See `start/datenschutz.html`.

## License

MIT – see [LICENSE](LICENSE). Third-party licenses are listed in the app under *Settings → About Vela → Licenses*.
