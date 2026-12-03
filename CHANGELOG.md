# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Proxy Toggle 2 is a soft-fork of [Proxy Toggle][1.2.1] 1.2.1 by Richard West.

## [2.0.0] - Unreleased

Changes on top of Proxy Toggle 1.2.1.

### Added

- Toggle scope setting: all windows (as before), regular and private windows separately, or each window
  separately.
- Option to enable the proxy by default in private windows, for the latter two scopes.
- Warning in settings when the extension isn't allowed to run in private windows.
- Current keyboard shortcut shown in settings, with a button to change it.
- Toolbar icons that adapt to light and dark themes.
- Dark mode support for the settings page.

### Changed

- New extension ID: it installs alongside Proxy Toggle and doesn't share its settings.
- Requires Firefox 142 or newer.
- Default shortcut changed from `Ctrl+Shift+Y` (conflicts with Firefox Downloads) to `Alt+Shift+P`.
- Clicking the button with no proxy configured opens the settings instead of toggling.
- Button is placed on the toolbar by default instead of the extensions menu.
- Rewritten in TypeScript.

### Removed

- `browser_style` from the toolbar button and the settings page, deprecated by Firefox.

### Fixed

- Toolbar icon invisible on dark themes.
- IPv6 hosts bypassed the proxy when "don't use proxy for local hosts" was enabled.
- Local host detection missed `[::1]`, IPv4 and IPv6 link-local, IPv6 unique local and IPv4-mapped
  IPv6 addresses.
- Requests made right after browser start could go direct before settings were loaded.
- Proxy port was stored as a string, and out-of-range ports were saved.
- Proxy credentials could be sent to any proxy asking for them, not only the configured one.

[2.0.0]: https://github.com/religiosa1/proxy-toggle2/releases/tag/v2.0.0
[1.2.1]: https://addons.mozilla.org/firefox/addon/proxy-toggle/
