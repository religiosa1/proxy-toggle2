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
- Some bugs are fixed, e.g. IPv6 hosts skip the proxy, keyboard shortcut conflicts, etc.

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

## Building

Requires Node.js 22.18 or newer.

```sh
npm ci
npm run build     # unpacked extension in dist/
npm run package   # zip for AMO in web-ext-artifacts/
```

Other scripts: `npm start` (run in a temporary Firefox profile), `npm test`, `npm run typecheck`,
`npm run lint`, `npm run format`.

## License

MIT, see [LICENSE](LICENSE).
