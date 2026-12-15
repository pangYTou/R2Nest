# MCP 一键导出示例

[English](README.md) | [中文](README.zh-CN.md)

对应设置页 → **接入 Claude / Cursor MCP** 卡片的示例。把 `https://drive.example.com` 替换成你的 Davflare 地址。**绝对不要**在这些文件里写入有效的 `fd_…` 密钥。

| 文件 | 客户端 | 放置位置 |
| --- | --- | --- |
| [`cursor.mcp.json`](./cursor.mcp.json) | Cursor | `~/.cursor/mcp.json` 或 `<repo>/.cursor/mcp.json` |
| [`claude_desktop_config.json`](./claude_desktop_config.json) | Claude Desktop | macOS `~/Library/Application Support/Claude/claude_desktop_config.json`；Windows `%APPDATA%\Claude\claude_desktop_config.json` |

## 2 分钟检查清单

1. 在 Davflare 的 `#/settings` 中保持 **API Key** 与 **MCP** 开启，并创建一把密钥（只显示一次）。
2. 从设置页卡片导出或复制配置（也可以使用本目录文件并替换地址）。
3. 把 `DAVFLARE_API_KEY` 设置为该密钥：
   - **Cursor：** 在 `mcp.json` 中支持 `${env:DAVFLARE_API_KEY}`。
   - **Claude Desktop：** 启动应用前在 shell 或用户配置中导出环境变量（`mcp-remote` 会在 header 参数中展开 `${DAVFLARE_API_KEY}`）。
4. 重启客户端，让它调用 Davflare 的 `tools/list`。

更多：[docs/agents.zh-CN.md](../../../docs/agents.zh-CN.md#2-分钟把-davflare-接到-ai-助手)。
