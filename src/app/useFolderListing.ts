import { useCallback, useEffect, useRef, useState } from "react";

import { NotifyFn } from "./notify";
import { Route } from "./route";
import { fetchPath, searchFiles } from "./transfer";
import { useAuth } from "./auth";
import { FileItem } from "./types";
import { errorMessage } from "./utils";
import { strings } from "./strings";
import type { SearchScope } from "../PathBar";

// 目录列表 / 全盘搜索的加载模型：防抖后的关键词、静默刷新、
// 触底自动加载（IntersectionObserver + scroll 捕获兜底）都在这里收口。
export function useFolderListing(options: {
  route: Route;
  cwd: string;
  debouncedSearch: string;
  searchScope: SearchScope;
  onNotify: NotifyFn;
  /** 目录加载成功后回报条目数（用于父目录卡片计数缓存） */
  onListingLoaded: (path: string, count: number) => void;
  /** listingKey 变化导致数据刷新时清空选中 */
  onListingChanged: () => void;
}) {
  const {
    route,
    cwd,
    debouncedSearch,
    searchScope,
    onNotify,
    onListingLoaded,
    onListingChanged,
  } = options;
  const { username } = useAuth();

  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchCursor, setSearchCursor] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);
  const loadedListingKey = useRef<string | null>(null);
  const listingSeqRef = useRef(0);
  const loadMoreSeqRef = useRef(0);
  const listingFetchingRef = useRef(false);
  const loadingMoreRef = useRef(false);

  const isGlobalSearch = Boolean(debouncedSearch) && searchScope === "global";
  // 本地搜索只过滤已经加载的列表；只有全盘搜索的词才属于列表请求参数。
  // 这样输入本地搜索词不会让 loadListing 身份变化、再次 PROPFIND。
  const globalSearchQuery = isGlobalSearch ? debouncedSearch : "";
  const listingKey =
    route.kind === "folder"
      ? isGlobalSearch
        ? `folder:${cwd}||search:${globalSearchQuery}`
        : `folder:${cwd}`
      : route.kind;

  const loadListing = useCallback(async () => {
    const seq = ++listingSeqRef.current;
    // 新列表请求让旧的列表请求和“加载更多”全部失效。
    loadMoreSeqRef.current += 1;
    loadingMoreRef.current = false;
    setLoadingMore(false);
    listingFetchingRef.current = true;

    if (route.kind !== "folder") {
      listingFetchingRef.current = false;
      setFiles([]);
      setSearchHasMore(false);
      setSearchCursor(undefined);
      setLoading(false);
      loadedListingKey.current = listingKey;
      return;
    }
    if (username === null) {
      listingFetchingRef.current = false;
      setFiles([]);
      setSearchHasMore(false);
      setSearchCursor(undefined);
      setLoading(false);
      return;
    }

    const silent = loadedListingKey.current === listingKey;
    if (!silent) setLoading(true);
    try {
      if (isGlobalSearch) {
        const result = await searchFiles(globalSearchQuery);
        if (seq !== listingSeqRef.current) return;
        setFiles(result.items);
        setSearchHasMore(result.hasMore);
        setSearchCursor(result.nextCursor);
      } else {
        const items = await fetchPath(cwd);
        if (seq !== listingSeqRef.current) return;
        setFiles(items);
        onListingLoaded(cwd.replace(/\/$/, ""), items.length);
        setSearchHasMore(false);
        setSearchCursor(undefined);
      }
      const listingChanged = loadedListingKey.current !== listingKey;
      loadedListingKey.current = listingKey;
      if (listingChanged) onListingChanged();
    } catch (error) {
      if (seq !== listingSeqRef.current) return;
      const alreadyLoaded = loadedListingKey.current === listingKey;
      loadedListingKey.current = listingKey;
      if (!alreadyLoaded) setFiles([]);
      onNotify(errorMessage(error), "error", {
        duration: 8000,
        action: { label: strings.retry, onClick: () => loadListing() },
      });
    } finally {
      if (seq === listingSeqRef.current) {
        listingFetchingRef.current = false;
        setLoading(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    cwd,
    globalSearchQuery,
    isGlobalSearch,
    listingKey,
    onListingChanged,
    onListingLoaded,
    onNotify,
    route.kind,
    username,
  ]);

  useEffect(() => {
    loadListing();
  }, [loadListing]);

  const loadMore = useCallback(async () => {
    if (
      !isGlobalSearch ||
      !globalSearchQuery ||
      !searchCursor ||
      loadingMoreRef.current ||
      listingFetchingRef.current ||
      loadedListingKey.current !== listingKey
    ) {
      return;
    }
    const listingSeq = listingSeqRef.current;
    const seq = ++loadMoreSeqRef.current;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const result = await searchFiles(globalSearchQuery, searchCursor);
      if (
        seq !== loadMoreSeqRef.current ||
        listingSeq !== listingSeqRef.current
      ) {
        return;
      }
      setFiles((prev) => [...prev, ...result.items]);
      setSearchHasMore(result.hasMore);
      setSearchCursor(result.nextCursor);
    } catch (error) {
      if (
        seq !== loadMoreSeqRef.current ||
        listingSeq !== listingSeqRef.current
      ) {
        return;
      }
      onNotify(errorMessage(error), "error");
    } finally {
      if (
        seq === loadMoreSeqRef.current &&
        listingSeq === listingSeqRef.current
      ) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [
    globalSearchQuery,
    isGlobalSearch,
    listingKey,
    onNotify,
    searchCursor,
  ]);

  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  // 全盘搜索触底自动加载：IO 为主，scroll 捕获阶段兜底（部分嵌入环境 IO 不发回调）
  useEffect(() => {
    if (!searchHasMore) return;
    const node = loadMoreSentinelRef.current;
    if (!node) return;

    const maybeLoad = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top < window.innerHeight + 200 && rect.bottom > -200) {
        loadMore();
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: "200px" }
    );
    observer.observe(node);

    let lastCheck = 0;
    const onScroll = () => {
      // rAF 在部分嵌入环境会被暂停，直接用时间戳节流
      const now = Date.now();
      if (now - lastCheck < 150) return;
      lastCheck = now;
      maybeLoad();
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    const initial = window.setTimeout(maybeLoad, 0);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.clearTimeout(initial);
    };
  }, [loadMore, searchHasMore]);

  const listingPending =
    loading || (route.kind === "folder" && loadedListingKey.current !== listingKey);

  return {
    files,
    setFiles,
    listingKey,
    listingPending,
    isGlobalSearch,
    loadListing,
    loadMore,
    loadingMore,
    loadMoreSentinelRef,
    searchHasMore,
  };
}
