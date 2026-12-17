<p align="center">
  <img src="./public/logo144.png" width="120" height="120" alt="R2Nest logo">
</p>

<h1 align="center">R2Nest</h1>

<p align="center">
  用 Cloudflare R2 的免费 10 GB 存储，搭一个简单、私密、够用的个人云盘。
</p>

<p align="center">
  <a href="https://developers.cloudflare.com/r2/pricing/"><img alt="Cloudflare R2" src="https://img.shields.io/badge/Storage-Cloudflare%20R2-F38020?logo=cloudflare&logoColor=white"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-green"></a>
</p>

R2Nest 是一个**面向个人的轻量云盘**：文件保存在你自己的 Cloudflare R2 bucket（存储桶）里，网页运行在 Cloudflare Pages 上。你不需要购买服务器、安装数据库或维护后端。

## 为什么是 R2Nest

- **只做云盘核心**：没有花哨的附加模块，把界面和操作都收窄到文件管理本身。
- **配置少**：部署时主要修改一个 `wrangler.toml` 文件，再填写几项环境变量，不需要服务器、数据库、Docker 或命令行知识。
- **免费起步**：Cloudflare R2 提供每月 10 GB 的免费存储额度，适合个人文件、照片和文档。R2 需要先开通并绑定支付方式，超出免费额度后会按官方价格计费。
- **文件属于自己**：文件直接保存在你自己的 R2 中，不经过项目作者的服务器；分享权限也由你自己控制。

## 功能

- **文件管理**：上传文件或文件夹、大文件分片上传、下载、新建文件夹、重命名、移动、复制、删除、搜索、排序、多选、键盘操作、ZIP 打包下载。
- **文件预览**：图片、视频、音频、PDF 和文本；支持查看文件详情侧栏。
- **分享**：生成文件或文件夹分享链接，可设置有效期、提取码和二维码；过期的分享记录会自动清理，不会删除分享指向的文件。
- **回收站**：删除的文件进入回收站，可以恢复或彻底删除，保留时间可以配置。
- **WebDAV**：支持 WebDAV Class 1/2，路径为 `/webdav/`，可用于支持 WebDAV 的同步或挂载工具。
- **安全登录**：网页登录由服务端校验；登录态使用 `HttpOnly` + `SameSite=Strict` 会话 cookie，密码不会写入浏览器的 `localStorage`。
- **设置**：切换浅色 / 深色 / 跟随系统主题，设置云盘容量上限，开启或关闭 WebDAV。
- **移动端**：适配手机屏幕，底部提供常用操作栏。

## 快速开始：部署到 Cloudflare Pages

### 开始前

准备两样东西：

1. 一个 GitHub 账号。
2. 一个已经开通 R2 并绑定支付方式的 Cloudflare 账号。

R2 的免费额度大致包括每月 10 GB 存储、100 万次 A 类操作（上传、修改等）和 1000 万次 B 类操作（读取、下载等），互联网出站流量免费。具体的计费规则和免费额度以 [Cloudflare R2 定价](https://developers.cloudflare.com/r2/pricing/) 为准。

### 第 1 步：创建 R2 bucket

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 打开 **R2 Object Storage** → **Create bucket**。
3. 创建一个 bucket，记下它的名称。

### 第 2 步：Fork 仓库并修改 `wrangler.toml`

先把本仓库 **Fork** 到你自己的 GitHub 账号；Fork 后，在 GitHub 网页里直接打开你仓库里的 [`wrangler.toml`](./wrangler.toml)，修改下面这些配置：

| 配置项 | 改成什么 | 说明 |
| --- | --- | --- |
| `name` | 你自己的 Pages 项目名，例如 `yourname-r2nest` | 当前文件里的 `replace-with-your-pages-project-name` 只是占位符，必须换成你自己的唯一名称，并与 Cloudflare Pages 中填写的项目名完全一致。 |
| `bucket_name` | 第 1 步创建的 R2 bucket 名称 | 当前文件里的 `replace-with-your-r2-bucket` 只是占位符，必须替换成真实名称。 |
| `WEBDAV_PUBLIC_READ` | 通常保持 `"0"` | `"0"` 表示 WebDAV 需要登录；`"1"` 表示允许任何知道地址的人只读访问 WebDAV。默认保持 `"0"` 即可。 |

其他字段保持默认：

- `binding = "BUCKET"`：这是程序使用的 R2 绑定名，不要改；
- `pages_build_output_dir = "build"`：不要改；
- `compatibility_date`：不要改。

修改后，在 GitHub 上提交（commit）这些改动。

项目名如果不巧已经被占用，Cloudflare 可能自动追加随机后缀。创建 Pages 项目时请使用最终显示的项目名，必要时把它同步回 `wrangler.toml` 的 `name`，让两边保持一致。
- 如果你有自己的域名，可以在 Cloudflare Pages 项目中绑定自定义域名。

### 第 3 步：创建 Cloudflare Pages 项目

1. 打开 [Workers & Pages → Create](https://dash.cloudflare.com/?to=/:account/workers-and-pages/create)。
2. 选择 **Pages** → **Connect to Git**，然后选择你的仓库或 fork。
3. 填写构建设置：
   - **项目名**：与 `wrangler.toml` 中的 `name` 完全一致；
   - **生产分支**：`main`；
   - **框架预设**：`None`；
   - **构建命令**：`npm run build`；
   - **构建输出目录**：`build`；
   - **根目录**：保持默认的仓库根目录。
4. 提交并在 Cloudflare Pages 中创建项目。

`BUCKET` 这个 R2 绑定已经在 `wrangler.toml` 里声明好，**不需要在 Dashboard 里手动绑定**。

### 第 4 步：设置变量和密钥

在 Pages 项目的 **Settings → Variables and Secrets** 中添加下面的变量。首次创建项目时如果有环境变量区域，也可以直接在那里填写。

| 变量名 | 是否必需 | 用途 | 怎么填写 |
| --- | --- | --- | --- |
| `WEBDAV_USERNAME` | 必需 | 网页登录和 WebDAV 共用的用户名 | 自己设置的用户名，例如 `admin`。 |
| `WEBDAV_PASSWORD` | 必需 | 网页登录和 WebDAV 共用的密码 | 自己设置的强密码。 |
| `SESSION_SECRET` | 强烈推荐 | 给登录状态签名；不填时会从 `WEBDAV_PASSWORD` 派生 | 至少 32 个随机字符，可用 `openssl rand -base64 32` 生成。 |
| `SESSION_TTL_SECONDS` | 可选 | 登录状态有效期（秒） | 默认 `604800`（7 天），有效范围是 `300`–`2592000`。 |
| `TRASH_RETENTION_DAYS` | 可选 | 回收站保留天数 | 默认 `30`；设为 `-1` 表示不自动清理。超过保留期的项目会在打开回收站时清理。 |

补充说明：

- 不需要填写 R2 的 Access Key、Secret Key 或 API Token；程序通过 `wrangler.toml` 里的 R2 绑定访问存储。
- 最少只需要设置 `WEBDAV_USERNAME` 和 `WEBDAV_PASSWORD` 就能登录；`SESSION_SECRET` 不填也能运行，但强烈建议设置。
- `WEBDAV_PUBLIC_READ` **不在这里设置**，它属于 `wrangler.toml` 的 `[vars]`，修改方法见第 2 步。
- 如果环境变量是在首次部署之后才添加或修改的，需要回到部署页面再部署一次。

### 第 5 步：部署并登录

1. 在 Pages 项目中点击部署按钮，等待构建完成。
2. 构建完成后，打开 Cloudflare 提供的 `https://<你的项目名>.pages.dev` 地址。
3. 用 `WEBDAV_USERNAME` 和 `WEBDAV_PASSWORD` 登录。

### 用 Wrangler CLI 部署（可选）

如果本地已经安装 Node.js 20+，也可以不走 Pages 面板，在完成上面的 `wrangler.toml` 配置后从命令行部署：

```bash
npm run build
npx wrangler pages deploy build
```

首次使用 Wrangler 需要先登录 Cloudflare。

Cloudflare 官方说明：[Pages 的 Wrangler 配置](https://developers.cloudflare.com/pages/functions/wrangler-configuration/)。

## 本地启动

只有想在本地修改代码时才需要做这一步。**如果只是部署使用，可以直接跳过。**

本地需要 Node.js 20 或更高版本和 npm。

```bash
# 进入你自己的仓库目录
git clone <your-repository-url>
cd <your-repository-name>

npm install
```

在项目根目录创建 `.dev.vars` 文件，填入本地开发用的占位符对应内容：

```dotenv
# 必填：本地登录和 WebDAV 的用户名 / 密码
WEBDAV_USERNAME=<your-local-username>
WEBDAV_PASSWORD=<your-local-password>

# 推荐：至少 32 个随机字符
SESSION_SECRET=<at-least-32-random-characters>

# 可选：不写时使用默认值
# SESSION_TTL_SECONDS=604800
# TRASH_RETENTION_DAYS=30
```

然后构建并启动：

```bash
npm run build
npm run dev
```

打开 `http://127.0.0.1:8788`，使用 `.dev.vars` 里的用户名和密码登录。

说明：


- 本地启动使用 Wrangler 内置的模拟 R2，不会连接你的线上 bucket，也不需要配置 Cloudflare 账号。`wrangler.toml` 里的 `bucket_name` 占位符不会影响本地启动；它只在正式部署时使用。
- `.dev.vars` 只对本地 `wrangler pages dev` 生效，不会自动同步到 Cloudflare Pages 的环境变量；线上仍然要在 Pages 的 Variables and Secrets 中设置。
- 每次修改源码后，需要先重新执行 `npm run build`，因为 `npm run dev` 提供的是 `build` 目录里的静态页面。

## WebDAV

WebDAV 是 R2Nest 的一个核心功能，默认开启，支持 WebDAV Class 1/2，路径为 `/webdav/`。

- 地址：`https://<你的域名>/webdav/`
- 用户名和密码：和网页登录共用 `WEBDAV_USERNAME` / `WEBDAV_PASSWORD`，客户端使用 Basic 认证
- 在设置页可以开启或关闭 WebDAV。开关状态保存在 R2 的 `_$flaredrive$/config.json` 中，重新部署后仍然保留；关闭后会隐藏应用内的 WebDAV 面板，客户端访问 `/webdav` 返回 404，但网页文件管理和已有文件不受影响，重新打开即可恢复
- 应用内的 WebDAV 面板会显示地址、用户名和是否开启公开读取，不会显示密码
- 在浏览器中直接打开 `/webdav/` 会先跳到网盘登录页，登录后自动回到原来的 WebDAV 地址；WebDAV 客户端使用 Basic 认证，不受影响
- 通过 WebDAV 上传单个文件必须 **小于 100 MB**；100 MB 及以上的上传会被拒绝并返回 HTTP 413，更大的文件请使用网页端分片上传
- 支持标准的 WebDAV 客户端，实际兼容性见下方实测表

如果你允许别人不登录就只读访问 WebDAV，可以把 `wrangler.toml` 中的 `WEBDAV_PUBLIC_READ` 从 `"0"` 改成 `"1"` 并重新部署。开启后，任何知道地址的人都可以浏览和下载，但不能写入或删除；不需要公开访问时请保持 `"0"`。它只控制 WebDAV 的公开只读权限，不等同于设置页里的 WebDAV 总开关。

## 存储空间上限

这个上限在服务端强制执行，覆盖网页上传、WebDAV 上传以及复制、移动等会写入 R2 的操作。如果一次写入会让已用容量超过上限，请求会以 HTTP 507 失败；读取、彻底删除和缩小文件覆盖范围的写入仍然可用。把上限调低到当前已用量以下不会删除文件。

计量范围包括文件正文、回收站、缩略图和内部元数据，不包括计量账本本身（`_$flaredrive$/storage.json`）和 R2 对象元数据。把文件移入回收站不会释放空间，清空回收站才释放；复制或移动在“先复制再删除”时需要临时空间。分片上传会预留空间，取消上传会释放预留。

这是 R2Nest 的容量上限，**不是 Cloudflare 的账单上限**。R2 的免费额度由整个 Cloudflare 账号共享，不是按应用分配的。直接通过 R2/S3 或其他方式写入会绕过这个限制；如果你需要强制执行容量上限，不要把 bucket 共享给未受 R2Nest 管理的写入端。

如果上传失败但不确定是否已经写入，先停止相关上传客户端，再在设置页执行 **取消未完成上传并重新统计**。它会中止未完成分片、重新扫描已存文件并清除失败操作的预留，不会删除已经完成的文件。

## 技术栈

- React 18 + TypeScript
- MUI v7
- Vite 5
- Cloudflare Pages Functions
- Cloudflare R2

不需要自备服务器、数据库或 Docker 环境。

## 反馈与贡献

欢迎所有使用者反馈问题、提出建议和参与改进：

- 欢迎到 GitHub 的 [Issues](https://github.com/pangYTou/R2Storage/issues) 提交遇到的问题或有关建议。
- 欢迎提交 [Pull Request](https://github.com/pangYTou/R2Storage/pulls)，修复 Bug、优化体验、补充文档。
- 觉得有帮助欢迎给项目点个 [Star](https://github.com/pangYTou/R2Storage) 支持一下。

感谢每一位使用者和贡献者。

## 致谢

R2Nest 的代码基础来 [fanchenggang/Davflare](https://github.com/fanchenggang/Davflare)。在它的代码基础上进行了精简和改造。

Davflare 最初起源于 [longern/FlareDrive](https://github.com/longern/FlareDrive)，其 WebDAV 部分参考了 [abersheeran/r2-webdav](https://github.com/abersheeran/r2-webdav)。感谢这些项目的作者和所有贡献者。

## 许可证

本项目使用 [MIT License](LICENSE)。

R2Nest 是个人开源项目，与 Cloudflare 没有隶属关系。
