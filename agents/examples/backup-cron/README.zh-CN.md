# 定时备份示例（davflare-cli sync）

[English](README.md) | [中文](README.zh-CN.md)

仅仓库内提供的示例，对应设置页 → **定时备份**。复用 `davflare sync push|pull` 和开放接口 —— **不新增 MCP 工具**。

| 文件 | 用途 |
| --- | --- |
| [`crontab.example`](./crontab.example) | 可直接粘贴到 `crontab -e` 的行（不含有效密钥） |
| [`env.example`](./env.example) | 可选的 `~/.config/davflare/env` 模板 |
| [`github-actions-backup.yml`](./github-actions-backup.yml) | 复制到 `.github/workflows/` —— 使用 Secrets `DAVFLARE_SERVER` + `DAVFLARE_KEY` |

## 10 分钟搭好免费 R2 备份

1. 安装 CLI：`npm i -g davflare-cli`（或从本仓库构建 `cli/`）。
2. **推荐（笔记本 / VPS）：** `davflare login --server https://<your-host>` → 凭据保存在 `~/.config/davflare/config.json`（0600）。从设置页（或 `crontab.example`）复制一条 **push** / **pull** 行。
3. **CI / 无交互环境：** 添加仓库 Secrets `DAVFLARE_SERVER`（例如 `https://drive.example.com`）和 `DAVFLARE_KEY`（设置页 → API Key 生成的 `fd_…`）。使用 [`github-actions-backup.yml`](./github-actions-backup.yml)。
4. 可选 dry-run：`davflare sync push --dry-run ~/Documents backups/daily`。

绝对不要把有效的 `fd_…` 密钥写进 crontab、git，或设置页的复制文本。同步按大小比较（见 [cli/README.md](../../../cli/README.md)）。

更多：[docs/agents.zh-CN.md](../../../docs/agents.zh-CN.md) · 设置页 `#/settings` 中的卡片。
