# Proxy Toggle 2

Firefox extension that toggles between a direct connection and a proxy server with one click
(or a keyboard shortcut).

This is a soft-fork of [Proxy Toggle](https://addons.mozilla.org/firefox/addon/proxy-toggle/)
by Richard West (MIT). It keeps the original's idea and settings, rewritten in TypeScript.
Credit for the original extension goes to its author.

Source code: https://github.com/religiosa1/proxy-toggle2

## Why fork

- The toolbar icon disappeared on dark themes.
- The toggle was global only: there was no way to proxy one window and keep another direct.
- The extension hasn't been updated in 7 years and accumulated some deprecations over the years.
- Some bugs required attention, e.g. IPv6 hosts skip the proxy, keyboard shortcut conflicts, etc.

See the full list of changes in the [CHANGELOG](https://github.com/religiosa1/proxy-toggle2/blob/main/CHANGELOG.md).

## Features

- HTTP, HTTPS, SOCKS4 and SOCKS5 proxies, with optional authentication (HTTP/HTTPS only: Firefox
  doesn't ask extensions for SOCKS credentials) and remote DNS for SOCKS.
- Toggle scope: all windows (as in the original), regular and private windows separately, or each window
  separately.
- Enable the proxy by default in private windows, while regular windows stay direct (not available with the
  "all windows" scope).
  Firefox requires allowing the extension to run in private windows for this:
  Add-ons and themes → Proxy Toggle 2 → "Run in Private Windows" → Allow.
- Skip the proxy for local hosts (LAN IPs, `localhost`, `*.local`, dotless names).
- Configurable keyboard shortcut, `Alt+Shift+P` by default. Change it in the extension settings,
  or in Add-ons and themes → ⚙ → Manage Extension Shortcuts.

## Development

Requires Node.js 26 (see `.nvmrc`).

```sh
npm ci
npm run build       # unpacked extension in dist/
npm run package     # zip for AMO in web-ext-artifacts/
npm test
npm run typecheck
npm run lint        # Biome + web-ext lint
npm run format
```

### Testing in Firefox

- `npm start` builds the extension and runs it in a temporary Firefox profile, so your own profile isn't
  touched. It reloads when `dist/` changes: run `npm run build` in another terminal after editing.
- Or load it into your own profile until the next restart: `npm run build`, open
  `about:debugging#/runtime/this-firefox`, "Load Temporary Add-on…", pick `dist/manifest.json`.
- Background script console: `about:debugging` → the extension → Inspect.
- Private windows: Add-ons and themes → Proxy Toggle 2 → "Run in Private Windows" → Allow
  (the temporary profile forgets this on every run).

For a local SOCKS5 proxy to test against, given SSH access to any host:

```sh
ssh -N -D 1080 user@some-host
```

Then set type SOCKS5, host `127.0.0.1`, port `1080` and enable Remote DNS. A "what's my IP" site should show
your own IP with the proxy off and the host's IP with it on.

## License

MIT, see [LICENSE](LICENSE).
