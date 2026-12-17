import { storageContext } from "../_storage";
import { purgeExpiredShares } from "../_shareLifecycle";
import {
  isCollectionObject,
  isInternalKey,
  textResponse,
} from "./_api";
import { verifyRequestAuth } from "./_session";

interface SharesEnv {
  BUCKET: R2Bucket;
  WEBDAV_USERNAME: string;
  WEBDAV_PASSWORD: string;
  SESSION_SECRET?: string;
}

const SHARES_PREFIX = "_$flaredrive$/shares/";
/** 分享有效期上限：10 年（前端 src/app/share.ts 同步校验）。 */
const MAX_SHARE_TTL_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function basename(key: string) {
  return key.replace(/\/$/, "").split("/").pop() ?? "";
}

async function readShares(
  bucket: R2Bucket,
  request: Request
): Promise<Array<Record<string, unknown>>> {
  const shares: Array<Record<string, unknown>> = [];
  let cursor: string | undefined;

  do {
    const listing = await bucket.list({
      prefix: SHARES_PREFIX,
      cursor,
    });
    for (const object of listing.objects) {
      if (!object.key.endsWith(".json")) continue;
      const data = await bucket.get(object.key);
      if (data === null) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = (await data.json()) as Record<string, unknown>;
      } catch {
        // 单个损坏的分享元数据不应让整个列表 500，跳过即可。
        continue;
      }
      const token = object.key
        .slice(SHARES_PREFIX.length)
        .replace(/\.json$/, "");
      const extractCode = typeof parsed.extractCode === "string" ? parsed.extractCode : "";
      shares.push({
        token,
        key: parsed.key,
        name: parsed.name || basename(String(parsed.key || "")),
        expiresAt: parsed.expiresAt || null,
        createdAt: parsed.createdAt,
        url: `${new URL(request.url).origin}/share/${token}`,
        extractCode: extractCode || null,
        hasExtractCode: Boolean(extractCode),
        isDir: Boolean(parsed.isDir),
      });
    }
    if (!listing.truncated) break;
    cursor = listing.cursor;
  } while (true);

  return shares;
}

export const onRequestGet: PagesFunction<SharesEnv> = async (context) => {
  context = storageContext(context);
  const { request, env } = context;
  if (
    !(await verifyRequestAuth(
      request,
      env.WEBDAV_USERNAME,
      env.WEBDAV_PASSWORD,
      env.SESSION_SECRET
    ))
  ) {
    return textResponse("Unauthorized", 401);
  }
  await purgeExpiredShares(env.BUCKET);
  return new Response(JSON.stringify(await readShares(env.BUCKET, request)), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
};

export const onRequestPost: PagesFunction<SharesEnv> = async (context) => {
  context = storageContext(context);
  const { request, env } = context;
  if (
    !(await verifyRequestAuth(
      request,
      env.WEBDAV_USERNAME,
      env.WEBDAV_PASSWORD,
      env.SESSION_SECRET
    ))
  ) {
    return textResponse("Unauthorized", 401);
  }
  // 创建分享时也顺手清理旧记录，避免长期无人打开分享页时一直堆积。
  await purgeExpiredShares(env.BUCKET);

  let body: {
    key?: string;
    expiresInHours?: unknown;
    expiresAt?: unknown;
    extractCode?: string;
  };
  try {
    body = await request.json();
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  // 与 /api/archive 一致接受目录的尾斜杠写法（"文件夹/"）：去掉首尾斜杠后按规范键存储，
  // 文件键不受影响；内部前缀校验放在归一化之后（"_$flaredrive$/" → "_$flaredrive$" 仍被拒）。
  const key = String(body.key || "").trim().replace(/^\/+/, "").replace(/\/+$/, "");
  if (!key) return new Response("Bad Request", { status: 400 });
  if (isInternalKey(key)) return new Response("Bad Request", { status: 400 });

  const object = await env.BUCKET.head(key);
  // 目录判定与其他端点一致：contentType 或 resourcetype 任一标记都算目录
  let isDir = isCollectionObject(object);
  if (object === null) {
    // 目录可能没有标记对象（仅前缀），检查是否有子对象
    const children = await env.BUCKET.list({ prefix: `${key}/`, limit: 1 });
    if (children.objects.length === 0) {
      return new Response("File not found", { status: 404 });
    }
    isDir = true;
  }

  const token =
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  const now = Date.now();
  const hasHours = body.expiresInHours !== undefined && body.expiresInHours !== null;
  const hasExpiresAt = body.expiresAt !== undefined && body.expiresAt !== null;
  if (hasHours && hasExpiresAt) {
    return new Response("expiresInHours 与 expiresAt 只能二选一", { status: 400 });
  }

  let expiresAt: string | null = null;
  if (hasHours) {
    if (
      typeof body.expiresInHours !== "number" ||
      !Number.isFinite(body.expiresInHours) ||
      body.expiresInHours <= 0
    ) {
      return new Response("有效期必须大于 0", { status: 400 });
    }
    const ttlMs = body.expiresInHours * HOUR_MS;
    if (!Number.isFinite(ttlMs) || ttlMs > MAX_SHARE_TTL_MS) {
      return new Response("有效期不能超过 10 年", { status: 400 });
    }
    expiresAt = new Date(now + ttlMs).toISOString();
  } else if (hasExpiresAt) {
    if (typeof body.expiresAt !== "string") {
      return new Response("到期时间格式不正确", { status: 400 });
    }
    const timestamp = new Date(body.expiresAt).getTime();
    if (!Number.isFinite(timestamp)) {
      return new Response("到期时间格式不正确", { status: 400 });
    }
    if (timestamp <= now) {
      return new Response("到期时间必须晚于当前时间", { status: 400 });
    }
    if (timestamp - now > MAX_SHARE_TTL_MS) {
      return new Response("有效期不能超过 10 年", { status: 400 });
    }
    expiresAt = new Date(timestamp).toISOString();
  }

  const createdAt = new Date().toISOString();
  const name = basename(key);
  const extractCode = String(body.extractCode || "").trim();
  // 提取码仅允许 4–8 位数字；/share 端点有失败限流，避免被暴力猜想。
  if (extractCode && !/^[0-9]{4,8}$/.test(extractCode)) {
    return new Response("提取码需为 4–8 位数字", { status: 400 });
  }

  await env.BUCKET.put(
    `${SHARES_PREFIX}${token}.json`,
    JSON.stringify({
      key,
      name,
      isDir,
      expiresAt,
      createdAt,
      ...(extractCode ? { extractCode } : {}),
    }),
    { httpMetadata: { contentType: "application/json" } }
  );

  return new Response(
    JSON.stringify({
      token,
      key,
      name,
      expiresAt,
      createdAt,
      url: `${new URL(request.url).origin}/share/${token}`,
      extractCode: extractCode || null,
      hasExtractCode: Boolean(extractCode),
      isDir,
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
    }
  );
};

export const onRequestDelete: PagesFunction<SharesEnv> = async (context) => {
  context = storageContext(context);
  const { request, env } = context;
  if (
    !(await verifyRequestAuth(
      request,
      env.WEBDAV_USERNAME,
      env.WEBDAV_PASSWORD,
      env.SESSION_SECRET
    ))
  ) {
    return textResponse("Unauthorized", 401);
  }

  const token = new URL(request.url).searchParams.get("token");
  if (!token) return new Response("Bad Request", { status: 400 });
  await env.BUCKET.delete(`${SHARES_PREFIX}${token}.json`);
  return new Response(null, { status: 204 });
};
