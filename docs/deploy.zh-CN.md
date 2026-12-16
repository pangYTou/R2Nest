# 部署

← [README](../README.zh-CN.md)

## 本项目是 Cloudflare Pages

R2Nest 以 **Cloudflare Pages** 方式部署（静态界面在 `build/`，后端在 `functions/`，即 Pages Functions）。

仓库内依据：

- `wrangler.toml` 有 `pages_build_output_dir = "build"`
- **没有** Worker `main` 入口，不要为了迁就 Workers 工具而伪造一个
- 正确命令：`npx wrangler pages deploy build`
- **错误**命令：`npx wrangler deploy`（Workers）→ «Missing entry-point / entry point not configured»
- **错误**按钮：[Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/?url=https://github.com/fanchenggang/Davflare)（上游 Davflare 仓库） —— 同样会报错

你需要一个已绑定支付方式、并已开通 R2 的 [Cloudflare](https://dash.cloudflare.com/) 账号。

## 用 Cloudflare 控制台部署（推荐）

1. 打开 [Workers & Pages → Create](https://dash.cloudflare.com/?to=/:account/workers-and-pages/create)
2. 选择 **Pages** → **Connect to Git** → 选择本仓库或你的 fork
3. 构建设置：
   - 框架预设：**None**
   - 构建命令：`npm run build`
   - 输出目录：`build`
4. 先部署，再配置绑定 / 环境变量（下一节），然后**重新部署**使配置生效

官方说明：[Pages Git 集成](https://developers.cloudflare.com/pages/get-started/git-integration/)。

## 首次部署之后

1. 将 R2 bucket 绑定到 `BUCKET`
2. 设置 `WEBDAV_USERNAME` 和 `WEBDAV_PASSWORD`
3. 可选：`WEBDAV_PUBLIC_READ=1` 开启公开读取；`TRASH_RETENTION_DAYS`（默认 `30`，`-1` 关闭清理）
4. 重新部署，使绑定和环境变量生效
5. 可选：给网盘界面绑定自定义域名

## Wrangler CLI（Pages）

`wrangler.toml` 将 R2 绑定为 `BUCKET`（默认 bucket 名为 `webdav`）。如有需要，把 `bucket_name` 改成你的 bucket。

```bash
npm run build
npx wrangler pages deploy build
```

**不要**对本仓库执行 `npx wrangler deploy` —— 那是 Workers 路径，会报没有配置入口。

本地预览（Pages + Functions）：

```bash
npm run build
npx wrangler pages dev build
```

本地开发时可以把 `WEBDAV_USERNAME` / `WEBDAV_PASSWORD` 写进仓库根目录的 `.dev.vars`，再运行 `npm run dev`。

## 设置与 WebDAV 开关

在账号菜单打开设置页（`#/settings`）即可管理：

- 外观：跟随系统 / 浅色 / 深色
- 存储空间：容量上限、已用空间、上传预留、重新统计
- WebDAV：开启或关闭 WebDAV 接入

WebDAV 开关保存在 R2 的 `_$flaredrive$/config.json` 中，部署后仍保留，**不要**写进 `wrangler.toml`，默认**开启**。关闭后：

- 隐藏 WebDAV 面板
- 客户端访问 `/webdav` 返回 404
- 网页文件管理仍可正常使用，不会删除已有文件

重新打开开关后，WebDAV 访问恢复。

另见 [webdav.zh-CN.md](./webdav.zh-CN.md)、[webdav-clients.zh-CN.md](./webdav-clients.zh-CN.md)、[storage-limits.zh-CN.md](./storage-limits.zh-CN.md)。
