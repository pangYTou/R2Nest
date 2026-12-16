# WebDAV 客户端兼容实测表

← [WebDAV](webdav.zh-CN.md) · [README](../README.zh-CN.md)

**只写真测过的结果**；没跑过的一律标 **待验证**，不编造。

地址：`https://<你的域名>/webdav/` · 鉴权：Basic（`WEBDAV_USERNAME` / `WEBDAV_PASSWORD`）· 单文件 **&lt; 100MB**。

## 实测表（截至 2026-10-13）

| 客户端 | 版本 / 测法 | 结果 | 实际做了什么 |
| --- | --- | --- | --- |
| **rclone** | CLI **1.75.2**，`vendor=other` | ✅ 通过 | 本地 `wrangler pages dev`：`mkdir` / `copy` / `ls` / `cat` / `moveto` / `delete` / `purge`；中文文件名；1 MiB 二进制 |
| **litmus** | Debian 包 **0.13** | ✅ 通过（`basic` `copymove` `props`） | `npm run test:litmus` 默认跑这三套。`locks` 39/41；`http` 的 `expect100` 失败 —— 见 [litmus 已知缺口](#litmus-已知缺口) |
| **Obsidian · Remotely Save** | 插件 **0.5.25** 请求序列（本地 `webdav` 客户端回放） | ✅ 通过 | OPTIONS（CORS）→ MKCOL → PUT（含中文/空格）→ PROPFIND Depth 1 / infinity → 改名/删除 |
| **阅读 / Legado** | 安卓 App；修复见上游 Davflare 的 [#175](https://github.com/fanchenggang/Davflare/pull/175) | ✅ 通过（作者真机） | 需要带 `d:` 前缀的 DAV XML（`<d:multistatus xmlns:d="DAV:">`）。作者合入后真机备份/恢复正常。本环境无安卓 GUI，只复检了本地 PROPFIND 的 `d:` 形状 |
| **Cyberduck** | 桌面 GUI | 待验证 | 无图形界面，此处跑不了 |
| **Zotero**（WebDAV 同步） | 桌面 | 待验证 | 需 GUI / 账号流程 |
| **Joplin**（WebDAV 同步） | 桌面 / 移动 | 待验证 | 需 GUI |
| **Cx File Explorer** / **BD File Manager** | 安卓 | 待验证 | [webdav.zh-CN.md](webdav.zh-CN.md) 里作示例提到；无真机 |
| **WinSCP** / **Mountain Duck** / **macOS Finder** | 桌面 | 待验证 | 无 GUI |

## 本地 litmus

```bash
# 需要 litmus + Node + wrangler
npm run test:litmus
# 复用已有 build/
SKIP_BUILD=1 npm run test:litmus
```

CI 目前只运行类型检查、单元测试和构建；litmus 通过 `npm run test:litmus` 在本地运行。

### litmus 已知缺口

| 套件 | 本地 0.13 结果 | 说明 |
| --- | --- | --- |
| `basic` | 16/16 | — |
| `copymove` | 13/13 | — |
| `props` | 30/30 | 死属性 / PROPPATCH |
| `locks` | 39/41 | 失败：`copy` 锁定资源（423）、`fail_complex_cond_put`（复杂 `If` 期望 412）。其余 Class 2 锁定可用 |
| `http` | 3/4 | `expect100` 超时 —— Pages/miniflare 对 HTTP 100-continue 与 litmus 预期不一致 |

默认只跑 `basic` / `copymove` / `props`；改锁定逻辑时可本地运行：`TESTS="basic copymove props locks http" npm run test:litmus`。

## rclone 快速自检

```bash
rclone config   # webdav，URL …/webdav/，vendor other，用户名密码 = Pages 环境变量
rclone ls r2nest:
rclone copy ./notes/ r2nest:notes/
```

## 欢迎补测

验证了「待验证」客户端后，请提 PR 更新本文件，写明：客户端名、版本、日期（Asia/Shanghai）、具体操作（列目录/上传/下载/改名/删除）。没有证据不要标通过。
