import { verifyBasicAuth } from "./_api";
import {
  clearSessionCookieHeader,
  createSessionToken,
  parseSessionTtlSeconds,
  sessionCookieHeader,
  verifySessionCookie,
} from "./_session";

interface SessionEnv {
  WEBDAV_USERNAME: string;
  WEBDAV_PASSWORD: string;
  SESSION_SECRET?: string;
  SESSION_TTL_SECONDS?: string;
}

function sessionJson(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

/** GET /api/session：用 HttpOnly cookie 恢复网页登录态。 */
export const onRequestGet: PagesFunction<SessionEnv> = async ({
  request,
  env,
}) => {
  if (
    !(await verifySessionCookie(
      request,
      env.WEBDAV_USERNAME,
      env.WEBDAV_PASSWORD,
      env.SESSION_SECRET
    ))
  ) {
    return sessionJson({ error: "Unauthorized" }, 401);
  }
  return sessionJson({ username: env.WEBDAV_USERNAME });
};

/**
 * POST /api/session：校验 Basic 凭据后下发签名会话 cookie。
 * 凭据只在请求头中使用，不写入 cookie，也不保存到浏览器存储。
 */
export const onRequestPost: PagesFunction<SessionEnv> = async ({
  request,
  env,
}) => {
  if (!verifyBasicAuth(request, env.WEBDAV_USERNAME, env.WEBDAV_PASSWORD)) {
    return sessionJson({ error: "Unauthorized" }, 401);
  }
  const ttl = parseSessionTtlSeconds(env.SESSION_TTL_SECONDS);
  const token = await createSessionToken(
    env.WEBDAV_USERNAME,
    env.WEBDAV_PASSWORD,
    env.SESSION_SECRET,
    ttl
  );
  if (!token) {
    return sessionJson({ error: "Session signing is not configured" }, 500);
  }
  return sessionJson(
    { username: env.WEBDAV_USERNAME },
    200,
    { "Set-Cookie": sessionCookieHeader(request, token, ttl) }
  );
};

/** DELETE /api/session：清除会话 cookie（退出登录）。 */
export const onRequestDelete: PagesFunction<SessionEnv> = async ({
  request,
}) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "Set-Cookie": clearSessionCookieHeader(request),
    },
  });
};
