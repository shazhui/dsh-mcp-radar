#!/usr/bin/env bash
# Install or uninstall dsh-mcp-radar into a DeepSeek Harness profile (macOS / Linux).
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.sh | bash
#   ./install.sh [--profile desktop] [--uninstall]

set -euo pipefail

PLUGIN_NAME="dsh-mcp-radar"
REPO_URL="https://github.com/shazhui/dsh-mcp-radar.git"
TARBALL_URL="https://codeload.github.com/shazhui/dsh-mcp-radar/tar.gz/refs/heads/main"
PROFILE="desktop"
DSH_HOME_DIR="${DSH_HOME:-$HOME/.dsh}"
UNINSTALL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile) PROFILE="${2:-desktop}"; shift 2 ;;
    --dsh-home) DSH_HOME_DIR="${2:-$DSH_HOME_DIR}"; shift 2 ;;
    --uninstall) UNINSTALL=1; shift ;;
    -h|--help)
      echo "Usage: $0 [--profile desktop] [--dsh-home ~/.dsh] [--uninstall]"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

PROFILE_DIR="$DSH_HOME_DIR/profiles/$PROFILE"
PKG_PATH="$PROFILE_DIR/package.json"
NODE_MOD_LINK="$PROFILE_DIR/node_modules/$PLUGIN_NAME"
LOCAL_PLUGIN_DIR="$DSH_HOME_DIR/local-plugins/$PLUGIN_NAME"

if [[ ! -f "$PKG_PATH" ]]; then
  echo "Error: DeepSeek Harness profile not found: $PKG_PATH" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 22) is required." >&2
  exit 1
fi

if [[ "$UNINSTALL" -eq 1 ]]; then
  echo "Uninstalling $PLUGIN_NAME from $PROFILE_DIR ..."
  node -e '
    const fs = require("fs");
    const p = process.argv[1];
    const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
    if (Array.isArray(pkg?.dsh?.profile?.bundles)) {
      pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter(b => b !== "dsh-mcp-radar");
    }
    if (pkg.dependencies) delete pkg.dependencies["dsh-mcp-radar"];
    fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  ' "$PKG_PATH"
  rm -rf "$NODE_MOD_LINK"
  echo "Done! Restart DeepSeek Harness to finish uninstalling $PLUGIN_NAME."
  exit 0
fi

SCRIPT_DIR=""
if [[ -n "${BASH_SOURCE[0]:-}" && -f "$(dirname "${BASH_SOURCE[0]}")/lib/index.js" ]]; then
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
fi

TARGET_DIR="${SCRIPT_DIR:-$LOCAL_PLUGIN_DIR}"

if [[ -z "$SCRIPT_DIR" ]]; then
  if [[ -d "$TARGET_DIR/.git" ]]; then
    echo "Updating existing $TARGET_DIR ..."
    git -C "$TARGET_DIR" pull --ff-only
  elif command -v git >/dev/null 2>&1; then
    mkdir -p "$(dirname "$TARGET_DIR")"
    echo "Cloning $REPO_URL -> $TARGET_DIR ..."
    git clone --depth 1 "$REPO_URL" "$TARGET_DIR"
  else
    TARGET_DIR=""
  fi
fi

DEP_SPEC="${TARGET_DIR:+file:$TARGET_DIR}"
DEP_SPEC="${DEP_SPEC:-$TARBALL_URL}"

cp "$PKG_PATH" "$PKG_PATH.bak"
node -e '
  const fs = require("fs");
  const [p, dep] = process.argv.slice(1);
  const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
  pkg.dsh = pkg.dsh || {};
  pkg.dsh.profile = pkg.dsh.profile || {};
  pkg.dsh.profile.bundles = Array.isArray(pkg.dsh.profile.bundles) ? pkg.dsh.profile.bundles : [];
  if (!pkg.dsh.profile.bundles.includes("dsh-mcp-radar")) {
    pkg.dsh.profile.bundles.push("dsh-mcp-radar");
  }
  pkg.dependencies = pkg.dependencies || {};
  pkg.dependencies["dsh-mcp-radar"] = dep;
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n", "utf8");
' "$PKG_PATH" "$DEP_SPEC"

if [[ -n "$TARGET_DIR" ]]; then
  mkdir -p "$PROFILE_DIR/node_modules"
  rm -rf "$NODE_MOD_LINK"
  ln -s "$TARGET_DIR" "$NODE_MOD_LINK"
  echo "Linked $NODE_MOD_LINK -> $TARGET_DIR"
else
  echo "git not found; run 'pnpm install' inside $PROFILE_DIR to install the tarball."
fi

echo ""
echo "Successfully installed $PLUGIN_NAME into profile '$PROFILE'!"
echo "Restart DeepSeek Harness and click the 'MCP' pill next to the chat input."
