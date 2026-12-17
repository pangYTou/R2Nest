import { timingSafeEqual, verifyBasicAuth } from "./_api";

export const SESSION_COOKIE_NAME = "r2nest_session";
export const SESSION_DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60;
const SESSION_MIN_TTL_SECONDS = 5 * 60;
const SESSION_MAX_TTL_SECONDS = 30 * 24 * 60 * 60;
const SESSION_VERSION = 1;

interface SessionClaims {
  v: number;
  sub: string;
  iat: number;
  exp: number;
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function encodeBase64Url(value: string) {
  return bytesToBase64Url(new TextEncoder().encode(value));
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  let base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  base64 += "=".repeat((4 - (base64.length % 4)) % 4);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/**
 * 会话签名密钥材料。同时混入密码，修改 WebDAV 密码会让旧会话立即失效；
 * 强烈建议再配置独立的 SESSION_SECRET，避免仅由密码提供签名熵。
 */
function sessionKeyMaterial(
  username: string,
  password: string,
  sessionSecret: string | undefined
) {
  return `r2nest-session-v1\0${username}\0${sessionSecret || ""}\0${password}`;
}

async function signPayload(
  payload: string,
  username: string,
  password: string,
  sessionSecret: string | undefined
) {
  if (!username || !password) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(
      sessionKeyMaterial(username, password, sessionSecret)
    ),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload)
  );
  return bytesToBase64Url(new Uint8Array(signature));
}

export function parseSessionTtlSeconds(raw: string | undefined) {
  const value = Number(raw);
  if (!Number.isFinite(value)) return SESSION_DEFAULT_TTL_SECONDS;
  return Math.min(
    SESSION_MAX_TTL_SECONDS,
    Math.max(SESSION_MIN_TTL_SECONDS, Math.floor(value))
  );
}

export async function createSessionToken(
  username: string,
  password: string,
  sessionSecret?: string,
  ttlSeconds = SESSION_DEFAULT_TTL_SECONDS,
  nowMs = Date.now()
): Promise<string | null> {
  if (!username || !password) return null;
  const issuedAt = Math.floor(nowMs / 1000);
  const claims: SessionClaims = {
    v: SESSION_VERSION,
    sub: username,
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
  };
  const payload = encodeBase64Url(JSON.stringify(claims));
  const signature = await signPayload(payload, username, password, sessionSecret);
  return signature ? `${payload}.${signature}` : null;
}

export async function verifySessionToken(
  token: string,
  username: string,
  password: string,
  sessionSecret?: string,
  nowMs = Date.now()
): Promise<boolean> {
  if (!token || !username || !password) return false;
  const separator = token.indexOf(".");
  if (separator <= 0 || separator !== token.lastIndexOf(".")) return false;
  const payload = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(signature)) return false;

  const expected = await signPayload(payload, username, password, sessionSecret);
  if (!expected || !timingSafeEqual(signature, expected)) return false;

  const payloadBytes = decodeBase64Url(payload);
  if (!payloadBytes) return false;
  let claims: Partial<SessionClaims>;
  try {
    claims = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as Partial<SessionClaims>;
  } catch {
    return false;
  }
  if (
    claims.v !== SESSION_VERSION ||
    claims.sub !== username ||
    typeof claims.iat !== "number" ||
    !Number.isFinite(claims.iat) ||
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp)
  ) {
    return false;
  }
  const nowSeconds = Math.floor(nowMs / 1000);
  return claims.iat <= nowSeconds + 60 && claims.exp > nowSeconds;
}

export function readSessionToken(request: Request): string | null {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE_NAME) continue;
    const value = part.slice(separator + 1).trim();
    return value || null;
  }
  return null;
}

export async function verifySessionCookie(
  request: Request,
  username: string,
  password: string,
  sessionSecret?: string
): Promise<boolean> {
  const token = readSessionToken(request);
  if (!token) return false;
  return verifySessionToken(token, username, password, sessionSecret);
}

/**
 * 网页端使用 HttpOnly 会话 cookie；WebDAV 客户端和兼容 Open API 继续使用 Basic。
 */
export async function verifyRequestAuth(
  request: Request,
  username: string,
  password: string,
  sessionSecret?: string
): Promise<boolean> {
  if (verifyBasicAuth(request, username, password)) return true;
  return verifySessionCookie(request, username, password, sessionSecret);
}

function secureCookieSuffix(request: Request) {
  return new URL(request.url).protocol === "https:" ? "; Secure" : "";
}

export function sessionCookieHeader(
  request: Request,
  token: string,
  ttlSeconds: number
) {
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; Max-Age=${ttlSeconds}; HttpOnly; SameSite=Strict${secureCookieSuffix(request)}`;
}

export function clearSessionCookieHeader(request: Request) {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secureCookieSuffix(request)}`;
}
