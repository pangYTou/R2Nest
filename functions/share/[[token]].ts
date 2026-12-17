interface ShareEnv {
  BUCKET: R2Bucket;
}

import { buildZipStream } from "../api/_zip";
import { contentDisposition } from "../api/_disposition";
import { isCollectionObject, isInternalKey, sha256Hex, timingSafeEqual } from "../api/_api";
import { applyStoredContentHardening, withUtf8Charset } from "../_contentType";

const SHARES_PREFIX = "_$flaredrive$/shares/";
const SHARE_COOKIE = "fd_share_code";

// 提取码尝试限流。按“客户端 IP + 分享 token”计数，错误达到阈值后在窗口内返回
// 429。Pages Functions 没有持久存储/KV 绑定，这是 isolate 内的基线防护；HTTP
// 层仍建议在 Cloudflare 侧再配一条对 /share/* 的 Rate Limiting 规则。
const CODE_ATTEMPT_LIMIT = 10;
const CODE_ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
type CodeAttempt = { failures: number; resetAt: number };
const codeAttempts = new Map<string, CodeAttempt>();

function codeAttemptKey(request: Request, token: string) {
  const ip = request.headers.get("CF-Connecting-IP")?.trim() || "unknown";
  return `${ip}:${token}`;
}

function tooManyCodeAttempts(entry: CodeAttempt): Response {
  const retryAfter = Math.max(
    1,
    Math.ceil((entry.resetAt - Date.now()) / 1000)
  );
  return new Response("Too many extract code attempts", {
    status: 429,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfter),
    },
  });
}

function pruneCodeAttempts(now: number) {
  if (codeAttempts.size < 1024) return;
  for (const [key, entry] of codeAttempts) {
    if (entry.resetAt <= now) codeAttempts.delete(key);
  }
}

function codeRateLimitResponse(
  request: Request,
  token: string
): Response | null {
  const key = codeAttemptKey(request, token);
  const entry = codeAttempts.get(key);
  if (!entry) return null;
  if (entry.resetAt <= Date.now()) {
    codeAttempts.delete(key);
    return null;
  }
  return entry.failures >= CODE_ATTEMPT_LIMIT
    ? tooManyCodeAttempts(entry)
    : null;
}

function recordCodeFailure(request: Request, token: string): Response | null {
  const now = Date.now();
  pruneCodeAttempts(now);
  const key = codeAttemptKey(request, token);
  let entry = codeAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { failures: 0, resetAt: now + CODE_ATTEMPT_WINDOW_MS };
  }
  entry.failures += 1;
  codeAttempts.set(key, entry);
  return entry.failures >= CODE_ATTEMPT_LIMIT
    ? tooManyCodeAttempts(entry)
    : null;
}

function clearCodeFailures(request: Request, token: string) {
  codeAttempts.delete(codeAttemptKey(request, token));
}

type Lang = "zh" | "en";

function inlineContentType(contentType: string) {
  return (
    contentType.startsWith("image/") ||
    contentType.startsWith("video/") ||
    contentType.startsWith("audio/") ||
    contentType === "application/pdf" ||
    contentType.startsWith("text/")
  );
}

// 分享内容来自用户上传、Content-Type 由上传方控制（可含 text/html、image/svg+xml）。
// 与 WebDAV 内联响应使用同一套加固：nosniff + 对非媒体类型加 CSP sandbox。
// 图片/音视频/PDF 等安全媒体不加 sandbox，否则 Chrome 会拒绝在其中渲染 PDF。

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function acceptLanguage(request: Request): Lang {
  return (request.headers.get("Accept-Language") || "")
    .toLowerCase()
    .includes("zh")
    ? "zh"
    : "en";
}

function tokenFromParams(params: Record<string, unknown>): string | null {
  const token = params.token;
  if (typeof token === "string") return token;
  if (Array.isArray(token)) return token[0] || null;
  return null;
}

function sharePath(token: string): string {
  return `/share/${encodeURIComponent(token)}`;
}

// 落地页内的下载/预览链接要继承 ?code=（旧式门禁直链），
// 让这些子请求能通过与页面相同的提取码授予（cookie 之外的路径）
function actionHref(request: Request, token: string, extra: Record<string, string>): string {
  const current = new URL(request.url).searchParams;
  const code = current.get("code");
  const params = new URLSearchParams(extra);
  if (!params.has("path") && current.has("path")) params.set("path", current.get("path")!);
  if (code) params.set("code", code);
  const query = params.toString();
  return query ? `${sharePath(token)}?${query}` : sharePath(token);
}

const PAGE_TEXT = {
  zh: {
    title: "文件分享",
    download: "下载",
    preview: "在线预览",
    copy: "复制全文",
    copied: "已复制",
    truncated: "内容较长，仅预览前一部分；完整内容请下载 .txt。",
    sizeLabel: "大小",
    sharedAtLabel: "分享时间",
    folderBadge: "文件夹",
    incorrectCode: "提取码不正确",
    formTitle: "提取文件",
    formHint: "请输入提取码后查看文件",
    formPlaceholder: "提取码",
    formSubmit: "提取",
  },
  en: {
    title: "Shared file",
    download: "Download",
    preview: "Preview",
    copy: "Copy all",
    copied: "Copied",
    truncated: "Preview shows the beginning only — download the .txt for the full text.",
    sizeLabel: "Size",
    sharedAtLabel: "Shared at",
    folderBadge: "Folder",
    incorrectCode: "Incorrect extract code",
    formTitle: "Extract file",
    formHint: "Enter the extract code to view the file",
    formPlaceholder: "Extract code",
    formSubmit: "Extract",
  },
};

const PAGE_CSS = `
:root {
  color-scheme: light dark;
  --bg: #f4f6f9;
  --card: #ffffff;
  --text: #0f172a;
  --muted: #64748b;
  --border: #e2e8f0;
  --primary: #2563eb;
  --primary-hover: #1d4ed8;
  --on-primary: #ffffff;
  --surface-soft: #f8fafc;
  --hover: #f1f5f9;
  --badge-text: #1d4ed8;
  --badge-bg: #eaf2ff;
  --shadow: rgba(15, 23, 42, .08);
  --error: #dc2626;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0b0f14;
    --card: #121821;
    --text: #e7eef7;
    --muted: #94a3b8;
    --border: #1e2a38;
    --primary: #60a5fa;
    --primary-hover: #3b82f6;
    --on-primary: #08111f;
    --surface-soft: #0f1620;
    --hover: rgba(148, 163, 184, .08);
    --badge-text: #93c5fd;
    --badge-bg: rgba(96, 165, 250, .16);
    --shadow: rgba(0, 0, 0, .45);
    --error: #f87171;
  }
}
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
  padding: 24px; font-family: "Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  background: var(--bg); color: var(--text); }
.card { background: var(--card); border-radius: 16px; padding: 32px 28px; width: min(92vw, 520px);
  box-shadow: 0 8px 24px var(--shadow); }
h1 { font-size: 1.2rem; margin: 10px 0 6px; word-break: break-all; line-height: 1.45; }
.bmark { display: flex; align-items: center; gap: 7px; font-weight: 700; font-size: .95rem;
  letter-spacing: -.02em; color: var(--primary); margin-bottom: 14px; }
.bmark img { width: 20px; height: 20px; display: block; }
.badge { display: inline-block; font-size: .78rem; font-weight: 600; color: var(--badge-text);
  background: var(--badge-bg); border-radius: 999px; padding: 3px 10px; }
p { color: var(--muted); font-size: .9rem; margin: 0 0 16px; }
.err { color: var(--error); }
.meta { margin: 14px 0 0; }
.meta div { display: flex; gap: 10px; font-size: .9rem; padding: 3px 0; }
.meta dt { color: var(--muted); flex: 0 0 auto; }
.meta dd { margin: 0; word-break: break-all; }
.ptitle { font-size: .95rem; margin: 20px 0 8px; }
.preview { border-radius: 8px; overflow: hidden; background: var(--surface-soft);
  display: flex; justify-content: center; }
.preview img, .preview video { display: block; max-width: 100%; max-height: 60vh; }
.preview audio { width: 100%; }
.preview iframe { display: block; width: 100%; height: 320px; border: 0; background: var(--card); }
a { color: var(--primary); }
input { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border);
  font-size: 1rem; margin-bottom: 12px; background: transparent; color: inherit; }
input::placeholder { color: var(--muted); }
button { width: 100%; border: 0; border-radius: 8px; padding: 11px 12px;
  background: var(--primary); color: var(--on-primary); font-weight: 600; font-size: 1rem; cursor: pointer; }
.btn { display: block; margin-top: 20px; border-radius: 8px; padding: 11px 12px;
  background: var(--primary); color: var(--on-primary); font-weight: 600; font-size: 1rem; cursor: pointer;
  text-align: center; text-decoration: none; }
.btn-row { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; }
.btn-row .btn, .btn-row button.copy { flex: 1 1 140px; margin-top: 0; width: auto; }
button.copy { border: 1px solid var(--border); border-radius: 8px; padding: 11px 12px;
  background: transparent; color: inherit; font-weight: 600; font-size: 1rem; cursor: pointer; }
button.copy:hover { background: var(--hover); }
.card.paste { width: min(94vw, 720px); }
.paste-body { margin: 0; max-height: 60vh; overflow: auto; padding: 14px 16px;
  border-radius: 8px; background: var(--surface-soft);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  font-size: .88rem; line-height: 1.55; white-space: pre-wrap; word-break: break-word; }
.hint { font-size: .82rem; color: var(--muted); margin: 10px 0 0; }
button:hover, .btn:hover { background: var(--primary-hover); }
button:focus-visible, .btn:focus-visible, input:focus-visible, button.copy:focus-visible {
  outline: 2px solid var(--primary); outline-offset: 2px; }
`;

function htmlResponse(html: string, status = 200) {
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function typeLabel(contentType: string, lang: Lang): string {
  const t = contentType.toLowerCase();
  const zh = lang === "zh";
  if (t.startsWith("image/")) return zh ? "图片" : "Image";
  if (t.startsWith("video/")) return zh ? "视频" : "Video";
  if (t.startsWith("audio/")) return zh ? "音频" : "Audio";
  if (t === "application/pdf") return zh ? "PDF 文档" : "PDF document";
  if (t.startsWith("text/")) return zh ? "文本文件" : "Text file";
  if (t === "application/zip" || t === "application/gzip") {
    return zh ? "压缩包" : "Archive";
  }
  if (t === "application/json") return zh ? "JSON 文件" : "JSON file";
  return zh ? "文件" : "File";
}

// 与前端 inlineContentType 对齐的预览形态；embed = iframe（PDF/文本）
function previewKind(contentType: string): "image" | "video" | "audio" | "embed" | null {
  const t = contentType.toLowerCase();
  if (t.startsWith("image/")) return "image";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  // text/plain gets an inline monospace paste preview on the landing page
  if (isPlainText(contentType)) return null;
  if (t === "application/pdf" || t.startsWith("text/")) return "embed";
  return null;
}

/** text/plain (+ optional charset) — Paste / notepad shares */
function isPlainText(contentType: string): boolean {
  return contentType.split(";")[0].trim().toLowerCase() === "text/plain";
}

/** Cap inline paste preview so huge notes still get a fast landing page */
const TEXT_PREVIEW_MAX_BYTES = 512 * 1024;

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${i === 0 ? value : value.toFixed(1)} ${units[i]}`;
}

// 无 JS 的稳定时间格式：固定按上海时间（UTC+8）展示，不随访问者浏览器时区变化。
// Asia/Shanghai 自 1991 年起没有夏令时，固定 +8 小时与 IANA 时区一致。
function formatShanghaiDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const shanghai = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${shanghai.getUTCFullYear()}-${pad(shanghai.getUTCMonth() + 1)}-${pad(shanghai.getUTCDate())} ${pad(shanghai.getUTCHours())}:${pad(shanghai.getUTCMinutes())} UTC+8`;
}

function previewElement(kind: "image" | "video" | "audio" | "embed", href: string, name: string, previewText: string) {
  const src = escapeHtml(href);
  switch (kind) {
    case "image":
      return `<img src="${src}" alt="${escapeHtml(name)}" />`;
    case "video":
      return `<video src="${src}" controls preload="metadata"></video>`;
    case "audio":
      return `<audio src="${src}" controls preload="metadata"></audio>`;
    case "embed":
      return `<iframe src="${src}" title="${escapeHtml(previewText)}"></iframe>`;
  }
}

type LandingPage = {
  lang: Lang;
  name: string;
  isDir: boolean;
  contentType: string;
  size: number | null;
  createdAt: string | null;
  downloadHref: string;
  previewHref: string;
  /** Escaped-ready raw text for text/plain paste preview (already decoded) */
  textBody?: string | null;
  textTruncated?: boolean;
  navigation?: string;
  directory?: string;
};

function renderLandingPage(options: LandingPage) {
  const t = PAGE_TEXT[options.lang];
  const name = escapeHtml(options.name);
  const badge = options.isDir ? t.folderBadge : typeLabel(options.contentType, options.lang);
  const created = options.createdAt ? formatShanghaiDate(options.createdAt) : "";
  const kind = options.isDir ? null : previewKind(options.contentType);
  const showPaste = typeof options.textBody === "string";
  const pasteMarkup = showPaste
    ? `<h2 class="ptitle">${t.preview}</h2>
  <pre id="paste-body" class="paste-body">${escapeHtml(options.textBody!)}</pre>
  ${options.textTruncated ? `<p class="hint">${t.truncated}</p>` : ""}`
    : "";
  const previewMarkup =
    !showPaste && kind && options.previewHref
      ? `<h2 class="ptitle">${t.preview}</h2>
  <div class="preview">${previewElement(kind, options.previewHref, options.name, t.preview)}</div>`
      : "";
  const actions = showPaste
    ? `<div class="btn-row">
    <button type="button" class="copy" id="paste-copy" data-copied="${escapeHtml(t.copied)}">${t.copy}</button>
    <a class="btn" href="${escapeHtml(options.downloadHref)}" download>${t.download}</a>
  </div>
  <script>
(function () {
  var btn = document.getElementById("paste-copy");
  var pre = document.getElementById("paste-body");
  if (!btn || !pre) return;
  var label = btn.textContent;
  var copied = btn.getAttribute("data-copied") || "Copied";
  function ok() {
    btn.textContent = copied;
    setTimeout(function () { btn.textContent = label; }, 1500);
  }
  function fallback() {
    var range = document.createRange();
    range.selectNodeContents(pre);
    var sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    sel.addRange(range);
    try { document.execCommand("copy"); ok(); } catch (e) {}
    sel.removeAllRanges();
  }
  btn.addEventListener("click", function () {
    var text = pre.textContent || "";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok).catch(fallback);
    } else {
      fallback();
    }
  });
})();
  </script>`
    : `<a class="btn" href="${escapeHtml(options.downloadHref)}" download>${t.download}${options.isDir ? " ZIP" : ""}</a>`;
  const html = `<!DOCTYPE html>
<html lang="${options.lang === "zh" ? "zh-CN" : "en"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${name} · ${t.title}</title>
  <link rel="icon" href="/favicon.png?v=nest-cradle" />
  <style>${PAGE_CSS}
  .card.browser { width: min(1200px, 100%); max-width: 1200px; }
  .browser .preview iframe { height: 75vh; }
  .browser .preview img, .browser .preview video { max-height: 75vh; margin: auto; }
  .entries { list-style: none; padding: 0; text-align: left; }
  .entries li { display: flex; gap: 16px; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid var(--border); }
  .entries a { overflow-wrap: anywhere; }
  .entries small { white-space: nowrap; }
  </style>
</head>
<body>
  <main class="card${showPaste ? " paste" : ""}${options.navigation !== undefined || options.directory !== undefined ? " browser" : ""}">
    <header class="bmark"><img src="/favicon.png?v=nest-cradle" alt="" width="20" height="20">R2Nest</header>
    ${options.navigation || ""}
    <span class="badge">${escapeHtml(badge)}</span>
    <h1>${name}</h1>
    <dl class="meta">
      ${options.size !== null ? `<div><dt>${t.sizeLabel}</dt><dd>${escapeHtml(formatSize(options.size))}</dd></div>` : ""}
      ${created ? `<div><dt>${t.sharedAtLabel}</dt><dd>${escapeHtml(created)}</dd></div>` : ""}
    </dl>
    ${pasteMarkup}
    ${previewMarkup}
    ${options.directory || ""}
    ${actions}
  </main>
</body>
</html>`;
  return htmlResponse(html);
}

function extractForm(error: string | undefined, action: string, lang: Lang) {
  const t = PAGE_TEXT[lang];
  const message = error
    ? `<p class="err">${escapeHtml(error)}</p>`
    : `<p>${t.formHint}</p>`;
  const html = `<!DOCTYPE html>
<html lang="${lang === "zh" ? "zh-CN" : "en"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${t.formTitle} · R2Nest</title>
  <link rel="icon" href="/favicon.png?v=nest-cradle" />
  <style>${PAGE_CSS}</style>
</head>
<body>
  <form class="card" method="post" action="${escapeHtml(action)}">
    <header class="bmark"><img src="/favicon.png?v=nest-cradle" alt="" width="20" height="20">R2Nest</header>
    <h1>${t.formTitle}</h1>
    ${message}
    <input name="code" type="text" maxlength="32" autocomplete="off" placeholder="${t.formPlaceholder}" autofocus />
    <button type="submit">${t.formSubmit}</button>
  </form>
</body>
</html>`;
  return htmlResponse(html, error ? 403 : 200);
}

type ShareMeta = {
  key?: string;
  isDir?: boolean;
  expiresAt?: string | null;
  createdAt?: string | null;
  extractCode?: string;
};

async function loadMeta(bucket: R2Bucket, token: string): Promise<ShareMeta | null> {
  const metadataObject = await bucket.get(`${SHARES_PREFIX}${token}.json`);
  if (metadataObject === null) return null;
  const parsed = (await metadataObject.json()) as ShareMeta;
// 防御性：拒绝历史遗留/绕过校验创建的内部对象分享（trash 等内部元数据）
  if (parsed && typeof parsed.key === "string" && isInternalKey(parsed.key)) {
    return null;
  }
  return parsed;
}

async function selectSharePath(bucket: R2Bucket, request: Request, metadata: ShareMeta): Promise<Response | void> {
  const relative = new URL(request.url).searchParams.get("path") || "";
  if (!relative) return;
  if (!metadata.isDir || relative.split("/").some((part) => !part || part === "." || part === "..") ||
      /[\\\u0000-\u001f]/.test(relative) || isInternalKey(relative)) {
    return new Response("Invalid share path", { status: 400 });
  }
  const key = `${metadata.key!.replace(/\/$/, "")}/${relative}`;
  const object = await bucket.head(key);
  const isDir = isCollectionObject(object) || (object === null &&
    (await bucket.list({ prefix: `${key}/`, limit: 1 })).objects.length > 0);
  if (object === null && !isDir) return new Response("File not found", { status: 404 });
  metadata.key = key;
  metadata.isDir = isDir;
}

function shareNavigation(request: Request, token: string): string {
  const relative = new URL(request.url).searchParams.get("path") || "";
  if (!relative) return "";
  const parent = relative.split("/").slice(0, -1).join("/");
  return `<nav><a href="${escapeHtml(actionHref(request, token, { path: parent }))}">${acceptLanguage(request) === "zh" ? "返回上级目录" : "Back to folder"}</a></nav>`;
}

async function directoryEntries(bucket: R2Bucket, request: Request, token: string, key: string): Promise<string> {
  const params = new URL(request.url).searchParams;
  const relative = params.get("path") || "";
  const prefix = `${key.replace(/\/$/, "")}/`;
  const listing = await bucket.list({ prefix, delimiter: "/", limit: 200, cursor: params.get("cursor") || undefined, include: ["httpMetadata", "customMetadata"] });
  const entries = new Map<string, { directory: boolean; size: number }>();
  for (const folder of listing.delimitedPrefixes) entries.set(folder.slice(prefix.length).replace(/\/$/, ""), { directory: true, size: 0 });
  for (const object of listing.objects) {
    const name = object.key.slice(prefix.length);
    if (name) entries.set(name, { directory: entries.get(name)?.directory || isCollectionObject(object), size: object.size });
  }
  const rows = [...entries].filter(([name]) => !isInternalKey(name) && name !== "." && name !== "..").sort(([first, left], [second, right]) =>
    Number(right.directory) - Number(left.directory) || first.localeCompare(second)).map(([name, entry]) => {
    const href = actionHref(request, token, { path: relative ? `${relative}/${name}` : name });
    return `<li><a href="${escapeHtml(href)}">${escapeHtml(name)}${entry.directory ? "/" : ""}</a><small>${entry.directory ? "" : escapeHtml(formatSize(entry.size))}</small></li>`;
  });
  const zh = acceptLanguage(request) === "zh";
  const next = listing.truncated ? `<a href="${escapeHtml(actionHref(request, token, { cursor: listing.cursor }))}">${zh ? "下一页" : "Next page"}</a>` : "";
  return `<ul class="entries">${rows.join("") || `<li>${zh ? "空文件夹" : "Empty folder"}</li>`}</ul>${next}`;
}

// 与 /api/download、WebDAV GET 相同的 Content-Range 计算（R2 range 语义）
function calcContentRange(object: R2ObjectBody) {
  let rangeOffset = 0;
  let rangeEnd = object.size - 1;
  if (object.range) {
    if ("suffix" in object.range) {
      rangeOffset = Math.max(object.size - object.range.suffix, 0);
    } else {
      rangeOffset = object.range.offset ?? 0;
      const length = object.range.length ?? object.size - rangeOffset;
      rangeEnd = Math.min(rangeOffset + length - 1, object.size - 1);
    }
  }
  return { rangeOffset, rangeEnd };
}

function getCookieValue(cookieHeader: string | null, name: string): string {
  if (!cookieHeader) return "";
  for (const pair of cookieHeader.split(";")) {
    const eq = pair.indexOf("=");
    if (eq < 0) continue;
    if (pair.slice(0, eq).trim() === name) return pair.slice(eq + 1).trim();
  }
  return "";
}

// 提取码门禁：兼容 ?code= 查询参数（旧链接/直链），也接受表单 POST 成功后
// 种下的 path 级 cookie（cookie 里存的是码的 SHA-256，不回存明文）。
async function gateExtractCode(request: Request, metadata: ShareMeta, action: string, token: string) {
  const required = String(metadata.extractCode || "").trim();
  if (!required) return null;
  const provided = new URL(request.url).searchParams.get("code") || "";
  const cookieHash = getCookieValue(request.headers.get("Cookie"), SHARE_COOKIE);
  const lang = acceptLanguage(request);
  if (!provided && !cookieHash) {
    return extractForm(undefined, action, lang);
  }
  const limited = codeRateLimitResponse(request, token);
  if (limited) return limited;
  const providedOk = Boolean(provided) && timingSafeEqual(provided, required);
  const cookieOk =
    Boolean(cookieHash) &&
    timingSafeEqual(cookieHash, await sha256Hex(required));
  if (providedOk || cookieOk) {
    clearCodeFailures(request, token);
    return null;
  }
  const failed = recordCodeFailure(request, token);
  if (failed) return failed;
  return extractForm(PAGE_TEXT[lang].incorrectCode, action, lang);
}

async function loadFormCode(request: Request): Promise<string> {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.toLowerCase().includes("application/x-www-form-urlencoded")) {
    return "";
  }
  try {
    return (new URLSearchParams(await request.text()).get("code") || "").trim();
  } catch {
    return "";
  }
}

export const onRequestPost: PagesFunction<ShareEnv> = async (context) => {
  const { request, env, params } = context;
  const token = tokenFromParams(params);
  if (!token) return new Response("Not found", { status: 404 });
  const relative = new URL(request.url).searchParams.get("path");
  const target = relative ? `${sharePath(token)}?${new URLSearchParams({ path: relative })}` : sharePath(token);

  const metadata = await loadMeta(env.BUCKET, token);
  if (metadata === null || !metadata.key) {
    return new Response("分享链接不存在或已撤销", { status: 404 });
  }
  if (
    metadata.expiresAt &&
    new Date(metadata.expiresAt).getTime() <= Date.now()
  ) {
    return new Response("分享链接已过期", { status: 410 });
  }

  const required = String(metadata.extractCode || "").trim();
  if (!required) {
    return new Response(null, { status: 303, headers: { Location: target } });
  }

  const provided = await loadFormCode(request);
  if (!provided) return extractForm(undefined, target, acceptLanguage(request));
  const limited = codeRateLimitResponse(request, token);
  if (limited) return limited;
  if (!timingSafeEqual(provided, required)) {
    const failed = recordCodeFailure(request, token);
    if (failed) return failed;
    return extractForm(PAGE_TEXT[acceptLanguage(request)].incorrectCode, target, acceptLanguage(request));
  }
  clearCodeFailures(request, token);

  // 校验通过：种下 Path 限定到本分享的 HttpOnly 会话 cookie（存码的哈希），
  // 303 回不带 code 的干净链接。后续 GET/HEAD（含视频拖动的 Range 请求）
  // 自动带上 cookie，提取码不再出现在 URL、浏览器历史和访问日志里。
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const headers = new Headers({ Location: target });
  headers.append(
    "Set-Cookie",
    `${SHARE_COOKIE}=${await sha256Hex(required)}; Path=${sharePath(token)}; HttpOnly; SameSite=Lax${secure}`
  );
  return new Response(null, { status: 303, headers });
};

export const onRequestGet: PagesFunction<ShareEnv> = async (context) => {
  const { request, env, params } = context;
  const token = tokenFromParams(params);
  if (!token) return new Response("Not found", { status: 404 });

  const metadata = await loadMeta(env.BUCKET, token);
  if (metadata === null) {
    return new Response("分享链接不存在或已撤销", { status: 404 });
  }
  if (!metadata.key) return new Response("Not found", { status: 404 });

  if (
    metadata.expiresAt &&
    new Date(metadata.expiresAt).getTime() <= Date.now()
  ) {
    return new Response("分享链接已过期", { status: 410 });
  }

  const gated = await gateExtractCode(request, metadata, actionHref(request, token, {}), token);
  if (gated) return gated;

  const folderShare = metadata.isDir;
  const invalidPath = await selectSharePath(env.BUCKET, request, metadata);
  if (invalidPath) return invalidPath;

  const url = new URL(request.url);
  const wantsDownload = url.searchParams.get("download") === "1";
  const wantsRaw = url.searchParams.get("raw") === "1";
  const name = metadata.key.split("/").pop() || "download";
  const downloadHref = actionHref(request, token, { download: "1" });

  if (metadata.isDir) {
    if (!wantsDownload && !wantsRaw) {
      return renderLandingPage({
        lang: acceptLanguage(request),
        name,
        isDir: true,
        contentType: "application/x-directory",
        size: null,
        createdAt: metadata.createdAt ?? null,
        downloadHref,
        previewHref: "",
        navigation: shareNavigation(request, token),
        directory: await directoryEntries(env.BUCKET, request, token, metadata.key),
      });
    }
    const stream = await buildZipStream(env.BUCKET, [metadata.key], {
      stripPrefix: metadata.key,
    });
    const headers = new Headers();
    headers.set("Content-Type", "application/zip");
    headers.set("Cache-Control", "no-store");
    applyStoredContentHardening(headers, "application/zip");
    headers.set("Content-Disposition", contentDisposition(`${name}.zip`, "attachment", "download.zip"));
    return new Response(stream, { headers });
  }

  if (!wantsDownload && !wantsRaw) {
    const head = await env.BUCKET.head(metadata.key);
    if (head === null) return new Response("File not found", { status: 404 });
    const contentType = head.httpMetadata?.contentType || "application/octet-stream";
    let textBody: string | null = null;
    let textTruncated = false;
    if (isPlainText(contentType)) {
      if (head.size <= TEXT_PREVIEW_MAX_BYTES) {
        const full = await env.BUCKET.get(metadata.key);
        if (full === null) return new Response("File not found", { status: 404 });
        textBody = await full.text();
      } else {
        const partial = await env.BUCKET.get(metadata.key, {
          range: { offset: 0, length: TEXT_PREVIEW_MAX_BYTES },
        });
        if (partial === null || !("text" in partial)) {
          return new Response("File not found", { status: 404 });
        }
        textBody = await partial.text();
        textTruncated = true;
      }
    }
    return renderLandingPage({
      lang: acceptLanguage(request),
      name,
      isDir: false,
      contentType,
      size: head.size,
      createdAt: metadata.createdAt ?? null,
      downloadHref,
      previewHref: actionHref(request, token, { raw: "1" }),
      textBody,
      textTruncated,
      navigation: folderShare ? shareNavigation(request, token) : undefined,
    });
  }

  const object = await env.BUCKET.get(metadata.key, {
    range: request.headers,
  });
  if (object === null || !("body" in object)) {
    return new Response("File not found", { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "no-store");

  const contentType = withUtf8Charset(
    object.httpMetadata?.contentType || "application/octet-stream"
  );
  headers.set("Content-Type", contentType);
  applyStoredContentHardening(headers, contentType);
  // ?download=1 固定 attachment 直链下载；?raw=1 内联给落地页预览，
  // 非预览安全类型回退 attachment（octet-stream 等浏览器也不会内联渲染）
  const disposition =
    wantsDownload || !inlineContentType(contentType) ? "attachment" : "inline";
  // 与 /api/download、/api/archive 同一 helper：ASCII filename= 回退 + filename*（老版 curl -OJ 不再存成 token）
  headers.set("Content-Disposition", contentDisposition(name, disposition, "download"));

  // Range 支持（视频拖动/断点续传）：R2 返回部分对象时给出 206 与正确的
  // Content-Range/Content-Length，覆盖 writeHttpMetadata 写入的全量 Content-Length。
  const rangeRequested =
    request.headers.has("Range") && object.range !== undefined;
  let status = 200;
  if (rangeRequested) {
    const { rangeOffset, rangeEnd } = calcContentRange(object);
    headers.set(
      "Content-Range",
      `bytes ${rangeOffset}-${rangeEnd}/${object.size}`
    );
    headers.set("Content-Length", String(rangeEnd - rangeOffset + 1));
    status = 206;
  }

  return new Response(object.body, { status, headers });
};

export const onRequestHead: PagesFunction<ShareEnv> = async (context) => {
  const { request, env, params } = context;
  const token = tokenFromParams(params);
  if (!token) return new Response(null, { status: 404 });
  const target = sharePath(token);

  const metadata = await loadMeta(env.BUCKET, token);
  if (metadata === null || !metadata.key) return new Response(null, { status: 404 });
  if (
    metadata.expiresAt &&
    new Date(metadata.expiresAt).getTime() <= Date.now()
  ) {
    return new Response(null, { status: 410 });
  }
  const gated = await gateExtractCode(request, metadata, target, token);
  if (gated) {
    return new Response(null, {
      // HEAD 不返回落地页/表单正文；未通过门禁的历史语义是 403，但限流要保留 429。
      status: gated.status === 429 ? 429 : 403,
    });
  }

  const invalidPath = await selectSharePath(env.BUCKET, request, metadata);
  if (invalidPath) return new Response(null, { status: invalidPath.status });

  const url = new URL(request.url);
  const wantsDownload = url.searchParams.get("download") === "1";
  const wantsRaw = url.searchParams.get("raw") === "1";

  // HEAD 与 GET 语义对齐：默认落地页 text/html；?download=1 / ?raw=1 才是 zip/文件本体
  if (!wantsDownload && !wantsRaw) {
    return new Response(null, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // 目录分享下载的是 zip 流，无固定长度
  if (metadata.isDir) {
    return new Response(null, {
      headers: {
        "Content-Type": "application/zip",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const object = await env.BUCKET.head(metadata.key);
  if (object === null) return new Response(null, { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  const contentType = withUtf8Charset(
    object.httpMetadata?.contentType || "application/octet-stream"
  );
  headers.set("Content-Type", contentType);
  headers.set("Cache-Control", "no-store");
  applyStoredContentHardening(headers, contentType);
  return new Response(null, { headers });
};
