/** 通用 API 工具：响应、Basic 鉴权、哈希与内部路径归一化。 */
export const INTERNAL_PREFIX = "_$flaredrive$/";

export function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function textResponse(message: string, status: number) {
  return new Response(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// UTF-8 安全 Base64：btoa 只接受 Latin-1，非 ASCII 用户名/密码会抛异常。
// TextEncoder 输出 UTF-8 bytes 后按字节转 binary string。
export function utf8ToBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Basic 认证统一入口：常数时间比较整个 Authorization 头，
// 各端点不要再用 `===` 明文比对凭据。
export function verifyBasicAuth(
  request: Request,
  username: string,
  password: string
): boolean {
  // fail closed：凭据未配置或为空时一律拒绝，避免 btoa("undefined:undefined")/
  // btoa(":") 这类固定值成为可被猜中的有效 Basic 头。
  if (!username || !password) return false;
  const authorization = request.headers.get("Authorization") || "";
  const expected = `Basic ${utf8ToBase64(`${username}:${password}`)}`;
  return timingSafeEqual(authorization, expected);
}

export function isInternalKey(key: string) {
  // normalizeDirKey strips a trailing slash, so the bare internal root
  // ("_$flaredrive$") must match exactly — startsWith(INTERNAL_PREFIX)
  // alone requires "_$flaredrive$/". Also catch nested bare roots after
  // the same normalize (e.g. "wrap/_$flaredrive$"). Do NOT use a bare
  // startsWith("_$flaredrive$") — that would false-positive user folders
  // like "_$flaredrive$backup".
  return (
    key === "_$flaredrive$" ||
    key.startsWith(INTERNAL_PREFIX) ||
    key.includes("/_$flaredrive$/") ||
    key.endsWith("/_$flaredrive$")
  );
}

export function isCollectionObject(
  object: { httpMetadata?: R2HTTPMetadata; customMetadata?: Record<string, string> } | null
) {
  if (!object) return false;
  return (
    object.customMetadata?.resourcetype === "<collection />" ||
    object.httpMetadata?.contentType === "application/x-directory"
  );
}

/**
 * 归一化 path 参数。**不再做 URL 解码**：查询参数经 URLSearchParams 已解码过一次，
 * JSON 正文里本来就是原始键；再 decodeURIComponent 一次会把文件名里的字面量 `%XX`
 * 当成转义（`%2e` → `.`、`a%2Fb` → `a/b`），指到别的对象上。
 */
export function decodeRawPath(raw: string | null): string {
  const path = (raw || "").trim();
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function splitSafeParts(path: string): string[] | Response {
  const parts = path.split("/").filter((part) => part && part !== ".");
  if (parts.some((part) => part === "..")) {
    return textResponse("路径不合法", 400);
  }
  return parts;
}

// 目录键：允许结尾斜杠（自动剥掉），文件与目录通用
export function normalizeDirKey(raw: string | null): string | Response {
  const decoded = decodeRawPath(raw);
  if (!decoded) return textResponse("缺少 path 参数", 400);
  const parts = splitSafeParts(decoded);
  if (parts instanceof Response) return parts;
  if (parts.length === 0) return textResponse("缺少 path 参数", 400);
  const key = parts.join("/");
  if (isInternalKey(key)) return textResponse("禁止访问内部目录", 400);
  return key;
}

export async function ensureFolderMarkers(bucket: R2Bucket, folder: string) {
  if (!folder) return;
  const parts = folder.replace(/\/$/, "").split("/").filter(Boolean);
  let current = "";
  for (const part of parts) {
    current = current ? `${current}/${part}` : part;
    const head = await bucket.head(current);
    if (head === null) {
      await bucket.put(current, new Uint8Array(), {
        httpMetadata: { contentType: "application/x-directory" },
        customMetadata: { resourcetype: "<collection />" },
      });
    }
  }
}
