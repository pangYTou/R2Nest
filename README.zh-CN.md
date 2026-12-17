# R2Nest

[![Deploy to Cloudflare Pages](https://img.shields.io/badge/Deploy%20to%20Cloudflare-Pages-F38020?logo=cloudflare&logoColor=white)](https://dash.cloudflare.com/?to=/:account/workers-and-pages/create) · [部署说明](docs/deploy.zh-CN.md)

基于 **Cloudflare Pages**（API 走 Pages Functions）的轻量 R2 网盘。使用 R2 存储文件，免费额度为 10 GB 存储、每天 10 万次调用，详见 [R2 定价](https://developers.cloudflare.com/r2/platform/pricing/)。

> **这是 Pages，不是 Workers。** 本仓库在 `wrangler.toml` 里配置了 `pages_build_output_dir`，没有 Worker `main`。请不要用 Workers 一键部署按钮或 `wrangler deploy`，否则会报找不到入口。

## 功能

- 文件管理：上传文件 / 文件夹、分片上传、下载、新建文件夹、重命名、移动、复制、删除、搜索、排序、多选、键盘操作、ZIP 打包下载
- 预览：图片、视频、音频、PDF、文本；文件详情侧栏
- 分享：链接、有效期、提取码、文件夹分享、二维码；过期分享记录会在打开分享列表或新建分享时自动清理（不会删除分享指向的文件）
- 回收站：恢复、彻底删除、保留天数可配置
- 设置：外观（跟随系统 / 浅色 / 深色）、存储空间上限、WebDAV 开关
- WebDAV Class 1/2，路径 `/webdav/`
- 网页登录：服务端校验后下发 HttpOnly 会话 cookie；密码不会写入 `localStorage`
- 移动端适配：底部常用操作栏、触摸友好的布局
- 中文界面

当前版本专注于网盘与 WebDAV，不包含 MCP、API Key、静态站点、图床、收集链接、文本快传、命令面板、浏览器扩展、CLI 或 Agent Skill。已有 R2 文件不会被删除。

## 快速开始

1. 打开 [Workers & Pages → Create](https://dash.cloudflare.com/?to=/:account/workers-and-pages/create) → **Pages** → **Connect to Git**，选择本仓库（需要已开通 R2 并绑定支付方式的 Cloudflare 账号）。
2. 框架预设选 **None**，构建命令填 `npm run build`，输出目录填 `build`。
3. 将 R2 bucket 绑定到 `BUCKET`。
4. 设置 `WEBDAV_USERNAME` 和 `WEBDAV_PASSWORD`。
5. 可选环境变量：
   - `SESSION_SECRET`：推荐设置的会话签名密钥（至少 32 个随机字符）；未设置时会回退为由 `WEBDAV_PASSWORD` 派生
   - `SESSION_TTL_SECONDS`：网页登录会话有效期，默认 `604800`（7 天），范围 `300`–`2592000`
   - `WEBDAV_PUBLIC_READ=1`：允许公开读取 WebDAV
   - `TRASH_RETENTION_DAYS`：回收站保留天数，默认 `30`，`-1` 关闭自动清理
6. 重新部署，使绑定和环境变量生效。

完整的 Pages / Wrangler 步骤见 [docs/deploy.zh-CN.md](docs/deploy.zh-CN.md)。

## 本地开发

先构建，再用 Wrangler 启动 Pages + Functions 本地预览：

```bash
npm install
npm run build
npm run dev
```

在仓库根目录创建 `.dev.vars`：

```dotenv
WEBDAV_USERNAME=admin
WEBDAV_PASSWORD=your-password
```

`npm run dev` 等价于 `npx wrangler pages dev build`，因此每次修改源码后需要先重新构建。只想调试前端界面时可以用 `npm start`（Vite，不包含 Functions）。

建议在 `.dev.vars` 里同时设置随机的 `SESSION_SECRET`（可用 `openssl rand -base64 32` 生成）；未设置时仍可登录，但会话签名密钥会由 `WEBDAV_PASSWORD` 派生。WebDAV 客户端继续使用 `WEBDAV_USERNAME` / `WEBDAV_PASSWORD` 的 Basic 认证。

测试：

```bash
npm run typecheck
npm test
npm run test:coverage
```

WebDAV litmus 兼容性测试（需要本机安装 litmus）：

```bash
npm run test:litmus
```

## WebDAV

- 地址：`https://<你的域名>/webdav/`
- 用户名 / 密码：`WEBDAV_USERNAME` / `WEBDAV_PASSWORD`
- 在设置页保持 WebDAV 开关开启
- 单个文件小于 **100MB**；更大的文件请使用网页端分片上传

客户端兼容性与限制见 [docs/webdav.zh-CN.md](docs/webdav.zh-CN.md) 和 [docs/webdav-clients.zh-CN.md](docs/webdav-clients.zh-CN.md)。

## 存储空间

在设置页可以查看已用空间、上传预留并设置容量上限。该上限在服务端强制执行，覆盖 WebDAV 与网页端的写入。详细计量范围、恢复方式和注意事项见 [docs/storage-limits.zh-CN.md](docs/storage-limits.zh-CN.md)。

## 技术栈

- React 18 + TypeScript + MUI v7 + Vite 5
- Cloudflare Pages Functions
- Cloudflare R2

## 文档

| 主题 | 链接 |
| --- | --- |
| 部署、环境变量、WebDAV 开关 | [docs/deploy.zh-CN.md](docs/deploy.zh-CN.md) |
| WebDAV 使用说明 | [docs/webdav.zh-CN.md](docs/webdav.zh-CN.md) |
| WebDAV 客户端兼容实测 | [docs/webdav-clients.zh-CN.md](docs/webdav-clients.zh-CN.md) |
| 存储容量限制与恢复 | [docs/storage-limits.zh-CN.md](docs/storage-limits.zh-CN.md) |

## 致谢

- [longern/FlareDrive](https://github.com/longern/FlareDrive) by [longern](https://github.com/longern) —— 最初的 fork 来源；本项目此后已大幅重写。内部对象前缀仍为 `_$flaredrive$/`。
- [r2-webdav](https://github.com/abersheeran/r2-webdav) by [abersheeran](https://github.com/abersheeran) —— WebDAV 实现基础。

## 许可证

[MIT](./LICENSE)
