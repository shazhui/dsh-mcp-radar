<p align="center">
  <img src="./icon.svg" width="64" height="64" alt="dsh-mcp-radar icon" />
</p>

<h1 align="center">dsh-mcp-radar</h1>

<p align="center">
  <strong>DeepSeek Harness 跨平台 MCP 自动发现与对话框热启停插件</strong>
</p>

<p align="center">
  <a href="https://github.com/shazhui/dsh-mcp-radar/actions/workflows/ci.yml"><img src="https://github.com/shazhui/dsh-mcp-radar/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white" alt="Node >= 22" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT License" />
  <img src="https://img.shields.io/badge/built%20with-AI-8B5CF6" alt="Built with AI" />
</p>

<p align="center">
  <a href="./README.md">English</a> | 简体中文
</p>

> **🤖 AI 开发声明 / AI-Authored Notice**  
> 本插件的代码、文档、示意图与测试用例均由 **AI（DeepSeek Harness / Antigravity 编程助手）** 协作设计与生成，并经过本地实测与自动化测试验证。使用前请根据自身环境按需检查配置。

<p align="center">
  <img src="./assets/preview.svg" alt="dsh-mcp-radar 界面预览" width="820" />
</p>

---

## 核心特性

- **🔍 跨电脑自动识别本机已装 MCP**：在 Windows / macOS / Linux 上安装即自动扫描 **Claude Desktop**、**Claude Code**、**Cursor**、**Windsurf**、**Antigravity / Gemini CLI**、**VS Code / Cline / Roo Code** 及当前工作区 `.mcp.json` 中已配置好的 MCP 服务。
- **⚡ 一键导入 + 差量热启停**：面板下方直接列出本机新发现的 MCP 及其来源，点 **`+ 导入`** 或 **`全部导入`** 即可写入 `cordis.patch.yml`（支持 `stdio` / `http` / `sse`）并尝试热启动；批量开关只重启发生变动的 MCP，绝不误重启其他服务。
- **🔎 展开查看已挂载工具明细**：点击任意运行中卡片上的 **`运行中·N`** 标签，即可展开抽屉查看该 MCP 具体暴露了哪些工具名，方便直观排查 Token 占用。
- **🌐 中英双语自适应 + 智能分组**：前端界面自动跟随系统/页面语言切换中英文，按关键词自动归类（日常高频 / 开发与浏览器 / Office / EDA 工程仿真 / 其他），支持实时搜索与 `Esc` 快捷收起。
- **🔒 隐私与安全**：环境变量与请求头里的密钥明文**绝不暴露给前端浏览器**，仅在服务端导入写入本地配置文件时读取。
- **📝 无损读写 `cordis.patch.yml`**：行级解析与原子写入，完整保留注释、缩进与换行符（CRLF / LF）。

---

## 一键安装

### Windows（PowerShell）
```powershell
irm https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.ps1 | iex
```

### macOS / Linux
```bash
curl -fsSL https://raw.githubusercontent.com/shazhui/dsh-mcp-radar/main/install.sh | bash
```

> 安装完成后**重启 DeepSeek Harness**，点击聊天输入框右侧的 **`MCP`** 胶囊即可使用。  
> 如需卸载：执行 `.\install.ps1 -Uninstall`（Windows）或 `./install.sh --uninstall`（macOS / Linux）。

<details>
<summary>手动安装（通过 profile 的 <code>package.json</code>）</summary>

在 `~/.dsh/profiles/desktop/package.json` 中加入：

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

随后在该 profile 目录执行 `pnpm install` 并重启 DeepSeek Harness。

</details>

---

## 斜杠命令 `/mcp`

```text
/mcp status              # 查看当前已启用 MCP、工具数及本机新发现数量
/mcp scan                # 重新扫描本机其他 AI 客户端已安装的 MCP
/mcp import <name|all>   # 一键导入指定或全部本机发现的 MCP 并启用
/mcp on <name>           # 启用指定 MCP
/mcp off <name>          # 禁用指定 MCP
/mcp group <group> on    # 批量启用某个分组（daily / dev / office / engineering / other）
/mcp group <group> off   # 批量禁用某个分组
```

---

## 可选配置

默认零配置开箱即用。如需追加扫描路径或自定义分组/标签，可在 `cordis.patch.yml` 中覆写：

```yaml
- id: mcp-radar
  config:
    autoDiscover: true
    discoverPaths:
      - /path/to/my-extra-mcp.json
    groups:
      devops: 开发运维
    meta:
      my_custom_mcp:
        group: devops
        label: 我的自定义工具
```

---

## 本地测试

需要 Node.js `>= 22.0.0`（零外部运行时依赖）：

```bash
npm test
```

版本变更记录见 [CHANGELOG.md](./CHANGELOG.md)。

## 许可证

[MIT](./LICENSE)
