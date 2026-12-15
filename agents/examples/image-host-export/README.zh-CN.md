# 图床客户端导出示例

[English](README.md) | [中文](README.zh-CN.md)

对应设置页 → **图床客户端（PicGo / ShareX / Typora）** 的示例。把 `https://drive.example.com` 替换成你的 Davflare **网盘** 地址，把 `YOUR_API_KEY` 换成真实的 `fd_…` 密钥。**绝对不要**提交有效密钥。

| 文件 | 客户端 | 说明 |
| --- | --- | --- |
| [`davflare.sxcu`](./davflare.sxcu) | ShareX | 修改密钥后双击导入 |
| [`typora-upload.sh`](./typora-upload.sh) | Typora | 自定义命令脚本；也可以使用设置页提供的一行 curl |
| [`../../../picgo-plugin-davflare/`](../../../picgo-plugin-davflare/) | PicGo / PicList | 本地安装，或通过 npm 安装（由仓库主人发布） |

## 10 分钟检查清单

1. 部署 Davflare，配置 `SITES_HOST`，保持 **API Key** 与 **图床** 开启，并创建一把密钥。
2. 选择一个客户端：
   - **PicGo / PicList：** 安装 `picgo-plugin-davflare`，设置站点 URL 与 API Key。
   - **ShareX：** 下载 / 修改 `.sxcu` 后导入。
   - **Typora：** 自定义命令 → 使用设置页提供的一行 curl（或本目录的 `.sh`）。
3. 上传一张测试图片；预期得到 `https://<SITES_HOST>/i/{id}`。

更多：[docs/sites.zh-CN.md](../../../docs/sites.zh-CN.md#10-分钟把-r2-变成-markdown-图床)。
