<#
.SYNOPSIS
  Install or uninstall dsh-mcp-radar into a DeepSeek Harness profile on Windows.
.EXAMPLE
  # One-line remote install:
  irm https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.ps1 | iex
.EXAMPLE
  # Local install from cloned repo:
  .\install.ps1
.EXAMPLE
  # Uninstall:
  .\install.ps1 -Uninstall
#>
param(
  [string]$Profile = 'desktop',
  [string]$DshHome = $(if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME '.dsh' }),
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$PluginName = 'dsh-mcp-radar'
$RepoUrl = 'https://github.com/shazhui/dsh-mcp-radar.git'
$TarballUrl = 'https://codeload.github.com/shazhui/dsh-mcp-radar/tar.gz/refs/heads/main'

$ProfileDir = Join-Path (Join-Path $DshHome 'profiles') $Profile
$PkgPath = Join-Path $ProfileDir 'package.json'
$NodeModLink = Join-Path (Join-Path $ProfileDir 'node_modules') $PluginName
$LocalPluginDir = Join-Path (Join-Path $DshHome 'local-plugins') $PluginName

if (-not (Test-Path $PkgPath)) {
  throw "DeepSeek Harness profile not found: $PkgPath"
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  throw "Node.js (>= 22) is required to update $PkgPath"
}

if ($Uninstall) {
  Write-Host "Uninstalling $PluginName from $ProfileDir ..." -ForegroundColor Yellow
  & node -e "
    const fs = require('fs');
    const p = process.argv[1];
    const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (Array.isArray(pkg?.dsh?.profile?.bundles)) {
      pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter(b => b !== 'dsh-mcp-radar');
    }
    if (pkg.dependencies) delete pkg.dependencies['dsh-mcp-radar'];
    fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  " $PkgPath
  if (Test-Path $NodeModLink) {
    Remove-Item -LiteralPath $NodeModLink -Recurse -Force -ErrorAction SilentlyContinue
  }
  Write-Host "Done! Restart DeepSeek Harness to finish uninstalling $PluginName." -ForegroundColor Green
  exit 0
}

# Determine local source directory (if running from cloned repo, use it; otherwise clone/download into ~/.dsh/local-plugins/dsh-mcp-radar)
$ScriptRoot = if ($PSScriptRoot -and (Test-Path (Join-Path $PSScriptRoot 'lib\index.js'))) { $PSScriptRoot } else { '' }
$TargetDir = if ($ScriptRoot) { $ScriptRoot } else { $LocalPluginDir }

if (-not $ScriptRoot) {
  $git = Get-Command git -ErrorAction SilentlyContinue
  if (Test-Path (Join-Path $TargetDir '.git')) {
    Write-Host "Updating existing $TargetDir ..." -ForegroundColor Cyan
    & git -C $TargetDir pull --ff-only
  } elseif ($git) {
    New-Item -ItemType Directory -Path (Split-Path $TargetDir -Parent) -Force | Out-Null
    Write-Host "Cloning $RepoUrl -> $TargetDir ..." -ForegroundColor Cyan
    & git clone --depth 1 $RepoUrl $TargetDir
  } else {
    Write-Host "git not found; configuring tarball dependency in package.json ..." -ForegroundColor Yellow
    $TargetDir = ''
  }
}

$DepSpec = if ($TargetDir) { 'file:' + ($TargetDir -replace '\\', '/') } else { $TarballUrl }

# Backup & update profile package.json
Copy-Item -LiteralPath $PkgPath -Destination "$PkgPath.bak" -Force
& node -e "
  const fs = require('fs');
  const [p, dep] = process.argv.slice(1);
  const pkg = JSON.parse(fs.readFileSync(p, 'utf8'));
  pkg.dsh = pkg.dsh || {};
  pkg.dsh.profile = pkg.dsh.profile || {};
  pkg.dsh.profile.bundles = Array.isArray(pkg.dsh.profile.bundles) ? pkg.dsh.profile.bundles : [];
  if (!pkg.dsh.profile.bundles.includes('dsh-mcp-radar')) {
    pkg.dsh.profile.bundles.push('dsh-mcp-radar');
  }
  pkg.dependencies = pkg.dependencies || {};
  pkg.dependencies['dsh-mcp-radar'] = dep;
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
" $PkgPath $DepSpec

if ($TargetDir) {
  $NodeMods = Join-Path $ProfileDir 'node_modules'
  New-Item -ItemType Directory -Path $NodeMods -Force | Out-Null
  if (Test-Path $NodeModLink) {
    Remove-Item -LiteralPath $NodeModLink -Recurse -Force -ErrorAction SilentlyContinue
  }
  New-Item -ItemType Junction -Path $NodeModLink -Target $TargetDir | Out-Null
  Write-Host "Linked $NodeModLink -> $TargetDir" -ForegroundColor Green
} else {
  Write-Host "Run 'pnpm install' inside $ProfileDir to download the tarball." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Successfully installed $PluginName into profile '$Profile'!" -ForegroundColor Green
Write-Host "Restart DeepSeek Harness and click the 'MCP' pill next to the chat input." -ForegroundColor Cyan
