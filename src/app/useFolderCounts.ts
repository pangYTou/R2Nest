import { useEffect, useRef, useState } from "react";

import {
  loadFolderCountCache,
  saveFolderCountCache,
  subscribeFolderCountInvalidation,
} from "./folderCounts";
import { fetchFolderCounts } from "./transfer";
import { FileItem } from "./types";

const FOLDER_COUNT_FILL_MAX = 50;

// 可见文件夹的子项计数。sessionStorage 里的值只用于首屏占位，每次目录列表更新
// 都重新请求 /api/counts（stale-while-revalidate）：上传/移动/删除或其他端的
// 改动之后，旧计数（尤其是空目录时缓存的 0）不会一直贴在卡片上。
export function useFolderCounts(options: {
  active: boolean;
  visibleFiles: FileItem[];
}) {
  const { active, visibleFiles } = options;
  const [folderCounts, setFolderCounts] = useState<Record<string, number>>(
    loadFolderCountCache
  );
  // 缓存失效后递增，触发一次重新拉取。
  const [refreshNonce, setRefreshNonce] = useState(0);
  // 每个 key 最近一次被采用的请求序号：先发出的旧请求晚到时不能覆盖新结果，
  // 但它仍然可以补齐其它 key（请求切换时不再整体作废旧请求）。
  const requestSeqRef = useRef(0);
  const appliedSeqRef = useRef<Map<string, number>>(new Map());
  // 缓存失效时记下当时的请求序号：失效前发出的请求不再被采用，
  // 即使它晚于失效通知才返回。
  const allFloorSeqRef = useRef(0);
  const keyFloorSeqRef = useRef<Map<string, number>>(new Map());
  const mountedRef = useRef(true);

  // 所有计数变化都写回缓存，包括目录列表加载后由 onListingLoaded 写入的条目数。
  useEffect(() => {
    saveFolderCountCache(folderCounts);
  }, [folderCounts]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(
    () =>
      subscribeFolderCountInvalidation((keys) => {
        const floor = requestSeqRef.current;
        if (keys === null) {
          allFloorSeqRef.current = floor;
        } else {
          for (const key of keys) keyFloorSeqRef.current.set(key, floor);
        }
        setFolderCounts((prev) => {
          if (keys === null) {
            return Object.keys(prev).length ? {} : prev;
          }
          const next = { ...prev };
          let changed = false;
          for (const key of keys) {
            if (Object.prototype.hasOwnProperty.call(next, key)) {
              delete next[key];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
        setRefreshNonce((nonce) => nonce + 1);
      }),
    []
  );

  useEffect(() => {
    if (!active) return;
    const targets = Array.from(
      new Set(
        visibleFiles
          .filter((file) => file.isDir)
          .map((file) => file.key)
      )
    );
    if (!targets.length) return;

    const seq = ++requestSeqRef.current;
    // 列表切换时不要作废已经发出的那一批结果（它仍然属于这些目录），
    // 但当前批返回后不再继续为旧列表补后续批次。
    let stopAfterBatch = false;

    const run = async () => {
      for (
        let start = 0;
        start < targets.length;
        start += FOLDER_COUNT_FILL_MAX
      ) {
        if (stopAfterBatch) return;
        const batch = targets.slice(start, start + FOLDER_COUNT_FILL_MAX);
        let counts: Record<string, number>;
        try {
          counts = await fetchFolderCounts(batch);
        } catch {
          // 错误响应不阻塞其它批次；下次目录刷新会再校验。
          continue;
        }
        const entries = Object.entries(counts);
        if (entries.length > 0 && mountedRef.current) {
          setFolderCounts((prev) => {
            let next = prev;
            let changed = false;
            for (const [key, count] of entries) {
              if (typeof count !== "number" || !Number.isFinite(count)) continue;
              // 已失效（或已经采用过更新请求）的 key，旧请求晚到时不覆盖。
              const floor = Math.max(
                allFloorSeqRef.current,
                keyFloorSeqRef.current.get(key) ?? 0
              );
              if (seq <= floor) continue;
              const applied = appliedSeqRef.current.get(key) ?? 0;
              if (seq < applied) continue;
              appliedSeqRef.current.set(key, seq);
              if (next[key] !== count) {
                if (!changed) {
                  next = { ...prev };
                  changed = true;
                }
                next[key] = count;
              }
            }
            return changed ? next : prev;
          });
        }
        if (stopAfterBatch) return;
      }
    };
    void run();
    return () => {
      stopAfterBatch = true;
    };
  }, [active, visibleFiles, refreshNonce]);

  return { folderCounts, setFolderCounts };
}
