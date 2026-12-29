# Changelog

All notable changes to `dsh-mcp-radar` are documented here.

## [1.3.1] - 2026-12-29

### Changed
- Renamed package, repository, HTTP routes (`/api/mcp-radar/*`), and installer scripts to **`dsh-mcp-radar`** to avoid naming collision.

## [1.3.0] - 2026-12-29

### Added
- **One-click installers**: `install.ps1` (Windows) and `install.sh` (macOS / Linux) with `--uninstall` / `-Uninstall` support.
- **Bilingual UI (i18n)**: Browser client automatically adapts between Chinese and English based on `document.documentElement.lang` / `navigator.language`.
- **Mounted tool inspector**: Click any `Live · N` badge in the picker panel to expand an inline drawer showing the exact tool names exposed by that MCP server.
- **Open-source & CI polish**: GitHub Actions CI across Windows/macOS/Linux, `icon.svg`, `assets/preview.svg`, bilingual `README.md` + `README.zh.md`, and `test/client.test.mjs`.

## [1.2.0] - 2026-12-29

### Added
- **Cross-platform local MCP auto-discovery (`lib/discover.js`)**: Automatically scans Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Gemini CLI, VS Code, Cline, Roo Code, and workspace `.mcp.json` configs.
- **One-click import**: `POST /api/mcp-radar/import`, `/mcp scan`, `/mcp import <name|all>`, and a dedicated auto-discovered section in the UI panel.
- **Smart universal grouping**: Heuristic group classification (`daily`, `dev`, `office`, `engineering`, `other`) so any MCP server on any machine is organized automatically.
- **Secret redaction**: Env/header values are stripped from public HTTP responses and only read server-side during import.

## [1.1.0] - 2026-12-29

### Changed
- Diff-only Cordis live hot-reload (unchanged MCP servers are never restarted on batch toggles).
- Line-preserving YAML parser supports inline comments and non-`mcp-` entry IDs.
- Panel search filter, `Esc` close shortcut, dynamic preset buttons, and `/mcp group <group> on|off`.

## [1.0.0] - 2026-12-28

### Added
- Initial release with composer pill, docked picker panel, `cordis.patch.yml` toggle persistence, and `/mcp` slash command.
