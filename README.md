<p align="center">
  <img src="./icon.svg" width="64" height="64" alt="dsh-mcp-radar icon" />
</p>

<h1 align="center">dsh-mcp-radar</h1>

<p align="center">
  <strong>Cross-platform MCP auto-discovery &amp; live toggle picker right inside DeepSeek Harness.</strong>
</p>

<p align="center">
  <a href="https://github.com/shazhui/dsh-mcp-radar/actions/workflows/ci.yml"><img src="https://github.com/shazhui/dsh-mcp-radar/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node >= 22" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
  <img src="https://img.shields.io/badge/built%20with-AI-8B5CF6" alt="Built with AI" />
</p>

<p align="center">
  English | <a href="./README.zh.md">简体中文</a>
</p>

> **🤖 AI-Authored Notice**  
> This plugin — including its source code, documentation, SVG assets, and unit tests — was collaboratively designed and built by **AI (DeepSeek Harness / Antigravity)** and verified with automated tests and local runs. Please review your config before use.

<p align="center">
  <img src="./assets/preview.svg" alt="dsh-mcp-radar preview" width="820" />
</p>

---

## Why `dsh-mcp-radar`?

Mounting 15+ MCP servers at once burns thousands of context tokens on every turn. `dsh-mcp-radar` puts a compact **MCP status pill** next to the DeepSeek Harness chat input so you can:

- **🔍 Auto-discover local MCPs on any computer** — Automatically scans existing MCP configurations from **Claude Desktop**, **Claude Code**, **Cursor**, **Windsurf**, **Antigravity / Gemini CLI**, **VS Code / Cline / Roo Code**, and workspace `.mcp.json` files (Windows / macOS / Linux).
- **⚡ One-click import & diff-only hot-reload** — Import discovered MCP servers (`stdio`, `http`/`streamable-http`, `sse`) into `cordis.patch.yml` in one click. Toggling only starts/stops changed servers via Cordis Loader without restarting untouched ones.
- **🔎 Inspect mounted tools** — Click any `Live · N` badge in the panel to expand an inline drawer listing the exact tool names exposed by that MCP server.
- **🌐 Bilingual UI & smart auto-grouping** — Automatically switches between English and Chinese (`document.documentElement.lang`), organizes unknown MCPs by heuristic categories (`Daily`, `Dev`, `Office`, `Engineering`, `Other`), and supports instant search + `Esc` close.
- **🔒 Secret-safe by design** — Environment variable and header values are never sent to the browser UI; only key names are exposed, and full definitions are read server-side during import.
- **📝 Lossless YAML editing** — Preserves all comments, indentation, and line endings (CRLF / LF) in `cordis.patch.yml`.

---

## Quick Install (One-Line)

### Windows (PowerShell)
```powershell
irm https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.ps1 | iex
```

### macOS / Linux
```bash
curl -fsSL https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.sh | bash
```

> Restart DeepSeek Harness after installation, then click the **`MCP`** pill next to the chat input.  
> To uninstall: run `./install.ps1 -Uninstall` (Windows) or `./install.sh --uninstall` (macOS/Linux).

<details>
<summary>Manual install (via profile <code>package.json</code>)</summary>

Add `dsh-mcp-radar` to `~/.dsh/profiles/desktop/package.json`:

```json
{
  "dsh": {
    "profile": {
      "bundles": ["dsh-mcp-radar"]
    }
  },
  "dependencies": {
    "dsh-mcp-radar": "https://codeload.github.com/shazhui/dsh-mcp-radar/tar.gz/refs/heads/main"
  }
}
```

Then run `pnpm install` inside the profile directory and restart DeepSeek Harness.

</details>

---

## Slash Commands (`/mcp`)

```text
/mcp status              # Show enabled MCPs, tool counts, and newly discovered local MCPs
/mcp scan                # Rescan local AI clients for importable MCP servers
/mcp import <name|all>   # Import one or all discovered MCPs into DSH and enable them
/mcp on <name>           # Enable an MCP server
/mcp off <name>          # Disable an MCP server
/mcp group <group> on    # Enable all MCPs in a group (daily / dev / office / engineering / other)
/mcp group <group> off   # Disable all MCPs in a group
```

---

## Optional Configuration

Works out of the box with zero configuration. To customize discovery paths, group titles, or labels, add an override in `cordis.patch.yml`:

```yaml
- id: mcp-radar
  config:
    autoDiscover: true
    discoverPaths:
      - /path/to/custom-mcp.json
    groups:
      devops: DevOps
    meta:
      my_custom_mcp:
        group: devops
        label: My Custom MCP
```

---

## Development & Tests

Requires Node.js `>= 22.0.0` (zero runtime dependencies):

```bash
npm test
```

See [CHANGELOG.md](./CHANGELOG.md) for release history.

## License

[MIT](./LICENSE)
