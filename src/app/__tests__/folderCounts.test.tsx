import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";

import { fetchFolderCounts } from "../transfer";
import {
  __resetFolderCountInvalidationForTests,
  invalidateFolderCounts,
} from "../folderCounts";
import { FileItem } from "../types";
import { useFolderCounts } from "../useFolderCounts";

vi.mock("../transfer", () => ({
  fetchFolderCounts: vi.fn(),
}));

const mockCounts = fetchFolderCounts as unknown as Mock;
const CACHE_KEY = "flaredrive.folderCounts";

const folder = (key: string): FileItem => ({
  key,
  name: key,
  isDir: true,
  size: 0,
  uploaded: "2026-01-01T00:00:00.000Z",
  contentType: "application/x-directory",
});

function readCache() {
  return JSON.parse(sessionStorage.getItem(CACHE_KEY) || "{}") as Record<
    string,
    number
  >;
}

describe("useFolderCounts", () => {
  beforeEach(() => {
    sessionStorage.clear();
    __resetFolderCountInvalidationForTests();
    mockCounts.mockReset();
    mockCounts.mockResolvedValue({});
  });

  test("缓存只作占位：目录列表刷新后会重新校验并覆盖旧计数", async () => {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ test: 0 }));
    mockCounts.mockResolvedValue({ test: 7 });

    const { result, rerender } = renderHook(
      ({ visibleFiles }) => useFolderCounts({ active: true, visibleFiles }),
      { initialProps: { visibleFiles: [folder("test")] } }
    );

    // 首屏先用缓存占位，随后被服务端计数替换。
    expect(result.current.folderCounts.test).toBe(0);
    await waitFor(() => expect(result.current.folderCounts.test).toBe(7));
    expect(mockCounts).toHaveBeenCalledWith(["test"]);
    await waitFor(() => expect(readCache().test).toBe(7));

    // 重新进入同一目录（新的列表引用）时即使已有缓存也要再校验。
    mockCounts.mockResolvedValue({ test: 8 });
    rerender({ visibleFiles: [folder("test")] });
    await waitFor(() => expect(result.current.folderCounts.test).toBe(8));
    await waitFor(() => expect(readCache().test).toBe(8));
    expect(mockCounts).toHaveBeenCalledTimes(2);
  });

  test("setFolderCounts 写入的计数会持久化，供下次首屏占位", async () => {
    const { result } = renderHook(() =>
      useFolderCounts({ active: true, visibleFiles: [] })
    );

    act(() => {
      result.current.setFolderCounts((prev) => ({ ...prev, test: 3 }));
    });

    await waitFor(() => expect(readCache().test).toBe(3));
    expect(mockCounts).not.toHaveBeenCalled();
  });

  test("请求切换时旧请求的结果仍补齐它自己的目录，不被整体作废", async () => {
    let resolveA!: (value: Record<string, number>) => void;
    let resolveB!: (value: Record<string, number>) => void;
    mockCounts
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveA = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveB = resolve))
      );

    const { result, rerender } = renderHook(
      ({ visibleFiles }) => useFolderCounts({ active: true, visibleFiles }),
      { initialProps: { visibleFiles: [folder("a")] } }
    );
    expect(mockCounts).toHaveBeenCalledWith(["a"]);
    rerender({ visibleFiles: [folder("b")] });
    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2));
    expect(mockCounts).toHaveBeenLastCalledWith(["b"]);

    // 新目录先回来，旧目录后回来：旧结果仍应写入自己的 key。
    await act(async () => {
      resolveB({ b: 2 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.folderCounts.b).toBe(2));
    await act(async () => {
      resolveA({ a: 1 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.folderCounts.a).toBe(1));
    expect(result.current.folderCounts.b).toBe(2);
  });

  test("同一目录的旧请求晚到时不覆盖较新的结果", async () => {
    let resolveFirst!: (value: Record<string, number>) => void;
    let resolveSecond!: (value: Record<string, number>) => void;
    mockCounts
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveFirst = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveSecond = resolve))
      );

    const { result, rerender } = renderHook(
      ({ visibleFiles }) => useFolderCounts({ active: true, visibleFiles }),
      { initialProps: { visibleFiles: [folder("a")] } }
    );
    rerender({ visibleFiles: [folder("a")] });
    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveSecond({ a: 8 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.folderCounts.a).toBe(8));
    await act(async () => {
      resolveFirst({ a: 7 });
      await Promise.resolve();
    });
    expect(result.current.folderCounts.a).toBe(8);
  });

  test("文件夹计数缓存失效后删除对应条目并重新拉取", async () => {
    mockCounts.mockResolvedValueOnce({ test: 7 }).mockResolvedValueOnce({ test: 9 });
    const visibleFiles = [folder("test")];
    const { result } = renderHook(() =>
      useFolderCounts({ active: true, visibleFiles })
    );
    await waitFor(() => expect(result.current.folderCounts.test).toBe(7));
    await waitFor(() => expect(readCache().test).toBe(7));

    act(() => {
      invalidateFolderCounts(["test"]);
    });
    // 持久缓存立即移除；随后 hook 清掉内存条目并重新请求。
    expect(sessionStorage.getItem(CACHE_KEY)).toBeNull();

    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.folderCounts.test).toBe(9));
    await waitFor(() => expect(readCache().test).toBe(9));
  });

  test("缓存失效前发出的请求晚到时不会回填已失效的计数", async () => {
    let resolveOld!: (value: Record<string, number>) => void;
    let resolveNew!: (value: Record<string, number>) => void;
    mockCounts
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveOld = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<Record<string, number>>((resolve) => (resolveNew = resolve))
      );
    const visibleFiles = [folder("test")];
    const { result } = renderHook(() =>
      useFolderCounts({ active: true, visibleFiles })
    );
    expect(mockCounts).toHaveBeenCalledTimes(1);

    act(() => {
      invalidateFolderCounts(["test"]);
    });
    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveNew({ test: 9 });
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.folderCounts.test).toBe(9));
    await act(async () => {
      resolveOld({ test: 5 });
      await Promise.resolve();
    });
    expect(result.current.folderCounts.test).toBe(9);
  });

  test("非文件夹视图或没有文件夹时不请求计数", async () => {
    const { rerender } = renderHook(
      ({ active, visibleFiles }) =>
        useFolderCounts({ active, visibleFiles }),
      {
        initialProps: {
          active: true,
          visibleFiles: [] as FileItem[],
        },
      }
    );

    rerender({ active: false, visibleFiles: [folder("test")] });
    expect(mockCounts).not.toHaveBeenCalled();
  });

  test("超过首批上限的文件夹会继续分批补齐计数", async () => {
    const files = Array.from({ length: 60 }, (_, index) =>
      folder(`folder-${index}`)
    );
    mockCounts.mockImplementation(async (keys: string[]) =>
      Object.fromEntries(keys.map((key) => [key, 1]))
    );

    const { result } = renderHook(() =>
      useFolderCounts({ active: true, visibleFiles: files })
    );

    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2));
    expect(mockCounts.mock.calls[0][0]).toHaveLength(50);
    expect(mockCounts.mock.calls[1][0]).toHaveLength(10);
    await waitFor(() =>
      expect(result.current.folderCounts["folder-59"]).toBe(1)
    );
  });
});
