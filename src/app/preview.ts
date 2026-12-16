import { FileItem } from "./types";

export const TEXT_PREVIEW_MAX_BYTES = 2 * 1024 * 1024;

const TEXT_EXTENSIONS = new Set("txt md markdown json jsonc html htm xml svg css scss less js jsx mjs cjs ts tsx vue svelte py rb go rs java kt c h cpp hpp cs php sh bash zsh yaml yml toml ini conf cfg env properties csv tsv log sql graphql gql proto dockerfile gitignore editorconfig lock".split(" "));
const TEXT_CONTENT_TYPES = new Set("application/json application/xml application/javascript application/x-javascript application/ecmascript application/typescript application/yaml application/x-yaml application/toml application/graphql application/sql application/x-sh application/x-httpd-php application/xhtml+xml".split(" "));
const TEXT_BASENAMES = new Set(["dockerfile","editorconfig"]);
export type FileIconKind = "folder" | "image" | "video" | "audio" | "pdf" | "word" | "spreadsheet" | "zip" | "json" | "html" | "css" | "js" | "code" | "text" | "csv" | "shell" | "slides" | "ebook" | "font" | "other";

// 上传到 R2 的文件 contentType 可能是 application/octet-stream，或干脆为空。
// 先按扩展名识别，避免 docx / xlsx / mp4 等全部退化成通用文件图标。
const ICON_BY_EXTENSION: Record<string, FileIconKind> = {
  "7z": "zip", aac: "audio", aif: "audio", aiff: "audio", apng: "image", avi: "video", avif: "image", azw3: "ebook",
  bash: "shell", bmp: "image", bz2: "zip", cjs: "js", conf: "code", cfg: "code", cpp: "code", cs: "code", css: "css", csv: "csv",
  doc: "word", docm: "word", docx: "word", dot: "word", dotx: "word", dps: "slides", eot: "font", env: "code", epub: "ebook",
  et: "spreadsheet", fb2: "ebook", flac: "audio", flv: "video", gif: "image", go: "code", gql: "code", graphql: "code", gz: "zip",
  h: "code", heic: "image", heif: "image", hpp: "code", htm: "html", html: "html", ico: "image", ini: "code", java: "code",
  jpeg: "image", jpg: "image", js: "js", json: "json", jsonc: "json", jsx: "js", key: "slides", kt: "code", less: "css", lock: "code",
  log: "text", m4a: "audio", m4v: "video", markdown: "text", md: "text", mid: "audio", midi: "audio", mjs: "js", mkv: "video",
  mobi: "ebook", mov: "video", mp3: "audio", mp4: "video", mpeg: "video", mpg: "video", numbers: "spreadsheet", odp: "slides",
  ods: "spreadsheet", odt: "word", oga: "audio", ogg: "audio", ogv: "video", opus: "audio", otf: "font", pages: "word", php: "code",
  png: "image", pot: "slides", potx: "slides", pps: "slides", ppsx: "slides", ppt: "slides", pptm: "slides", pptx: "slides",
  proto: "code", py: "code", rar: "zip", rb: "code", rs: "code", rtf: "word", scss: "css", sh: "shell", sql: "code", svg: "code",
  svelte: "code", tar: "zip", tgz: "zip", tif: "image", tiff: "image", toml: "code", ts: "js", tsv: "csv", tsx: "js", ttf: "font",
  txt: "text", vue: "code", wav: "audio", webm: "video", webp: "image", wma: "audio", wmv: "video", woff: "font", woff2: "font",
  wps: "word", xls: "spreadsheet", xlsb: "spreadsheet", xlsm: "spreadsheet", xlsx: "spreadsheet", xlt: "spreadsheet",
  xltx: "spreadsheet", xml: "code", xz: "zip", yaml: "code", yml: "code", zip: "zip", zsh: "shell",
};
const WORD_MIME = /wordprocessingml|msword|opendocument\.text|application\/rtf/;
const SPREADSHEET_MIME = /spreadsheetml|ms-excel|opendocument\.spreadsheet/;
const SLIDES_MIME = /presentationml|ms-powerpoint|opendocument\.presentation/;
function basenameLower(name: string) { return (name.replace(/\/$/, "").split("/").pop() ?? "").toLowerCase(); }
export function fileExtension(name: string) { const base = basenameLower(name); if (!base) return ""; if (base.startsWith(".") && base.indexOf(".", 1) === -1) return base.slice(1); const dot = base.lastIndexOf("."); return dot > 0 ? base.slice(dot + 1) : ""; }
export function mimeType(contentType: string | undefined) { return (contentType || "").toLowerCase().split(";")[0].trim(); }
export function isTextPreviewable(file: { name: string; contentType?: string; isDir?: boolean }) { if (file.isDir) return false; const base = basenameLower(file.name); const ext = fileExtension(file.name); const type = mimeType(file.contentType); if (TEXT_BASENAMES.has(base)) return true; if (ext && TEXT_EXTENSIONS.has(ext)) return true; if (!type) return false; if (type.startsWith("text/")) return true; if (TEXT_CONTENT_TYPES.has(type)) return true; return type.endsWith("+xml") || type.endsWith("+json"); }
export function isMediaPreviewable(file: { contentType?: string; isDir?: boolean }) { if (file.isDir) return false; const type = mimeType(file.contentType); return (type.startsWith("image/") && type !== "image/svg+xml") || type.startsWith("video/") || type.startsWith("audio/") || type === "application/pdf"; }
export function isJsonFile(file: { name: string; contentType?: string }) { const ext = fileExtension(file.name); const type = mimeType(file.contentType); return ext === "json" || ext === "jsonc" || type === "application/json" || type.endsWith("+json"); }
export function isPreviewable(file: FileItem) { return isMediaPreviewable(file) || isTextPreviewable(file); }
export function fileIconKind(file: { name?: string; contentType?: string; isDir?: boolean }): FileIconKind {
  const type = mimeType(file.contentType);
  if (file.isDir || type === "application/x-directory") return "folder";
  const ext = fileExtension(file.name || "");
  if (type.startsWith("image/") && ext !== "svg") return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  if (type === "application/pdf") return "pdf";
  const extKind = Object.prototype.hasOwnProperty.call(ICON_BY_EXTENSION, ext) ? ICON_BY_EXTENSION[ext] : undefined;
  if (extKind) return extKind;
  if (WORD_MIME.test(type)) return "word";
  if (SPREADSHEET_MIME.test(type)) return "spreadsheet";
  if (SLIDES_MIME.test(type)) return "slides";
  if (type === "application/zip" || type === "application/gzip") return "zip";
  if (type === "application/json" || type.endsWith("+json")) return "json";
  if (type === "text/html") return "html";
  if (type === "text/css") return "css";
  if (type.includes("javascript") || type.includes("typescript")) return "js";
  if (type === "text/csv") return "csv";
  if (type === "application/x-sh") return "shell";
  if (isTextPreviewable({ name: file.name || "", contentType: type })) return "code";
  return "other";
}
export function prettyJsonOrRaw(raw: string): { text: string; parseError: boolean } { try { return { text: JSON.stringify(JSON.parse(raw), null, 2), parseError: false }; } catch { return { text: raw, parseError: true }; } }
export async function readResponseTextCapped(response: Response, maxBytes = TEXT_PREVIEW_MAX_BYTES): Promise<{ ok: true; text: string; size: number } | { ok: false; tooLarge: true; size: number }> {
  const headerLen = Number(response.headers.get("content-length") || 0);
  if (headerLen > maxBytes) { try { await response.body?.cancel(); } catch {} return { ok: false, tooLarge: true, size: headerLen }; }
  if (!response.body) { const blob = await response.blob(); if (blob.size > maxBytes) return { ok: false, tooLarge: true, size: blob.size }; return { ok: true, text: await blob.text(), size: blob.size }; }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > maxBytes) { try { await reader.cancel(); } catch {} return { ok: false, tooLarge: true, size: Math.max(headerLen, received) }; }
    chunks.push(value);
  }
  const all = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.byteLength; }
  return { ok: true, text: new TextDecoder("utf-8").decode(all), size: received };
}
