// 文件夹子项计数的会话缓存与失效广播。
// 计数由 /api/counts 批量获取；目录列表刷新后重新校验。上传 / 删除 / 移动 /
// 授权恢复等操作会让部分目录的旧计数失效，操作成功后通过 invalidateFolderCounts
// 清掉对应缓存并通知已挂载的 useFolderCounts 重新请求。
export const FOLDER_COUNT_CACHE_KEY = "flaredrive.folderCounts";

export type FolderCountInvalidationListener = (
  keys: Set<string> | null
) => void;

const listeners = new Set<FolderCountInvalidationListener>();
let scheduled = false;
let pendingAll = false;
let pendingKeys: Set<string> | null = null;

/** 目录列表缓存键：统一去掉结尾斜杠，根目录为 ""。 */
export function folderCountKey(path: string): string {
  return path.replace(/\/+$/, "");
}

/** 父目录的缓存键；根目录下的条目返回 ""。 */
export function parentFolderCountKey(key: string): string {
  const trimmed = folderCountKey(key);
  const slash = trimmed.lastIndexOf("/");
  return slash < 0 ? "" : trimmed.slice(0, slash);
}

export function loadFolderCountCache(): Record<string, number> {
  try {
    return JSON.parse(
      sessionStorage.getItem(FOLDER_COUNT_CACHE_KEY) || "{}"
    ) as Record<string, number>;
  } catch {
    return {};
  }
}

export function saveFolderCountCache(counts: Record<string, number>): void {
  try {
    if (Object.keys(counts).length === 0) {
      sessionStorage.removeItem(FOLDER_COUNT_CACHE_KEY);
    } else {
      sessionStorage.setItem(FOLDER_COUNT_CACHE_KEY, JSON.stringify(counts));
    }
  } catch {
    // 忽略持久化失败
  }
}

export function subscribeFolderCountInvalidation(
  listener: FolderCountInvalidationListener
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    const all = pendingAll;
    const keys = pendingKeys;
    pendingAll = false;
    pendingKeys = null;
    for (const listener of listeners) {
      try {
        listener(all ? null : keys ? new Set(keys) : new Set());
      } catch {
        // 一个订阅者失败不影响其他订阅者
      }
    }
  });
}

/**
 * 让指定目录（缺省为全部目录）的计数缓存失效，并通知当前挂载的计数 hook 重新拉取。
 * 传入 keys 时会立即从 sessionStorage 缓存中删除这些条目；不传则整份清空。
 */
export function invalidateFolderCounts(keys?: Iterable<string>): void {
  if (keys === undefined) {
    try {
      sessionStorage.removeItem(FOLDER_COUNT_CACHE_KEY);
    } catch {
      // ignore
    }
    pendingAll = true;
    pendingKeys = null;
  } else {
    const normalized = new Set(Array.from(keys, folderCountKey));
    if (normalized.size > 0) {
      const cached = loadFolderCountCache();
      let changed = false;
      for (const key of normalized) {
        if (Object.prototype.hasOwnProperty.call(cached, key)) {
          delete cached[key];
          changed = true;
        }
      }
      if (changed) saveFolderCountCache(cached);
      if (!pendingAll) {
        pendingKeys ??= new Set();
        for (const key of normalized) pendingKeys.add(key);
      }
    }
  }
  notify();
}

/** 仅测试用：清空订阅者与待广播状态。 */
export function __resetFolderCountInvalidationForTests(): void {
  listeners.clear();
  pendingAll = false;
  pendingKeys = null;
  scheduled = false;
}
