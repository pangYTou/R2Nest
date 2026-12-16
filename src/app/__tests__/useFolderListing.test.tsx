import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";

import { fetchPath, searchFiles } from "../transfer";
import { FileItem } from "../types";
import { useFolderListing } from "../useFolderListing";

vi.mock("../auth", () => ({
  useAuth: () => ({ username: "alice" }),
}));

vi.mock("../transfer", () => ({
  fetchPath: vi.fn(),
  searchFiles: vi.fn(),
}));

const mockFetchPath = fetchPath as unknown as Mock;
const mockSearch = searchFiles as unknown as Mock;
const onNotify = vi.fn();
const onListingLoaded = vi.fn();
const onListingChanged = vi.fn();

const file: FileItem = {
  key: "a.txt",
  name: "a.txt",
  isDir: false,
  size: 1,
  uploaded: "2026-01-01T00:00:00.000Z",
  contentType: "text/plain",
};

type HookProps = {
  cwd: string;
  debouncedSearch: string;
  searchScope: "folder" | "global";
};

function renderListing(initialProps: HookProps) {
  return renderHook(
    ({ cwd, debouncedSearch, searchScope }: HookProps) =>
      useFolderListing({
        route: { kind: "folder", path: cwd },
        cwd,
        debouncedSearch,
        searchScope,
        onNotify,
        onListingLoaded,
        onListingChanged,
      }),
    { initialProps }
  );
}

beforeEach(() => {
  mockFetchPath.mockReset();
  mockSearch.mockReset();
  mockFetchPath.mockResolvedValue([file]);
  mockSearch.mockResolvedValue({ items: [], hasMore: false });
  onNotify.mockReset();
  onListingLoaded.mockReset();
  onListingChanged.mockReset();
});

describe("useFolderListing", () => {
  test("本地搜索只过滤已加载列表，不重新请求目录", async () => {
    const { result, rerender } = renderListing({
      cwd: "docs/",
      debouncedSearch: "",
      searchScope: "folder",
    });
    await waitFor(() => expect(result.current.files).toEqual([file]));
    expect(mockFetchPath).toHaveBeenCalledTimes(1);

    rerender({
      cwd: "docs/",
      debouncedSearch: "report",
      searchScope: "folder",
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockFetchPath).toHaveBeenCalledTimes(1);
    expect(mockSearch).not.toHaveBeenCalled();
  });

  test("切换目录后，旧目录的晚到响应不覆盖新目录", async () => {
    let resolveA!: (items: FileItem[]) => void;
    let resolveB!: (items: FileItem[]) => void;
    mockFetchPath
      .mockImplementationOnce(
        () => new Promise<FileItem[]>((resolve) => (resolveA = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<FileItem[]>((resolve) => (resolveB = resolve))
      );
    const fileB = { ...file, key: "b.txt", name: "b.txt" };
    const { result, rerender } = renderListing({
      cwd: "a/",
      debouncedSearch: "",
      searchScope: "folder",
    });
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledTimes(1));

    rerender({ cwd: "b/", debouncedSearch: "", searchScope: "folder" });
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveB([fileB]);
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.files).toEqual([fileB]));

    await act(async () => {
      resolveA([file]);
      await Promise.resolve();
    });
    expect(result.current.files).toEqual([fileB]);
  });
});
