import { storageContext } from "../_storage";
import {
  isInternalKey,
  jsonResponse,
  normalizeDirKey,
  textResponse,
} from "./_api";
import { verifyRequestAuth } from "./_session";

interface CountsEnv {
  BUCKET: R2Bucket;
  WEBDAV_USERNAME: string;
  WEBDAV_PASSWORD: string;
  SESSION_SECRET?: string;
}

const MAX_COUNT_PATHS = 100;

// 统计目录的直接子项数：objects（含目录标记）+ delimitedPrefixes（虚拟目录），
// 与 PROPFIND Depth-1 的子项语义一致（不含目录自身），内部前缀排除。
//
// R2/S3 在列出目录时，同一子目录可能同时出现为：
//   - objects 里的目录标记（key 以 "/" 结尾，如 docs/sub/）
//   - delimitedPrefixes 里的分隔前缀（如 docs/sub/）
// 两者指同一个子项，必须按子项名去重，否则有 marker 的目录会被算两次。
async function countDirectChildren(
  bucket: R2Bucket,
  key: string
): Promise<number> {
  const prefix = `${key}/`;
  const children = new Set<string>();
  let cursor: string | undefined;
  do {
    const listing = await bucket.list({
      prefix,
      delimiter: "/",
      cursor,
    });
    for (const object of listing.objects) {
      if (isInternalKey(object.key)) continue;
      if (!object.key.startsWith(prefix)) continue;
      const rest = object.key.slice(prefix.length);
      // 目录自身的 marker（key 恰好是 prefix）不是子项。
      if (!rest) continue;
      const slash = rest.indexOf("/");
      const child = slash === -1 ? rest : rest.slice(0, slash);
      if (!child) continue;
      // 子项本身是内部前缀（如 docs/_$flaredrive$/）时排除。
      if (slash !== -1 && isInternalKey(`${prefix}${child}/`)) continue;
      children.add(child);
    }
    for (const delimited of listing.delimitedPrefixes) {
      if (isInternalKey(delimited)) continue;
      const rest = delimited.startsWith(prefix)
        ? delimited.slice(prefix.length)
        : delimited;
      const child = rest.replace(/\/+$/, "");
      if (child) children.add(child);
    }
    if (!listing.truncated) break;
    cursor = listing.cursor;
  } while (true);
  return children.size;
}

/**
 * POST /api/counts  { paths: string[] }
 * 批量统计文件夹直接子项数，替代前端逐目录 PROPFIND 的 N+1 计数。
 * 单个路径失败不进结果（前端保留占位文案）。
 */
export const onRequestPost: PagesFunction<CountsEnv> = async (context) => {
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

  let body: { paths?: unknown };
  try {
    body = await request.json();
  } catch {
    return textResponse("Bad Request", 400);
  }
  const rawPaths = Array.isArray(body.paths) ? body.paths : [];
  const paths = rawPaths.map(String).slice(0, MAX_COUNT_PATHS);

  const counts: Record<string, number> = {};
  await Promise.all(
    paths.map(async (raw) => {
      const key = normalizeDirKey(raw);
      if (key instanceof Response) return;
      try {
        counts[key] = await countDirectChildren(env.BUCKET, key);
      } catch {
        // 单个目录统计失败静默跳过
      }
    })
  );
  return jsonResponse({ counts });
};
