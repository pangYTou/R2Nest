import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi, type Mock } from "vitest";

import { translate } from "../strings";
import { copyPaste } from "../transfer";
import { useFileOperations, type FileOperationsDeps } from "../useFileOperations";
import { FileItem } from "../types";

vi.mock("../transfer", () => ({
  collectFilesFromDataTransfer: vi.fn(),
  copyPaste: vi.fn(),
  fetchPath: vi.fn(),
}));

vi.mock("../trash", () => ({
  moveToTrash: vi.fn(),
  restoreTrash: vi.fn(),
}));

const mockCopyPaste = copyPaste as unknown as Mock;

const file: FileItem = {
  key: "a.txt",
  name: "a.txt",
  isDir: false,
  size: 1,
  uploaded: "2026-01-01T00:00:00.000Z",
  contentType: "text/plain",
};

function makeDeps(overrides: Partial<FileOperationsDeps> = {}) {
  const deps: FileOperationsDeps = {
    folderActive: true,
    cwd: "",
    clipboard: null,
    renameTarget: file,
    confirmDelete: null,
    moveTarget: null,
    onNotify: vi.fn(),
    loadListing: vi.fn().mockResolvedValue(undefined),
    clearClipboard: vi.fn(),
    setSelectedKeys: vi.fn(),
    setFocusedKey: vi.fn(),
    setPreviewFile: vi.fn(),
    setMoveTarget: vi.fn(),
    setConfirmDelete: vi.fn(),
    setRenameTarget: vi.fn(),
    enqueueToDir: vi.fn(),
    ...overrides,
  };
  return deps;
}

beforeEach(() => {
  mockCopyPaste.mockReset();
});

describe("useFileOperations rename", () => {
  test("重命名成功后列表刷新失败不误报为失败、也不提供重试", async () => {
    mockCopyPaste.mockResolvedValue(undefined);
    const loadListing = vi.fn().mockRejectedValue(new Error("refresh-fail"));
    const deps = makeDeps({ loadListing });
    const { result } = renderHook(() => useFileOperations(deps));

    await act(async () => {
      await result.current.handleRenameSubmit("b.txt");
    });

    expect(mockCopyPaste).toHaveBeenCalledWith("a.txt", "b.txt", true);
    expect(loadListing).toHaveBeenCalledTimes(1);
    expect(deps.onNotify).toHaveBeenCalledTimes(1);
    expect(deps.onNotify).toHaveBeenCalledWith(translate("renameDone"), "success");
    expect(deps.setRenameTarget).toHaveBeenCalledWith(null);
  });

  test("412 目标已存在时，即使列表刷新失败也返回冲突文案", async () => {
    const conflict = Object.assign(new Error("目标已存在"), {
      code: "NAME_EXISTS",
    });
    mockCopyPaste.mockRejectedValue(conflict);
    const loadListing = vi.fn().mockRejectedValue(new Error("refresh-fail"));
    const deps = makeDeps({ loadListing });
    const { result } = renderHook(() => useFileOperations(deps));

    let returned: string | void = undefined;
    await act(async () => {
      returned = await result.current.handleRenameSubmit("b.txt");
    });

    expect(returned).toBe("目标已存在");
    expect(deps.onNotify).not.toHaveBeenCalled();
    expect(deps.setRenameTarget).not.toHaveBeenCalled();
  });
});
