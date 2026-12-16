// 分享记录以文件 key 为锚点；文件被移动/删除后必须同步维护记录，否则旧链接
// 会在同名文件重新出现时暴露新内容，或改名后直接失效。
const SHARES_PREFIX = "_$flaredrive$/shares/";

type ShareRecord = Record<string, unknown> & { key?: unknown };

function normalizeKey(key: string) {
  return String(key).replace(/^\/+/, "").replace(/\/+$/, "");
}

function basename(key: string) {
  return key.split("/").pop() ?? "";
}

async function listShareObjects(bucket: R2Bucket) {
  const objects: R2Object[] = [];
  let cursor: string | undefined;
  do {
    const listing = await bucket.list({ prefix: SHARES_PREFIX, cursor });
    for (const object of listing.objects) {
      if (object.key.endsWith(".json")) objects.push(object);
    }
    if (!listing.truncated) break;
    cursor = listing.cursor;
  } while (true);
  return objects;
}

async function readShare(
  bucket: R2Bucket,
  objectKey: string
): Promise<ShareRecord | null> {
  const object = await bucket.get(objectKey);
  if (object === null) return null;
  try {
    const parsed = (await object.json()) as ShareRecord;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 清理已过期的分享元数据（只删 share 记录，不碰它指向的文件）。
 * Pages Functions 没有定时触发器，因此由调用方在分享列表/创建分享时惰性触发。
 * 损坏或无法解析的记录保持原样，等待手动处理。
 */
export async function purgeExpiredShares(
  bucket: R2Bucket,
  now: number = Date.now()
): Promise<number> {
  let removed = 0;
  for (const object of await listShareObjects(bucket)) {
    const share = await readShare(bucket, object.key);
    if (!share || typeof share.expiresAt !== "string") continue;
    const expiresAt = Date.parse(share.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt > now) continue;
    await bucket.delete(object.key);
    removed += 1;
  }
  return removed;
}

/** 文件（或目录及其后代）被删除时撤销对应分享，避免同名文件复用旧链接。 */
export async function removeSharesForDeletedKeys(
  bucket: R2Bucket,
  keys: string[]
) {
  const targets = keys.map(normalizeKey).filter(Boolean);
  if (targets.length === 0) return;
  for (const object of await listShareObjects(bucket)) {
    const share = await readShare(bucket, object.key);
    if (!share || typeof share.key !== "string") continue;
    const key = normalizeKey(share.key);
    if (!key) continue;
    if (targets.some((target) => key === target || key.startsWith(`${target}/`))) {
      await bucket.delete(object.key);
    }
  }
}

/** 重命名/移动后让分享记录跟着对象走；目录内的子分享一并迁移。 */
export async function moveSharesForPath(
  bucket: R2Bucket,
  source: string,
  destination: string
) {
  const from = normalizeKey(source);
  const to = normalizeKey(destination);
  if (!from || !to || from === to) return;
  for (const object of await listShareObjects(bucket)) {
    const share = await readShare(bucket, object.key);
    if (!share || typeof share.key !== "string") continue;
    const key = normalizeKey(share.key);
    if (!key) continue;
    let nextKey: string | null = null;
    if (key === from) {
      nextKey = to;
    } else if (key.startsWith(`${from}/`)) {
      nextKey = `${to}${key.slice(from.length)}`;
    }
    if (nextKey === null) continue;
    await bucket.put(
      object.key,
      JSON.stringify({ ...share, key: nextKey, name: basename(nextKey) }),
      { httpMetadata: { contentType: "application/json" } }
    );
  }
}
