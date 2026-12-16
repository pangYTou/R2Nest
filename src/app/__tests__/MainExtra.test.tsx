import { vi, type Mock } from "vitest";
/**
 * Main.tsx 集成分支补充：搜索「加载更多」（IO/滚动/防重复/错误）、面包屑 goUp、
 * 上下文菜单动作、删除-撤销/重试闭环、多选工具栏、空目录上传入口、
 * 最近文件入口、拖拽入文件夹（内部移动 / 外部文件）、上传完成刷新列表。
 */
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import Main from "../../Main";
import { ClipboardProvider } from "../clipboard";
import { useAuth } from "../auth";
import {
  collectFilesFromDataTransfer,
  copyPaste,
  createFolder,
  downloadFolderArchive,
  downloadSelectionArchive,
  downloadFile,
  fetchFolderCounts,
  fetchPath,
  openFile,
  searchFiles,
} from "../transfer";
import { moveToTrash, restoreTrash } from "../trash";
import { strings, translate } from "../strings";
import type { TransferTask } from "../types";

type ShareDialogProbeProps = {
  open: boolean;
  file: { key: string; name: string } | null;
  onClose: () => void;
  onExited?: () => void;
};
const shareDialogProps = vi.hoisted(() => ({
  current: null as ShareDialogProbeProps | null,
}));
const getShareDialogProps = () => shareDialogProps.current;

vi.mock("../auth", () => ({
  useAuth: vi.fn(),
  authFetch: vi.fn(),
}));

let mockQueueTasks: TransferTask[] = [];
const mockEnqueue = vi.fn();
vi.mock("../transferQueue", () => ({
  useTransferQueue: () => mockQueueTasks,
  useUploadEnqueue: () => mockEnqueue,
}));

vi.mock("../transfer", () => ({
  collectFilesFromDataTransfer: vi.fn(),
  copyPaste: vi.fn(),
  createFolder: vi.fn(),
  downloadFolderArchive: vi.fn(),
  downloadSelectionArchive: vi.fn(),
  downloadFile: vi.fn(),
  fetchFolderCounts: vi.fn().mockResolvedValue({}),
  fetchPath: vi.fn(),
  openFile: vi.fn(),
  searchFiles: vi.fn(),
  selectDirectoryFiles: vi.fn(),
}));

vi.mock("../trash", () => ({
  moveToTrash: vi.fn(),
  restoreTrash: vi.fn(),
}));

vi.mock("../../PreviewDialog", () => ({ __esModule: true, default: () => null }));
vi.mock("../../ShareDialog", () => ({
  __esModule: true,
  default: (props: ShareDialogProbeProps) => {
    shareDialogProps.current = props;
    return null;
  },
}));
vi.mock("../../TrashView", () => ({ __esModule: true, default: () => <div>trash-stub</div> }));
vi.mock("../../SharesView", () => ({ __esModule: true, default: () => <div>shares-stub</div> }));
vi.mock("../../SettingsView", () => ({ __esModule: true, default: () => <div>settings-stub</div> }));
vi.mock("../../MoveDialog", () => ({ __esModule: true, default: ({ open }: { open: boolean }) => (open ? <div>move-stub</div> : null) }));
vi.mock("../../AuthThumbnail", () => ({ __esModule: true, default: () => <span />, LazyThumbnail: () => <span /> }));
vi.mock("../../MimeIcon", () => ({ __esModule: true, default: () => <span /> }));

const mockUseAuth = useAuth as unknown as Mock;
const mockFetchPath = fetchPath as unknown as Mock;
const mockSearch = searchFiles as unknown as Mock;
const mockCopyPaste = copyPaste as unknown as Mock;
const mockCreateFolder = createFolder as unknown as Mock;
const mockMoveTrash = moveToTrash as unknown as Mock;
const mockRestore = restoreTrash as unknown as Mock;
const mockCollect = collectFilesFromDataTransfer as unknown as Mock;
const mockDownload = downloadFile as unknown as Mock;
const mockFolderArchive = downloadFolderArchive as unknown as Mock;
const mockArchive = downloadSelectionArchive as unknown as Mock;
const mockOpen = openFile as unknown as Mock;
const mockCounts = fetchFolderCounts as unknown as Mock;

const file = {
  key: "a.txt",
  name: "a.txt",
  isDir: false,
  size: 1,
  uploaded: "2026-01-01T00:00:00.000Z",
  contentType: "text/plain",
};
const file2 = { ...file, key: "b.txt", name: "b.txt" };
const folder = {
  key: "docs",
  name: "docs",
  isDir: true,
  size: 0,
  uploaded: "2026-01-02T00:00:00.000Z",
  contentType: "application/x-directory",
};

function renderMain(route: any = { kind: "folder", path: "" }, extra: Partial<React.ComponentProps<typeof Main>> = {}) {
  const props = {
    search: "",
    onSearchChange: vi.fn(),
    onNotify: vi.fn(),
    view: "list" as const,
    onViewChange: vi.fn(),
    sort: { field: "name" as const, order: "asc" as const },
    onSortChange: vi.fn(),
    route,
    navigate: vi.fn(),
    onContentScroll: vi.fn(),
    ...extra,
  };
  const result = render(
    <ClipboardProvider>
      <Main {...props} />
    </ClipboardProvider>
  );
  return { ...result, props };
}

beforeAll(() => {
  (global as any).IntersectionObserver = class {
    constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
      void cb;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = vi.fn();
  Object.assign(navigator, {
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

beforeEach(() => {  mockQueueTasks = [];
  mockEnqueue.mockReset();
  mockUseAuth.mockReturnValue({ username: "alice", login: vi.fn(), logout: vi.fn() });
  mockFetchPath.mockReset();
  mockFetchPath.mockResolvedValue([file, folder]);
  mockSearch.mockReset();
  mockSearch.mockResolvedValue({ items: [file], hasMore: false });
  mockCopyPaste.mockReset();
  mockCopyPaste.mockResolvedValue(undefined);
  mockCreateFolder.mockReset();
  mockCreateFolder.mockResolvedValue(undefined);
  mockMoveTrash.mockReset();
  mockMoveTrash.mockResolvedValue({ results: [{ id: "t1" }] });
  mockRestore.mockReset();
  mockRestore.mockResolvedValue(undefined);
  mockCollect.mockReset();
  mockCollect.mockResolvedValue([]);
  mockDownload.mockReset();
  mockDownload.mockResolvedValue(undefined);
  mockArchive.mockReset();
  mockArchive.mockResolvedValue(undefined);
  mockFolderArchive.mockReset();
  mockFolderArchive.mockResolvedValue(undefined);
  mockOpen.mockReset();
  mockOpen.mockResolvedValue(undefined);
  mockCounts.mockResolvedValue({});
  sessionStorage.clear();
  localStorage.clear();
});

function delay(ms = 80) {
  return act(() => new Promise((resolve) => setTimeout(resolve, ms)));
}

describe("Main 全盘搜索加载更多", () => {
  test("触底自动加载下一页并去重，加载完显示 allLoaded", async () => {
    vi.useFakeTimers();
    try {
      mockSearch
        .mockResolvedValueOnce({ items: [file], hasMore: true, nextCursor: "c1" })
        .mockResolvedValueOnce({ items: [file2], hasMore: false });
      renderMain({ kind: "folder", path: "" }, { search: "hello" });
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      await act(async () => {
        vi.runOnlyPendingTimers();
      });
      expect(mockSearch).toHaveBeenCalledTimes(2);
      // 第二页带 cursor
      const secondCall = mockSearch.mock.calls[1];
      expect(secondCall[1]).toBe("c1");
      await waitFor(() => expect(screen.getByText("b.txt")).toBeInTheDocument());
      expect(screen.getByText(strings.allLoaded)).toBeInTheDocument();
      // 已加载完：滚动不再触发新的请求
      await act(async () => {
        window.dispatchEvent(new Event("scroll"));
      });
      await act(async () => {
        window.dispatchEvent(new Event("scroll"));
      });
      expect(mockSearch).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("加载更多失败时错误提示", async () => {
    vi.useFakeTimers();
    try {
      mockSearch
        .mockResolvedValueOnce({ items: [file], hasMore: true, nextCursor: "c1" })
        .mockRejectedValueOnce(new Error("page-2-fail"));
      const onNotify = vi.fn();
      renderMain({ kind: "folder", path: "" }, { search: "hello", onNotify });
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      await act(async () => {
        vi.runOnlyPendingTimers();
      });
      await waitFor(() =>
        expect(onNotify).toHaveBeenCalledWith("page-2-fail", "error")
      );
    } finally {
      vi.useRealTimers();
    }
  });

  test("列表加载失败的重试 action 可再次触发 loadListing", async () => {
    mockFetchPath.mockRejectedValue(new Error("list-fail"));
    const onNotify = vi.fn();
    renderMain({ kind: "folder", path: "" }, { onNotify });
    await waitFor(() => expect(onNotify).toHaveBeenCalled());
    const retry = onNotify.mock.calls[0][2]?.action?.onClick;
    expect(retry).toBeTruthy();
    mockFetchPath.mockResolvedValue([file]);
    await act(async () => {
      retry();
    });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
  });
});

describe("Main 面包屑导航", () => {
  test("goUp 返回上级；子目录场景", async () => {
    const { props } = renderMain({ kind: "folder", path: "docs/sub/" });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(strings.goUp));
    expect(props.navigate).toHaveBeenCalledWith({ kind: "folder", path: "docs/" });
  });

  test("中间面包屑点击导航到对应层", async () => {
    const { props } = renderMain({ kind: "folder", path: "a/b/" });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "a" }));
    expect(props.navigate).toHaveBeenCalledWith({ kind: "folder", path: "a/" });
  });
});

describe("Main 上下文菜单动作", () => {
  test("下载文件夹走压缩包、打开目录导航、details 打开侧栏", async () => {
    const { props } = renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    // 下载目录 → archive
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "docs" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.download }));
    await waitFor(() => expect(mockFolderArchive).toHaveBeenCalledWith("docs"));
    // open 目录 → navigate
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "docs" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.open }));
    expect(props.navigate).toHaveBeenCalledWith({ kind: "folder", path: "docs/" });
    // details
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: translate("detailsOpen") }));
    await waitFor(() => expect(screen.getByLabelText(strings.close)).toBeInTheDocument());
  });

  test("菜单 rename/share/move/delete 经延时后打开对应对话框", async () => {
    renderMain();
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.rename }));
    await delay();
    await waitFor(() => expect(screen.getByLabelText(strings.name)).toBeInTheDocument());
    fireEvent.click(screen.getByText(strings.cancel));

    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.move }));
    await delay();
    await waitFor(() => expect(screen.getByText("move-stub")).toBeInTheDocument());

    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.share }));
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.delete }));
    await waitFor(() =>
      expect(screen.getByText(translate("confirmDeleteMsg", { count: 1 }))).toBeInTheDocument()
    );
    fireEvent.click(screen.getByText(strings.cancel));
  });

  test("分享面板关闭时保留文件到退场结束再清理，避免标题提前变空", async () => {
    shareDialogProps.current = null;
    renderMain();
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.share }));
    await waitFor(() => expect(getShareDialogProps()?.open).toBe(true));
    expect(getShareDialogProps()?.file).toMatchObject({ key: "a.txt" });

    act(() => getShareDialogProps()?.onClose());
    expect(getShareDialogProps()?.open).toBe(false);
    expect(getShareDialogProps()?.file).toMatchObject({ key: "a.txt" });

    act(() => getShareDialogProps()?.onExited?.());
    expect(getShareDialogProps()?.file).toBeNull();
  });

});

describe("Main 删除-撤销/重试闭环", () => {
  async function openConfirmAndConfirm(onNotify: Mock) {
    renderMain({ kind: "folder", path: "" }, { onNotify });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("fileActionsLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByRole("menuitem", { name: strings.delete }));
    // FileActionSheet setTimeout(0) + Main 50ms；与上下文菜单用例一致，先等确认文案。
    await waitFor(() =>
      expect(screen.getByText(translate("confirmDeleteMsg", { count: 1 }))).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole("button", { name: strings.confirmAction }));
  }

  test("删除成功 → undo 恢复成功并再次刷新", async () => {
    const onNotify = vi.fn();
    await openConfirmAndConfirm(onNotify);
    await waitFor(() => expect(mockMoveTrash).toHaveBeenCalled());
    await waitFor(() => expect(onNotify).toHaveBeenCalledTimes(1));
    const undo = onNotify.mock.calls[0][2]?.action?.onClick;
    expect(undo).toBeTruthy();
    await act(async () => {
      undo();
    });
    await waitFor(() => expect(mockRestore).toHaveBeenCalledWith(["t1"]));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(translate("undoDeleteDone"), "success")
    );
  });

  test("删除成功 → undo 恢复失败 → 错误提示", async () => {
    const onNotify = vi.fn();
    mockRestore.mockRejectedValue(new Error("restore-fail"));
    await openConfirmAndConfirm(onNotify);
    await waitFor(() => expect(mockMoveTrash).toHaveBeenCalled());
    await waitFor(() => expect(onNotify).toHaveBeenCalledTimes(1));
    const undo = onNotify.mock.calls[0][2]?.action?.onClick;
    expect(undo).toBeTruthy();
    await act(async () => {
      undo();
    });
    await waitFor(() => expect(mockRestore).toHaveBeenCalledWith(["t1"]));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("restore-fail", "error"));
  });

  test("删除失败 → retry 重试成功", async () => {
    const onNotify = vi.fn();
    mockMoveTrash.mockRejectedValueOnce(new Error("trash-fail"));
    await openConfirmAndConfirm(onNotify);
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("trash-fail", "error", expect.anything()));
    const retry = onNotify.mock.calls.find((c) => c[0] === "trash-fail")![2].action.onClick;
    await act(async () => {
      retry();
    });
    await waitFor(() => expect(mockMoveTrash).toHaveBeenCalledTimes(2));
  });
});

describe("Main 重命名失败重试", () => {
  test("rename 失败 → 错误提示带 retry，重试后成功", async () => {
    const onNotify = vi.fn();
    mockCopyPaste.mockRejectedValueOnce(new Error("rename-fail"));
    renderMain({ kind: "folder", path: "" }, { onNotify });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.keyDown(window, { key: "F2" });
    fireEvent.change(screen.getByLabelText(strings.name), { target: { value: "renamed.txt" } });
    fireEvent.click(screen.getByText(strings.ok));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("rename-fail", "error", expect.anything()));
    const retry = onNotify.mock.calls.find((c) => c[0] === "rename-fail")![2].action.onClick;
    await act(async () => {
      retry();
    });
    await waitFor(() => expect(mockCopyPaste).toHaveBeenCalledTimes(2));
  });
});

describe("Main 重命名重名拦截", () => {
  test("当前目录已有同名文件 → 对话框内提示且不发起 MOVE", async () => {
    mockFetchPath.mockResolvedValue([file, file2, folder]);
    renderMain();
    await waitFor(() => expect(screen.getByText("b.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.keyDown(window, { key: "F2" });
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "b.txt" },
    });
    fireEvent.click(screen.getByText(strings.ok));
    await waitFor(() =>
      expect(screen.getByText(translate("nameExists"))).toBeInTheDocument()
    );
    expect(mockCopyPaste).not.toHaveBeenCalled();
  });

  test("服务端返回 412 冲突 → 保留对话框并内联提示，无重试", async () => {
    const onNotify = vi.fn();
    mockCopyPaste.mockRejectedValueOnce(
      Object.assign(new Error(translate("nameExists")), { code: "NAME_EXISTS" })
    );
    renderMain({ kind: "folder", path: "" }, { onNotify });
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.keyDown(window, { key: "F2" });
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "renamed.txt" },
    });
    fireEvent.click(screen.getByText(strings.ok));
    await waitFor(() =>
      expect(screen.getByText(translate("nameExists"))).toBeInTheDocument()
    );
    expect(screen.getByLabelText(strings.name)).toBeInTheDocument();
    expect(mockCopyPaste).toHaveBeenCalledTimes(1);
    expect(onNotify).not.toHaveBeenCalledWith(
      translate("nameExists"),
      "error",
      expect.anything()
    );
  });
});

describe("Main 多选工具栏", () => {
  test("单选文件 → 下载走单文件；copy/cut/move/share 入口；rename 最后", async () => {
    renderMain();
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    const toolbarBtn = (name: string) => {
      const toolbar = document.querySelector(".MuiToolbar-root")!;
      return within(toolbar as HTMLElement).getByRole("button", { name });
    };
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.click(toolbarBtn(strings.download));
    await waitFor(() => expect(mockDownload).toHaveBeenCalledWith("a.txt"));

    fireEvent.click(toolbarBtn(strings.copy));
    fireEvent.click(toolbarBtn(strings.cut));
    fireEvent.click(toolbarBtn(strings.move));
    await waitFor(() => expect(screen.getByText("move-stub")).toBeInTheDocument());
    // move-stub（mock 组件）不关闭，但其中没有 Dialog aria-hidden，后续查询不受影响
    fireEvent.click(toolbarBtn(strings.share));

    // rename 放最后：对话框关闭动画期间 aria-hidden 会屏蔽其他元素
    fireEvent.click(toolbarBtn(strings.rename));
    await waitFor(() => expect(screen.getByLabelText(strings.name)).toBeInTheDocument());
    fireEvent.click(screen.getByText(strings.cancel));
  });

  test("多选 → 下载走压缩包；关闭清空选择", async () => {
    mockFetchPath.mockResolvedValue([file, file2, folder]);
    renderMain();
    await waitFor(() => expect(screen.getByText("b.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "b.txt" })));
    const toolbar = document.querySelector(".MuiToolbar-root")!;
    fireEvent.click(within(toolbar as HTMLElement).getByRole("button", { name: strings.download }));
    // 根目录多选：cwd 为空 → archive.zip + 完整路径（由 downloadSelectionArchive 决定）
    await waitFor(() => expect(mockArchive).toHaveBeenCalledWith(["a.txt", "b.txt"], ""));
    fireEvent.click(within(toolbar as HTMLElement).getByRole("button", { name: strings.close }));
  });

  test("多选单个文件夹 → 与右键下载一致走 downloadFolderArchive", async () => {
    mockFetchPath.mockResolvedValue([file, file2, folder]);
    renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "docs" })));
    const toolbar = document.querySelector(".MuiToolbar-root")!;
    fireEvent.click(within(toolbar as HTMLElement).getByRole("button", { name: strings.download }));
    await waitFor(() => expect(mockFolderArchive).toHaveBeenCalledWith("docs"));
    expect(mockArchive).not.toHaveBeenCalled();
  });

  test("多选下载失败时错误提示", async () => {
    const onNotify = vi.fn();
    mockArchive.mockRejectedValue(new Error("zip-fail"));
    mockFetchPath.mockResolvedValue([file, file2, folder]);
    renderMain({ kind: "folder", path: "" }, { onNotify });
    await waitFor(() => expect(screen.getByText("b.txt")).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" })));
    fireEvent.click(screen.getByLabelText(translate("selectFileLabel", { name: "b.txt" })));
    const toolbar = document.querySelector(".MuiToolbar-root")!;
    fireEvent.click(within(toolbar as HTMLElement).getByRole("button", { name: strings.download }));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("zip-fail", "error"));
  });
});



describe("Main 空目录入口", () => {
  test("空目录展示上传/新建入口，上传按钮触发文件选择并入队", async () => {
    mockFetchPath.mockResolvedValue([]);
    const orig = document.createElement.bind(document);
    let picked: HTMLInputElement | null = null;
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = orig(tag) as HTMLInputElement;
      if (tag === "input") picked = el;
      return el;
    });
    try {
      renderMain();
      // 空目录 EmptyState 的上传按钮
      const emptyBox = await waitFor(() => {
        const hint = screen.getByText(strings.noFilesHint);
        return hint.closest("div")!.parentElement as HTMLElement;
      });
      picked = null; // 只捕获点击后创建的文件 input（渲染期的 input 也会被拦截）
      fireEvent.click(within(emptyBox).getByRole("button", { name: strings.upload }));
      expect(picked).toBeTruthy();
      const dropped = new File(["x"], "picked.txt");
      Object.defineProperty(picked!, "files", { value: [dropped], configurable: true });
      picked!.onchange?.(new Event("change") as any);
      await waitFor(() =>
        expect(mockEnqueue).toHaveBeenCalledWith({ file: dropped, basedir: "" })
      );
    } finally {
      spy.mockRestore();
    }
  });

  test("取消文件选择后回收隐藏 input", async () => {
    mockFetchPath.mockResolvedValue([]);
    const orig = document.createElement.bind(document);
    let picked: HTMLInputElement | null = null;
    const spy = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const el = orig(tag) as HTMLInputElement;
      if (tag === "input") picked = el;
      return el;
    });
    try {
      renderMain();
      const emptyBox = await waitFor(() => {
        const hint = screen.getByText(strings.noFilesHint);
        return hint.closest("div")!.parentElement as HTMLElement;
      });
      picked = null;
      fireEvent.click(within(emptyBox).getByRole("button", { name: strings.upload }));
      expect(picked).toBeTruthy();
      expect(document.body.contains(picked!)).toBe(true);
      picked!.oncancel?.(new Event("cancel") as any);
      expect(document.body.contains(picked!)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  test("搜索无结果时展示清除搜索按钮", async () => {
    vi.useFakeTimers();
    try {
      mockSearch.mockResolvedValue({ items: [], hasMore: false });
      const onSearchChange = vi.fn();
      renderMain({ kind: "folder", path: "" }, { search: "nomatch", onSearchChange });
      await act(async () => {
        vi.advanceTimersByTime(400);
      });
      await waitFor(() => expect(screen.getByText(strings.clearSearch)).toBeInTheDocument());
      fireEvent.click(screen.getByText(strings.clearSearch));
      expect(onSearchChange).toHaveBeenCalledWith("");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Main 拖拽入文件夹", () => {
  test("内部拖拽（JSON 数组格式）→ MOVE 到目标目录，过滤自身", async () => {
    const { props } = renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    const dt = { getData: () => '["x/a.txt","docs","docs/inner"]' } as unknown as DataTransfer;
    fireEvent.drop(screen.getByText("docs"), { dataTransfer: dt });
    await waitFor(() => expect(mockCopyPaste).toHaveBeenCalled());
    expect(props.navigate).not.toHaveBeenCalled();
  });

  test("外部文件拖入文件夹 → 查询目标目录占用并入队", async () => {
    renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    const dropped = new File(["x"], "drop.txt");
    mockCollect.mockResolvedValue([dropped]);
    const dt = { getData: () => "" } as unknown as DataTransfer;
    fireEvent.drop(screen.getByText("docs"), { dataTransfer: dt });
    await waitFor(() =>
      expect(mockEnqueue).toHaveBeenCalledWith({ file: dropped, basedir: "docs/" })
    );
  });

  test("外部文件拖入文件夹避开队列中同名上传任务", async () => {
    mockQueueTasks = [
      {
        id: "q1",
        type: "upload",
        status: "in-progress",
        name: "drop.txt",
        basedir: "docs/",
        remoteKey: "docs/drop.txt",
        loaded: 0,
        total: 1,
      } as TransferTask,
    ];
    renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    const dropped = new File(["x"], "drop.txt");
    mockCollect.mockResolvedValue([dropped]);
    const dt = { getData: () => "" } as unknown as DataTransfer;
    fireEvent.drop(screen.getByText("docs"), { dataTransfer: dt });
    await waitFor(() =>
      expect(mockEnqueue).toHaveBeenCalledWith({
        file: expect.objectContaining({ name: "drop (2).txt" }),
        basedir: "docs/",
      })
    );
  });

  test("内部拖拽仅自身时不动作", async () => {
    renderMain();
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    const dt = { getData: () => '["docs"]' } as unknown as DataTransfer;
    fireEvent.drop(screen.getByText("docs"), { dataTransfer: dt });
    await delay();
    expect(mockCopyPaste).not.toHaveBeenCalled();
  });
});

describe("Main 上传完成刷新列表", () => {
  test("活动上传数归零时重新拉取列表", async () => {
    mockQueueTasks = [
      {
        id: "t1",
        type: "upload",
        status: "in-progress",
        name: "x.txt",
        basedir: "",
        remoteKey: "x.txt",
        loaded: 0,
        total: 1,
      } as TransferTask,
    ];
    const { props, rerender } = renderMain();
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledTimes(1));
    mockQueueTasks = [];
    await act(async () => {
      rerender(
        <ClipboardProvider>
          <Main {...props} />
        </ClipboardProvider>
      );
    });
    await waitFor(() => expect(mockFetchPath.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  test("上传完成后清掉目标目录的计数缓存", async () => {
    sessionStorage.setItem("flaredrive.folderCounts", JSON.stringify({ docs: 5 }));
    const active = {
      id: "t1",
      type: "upload",
      status: "in-progress",
      name: "x.txt",
      basedir: "docs/",
      remoteKey: "docs/x.txt",
      loaded: 0,
      total: 1,
    } as TransferTask;
    mockQueueTasks = [active];
    const { props, rerender } = renderMain();
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledTimes(1));
    mockQueueTasks = [{ ...active, status: "completed" }];
    await act(async () => {
      rerender(
        <ClipboardProvider>
          <Main {...props} />
        </ClipboardProvider>
      );
    });
    await waitFor(() => {
      const cached = JSON.parse(
        sessionStorage.getItem("flaredrive.folderCounts") || "{}"
      ) as Record<string, number>;
      expect(cached.docs).toBeUndefined();
    });
  });

  test("有暂停任务时，其它上传完成仍刷新列表", async () => {
    const active = {
      id: "t1",
      type: "upload",
      status: "in-progress",
      name: "x.txt",
      basedir: "",
      remoteKey: "x.txt",
      loaded: 0,
      total: 1,
    } as TransferTask;
    const paused = {
      ...active,
      id: "t2",
      status: "paused",
      remoteKey: "y.txt",
    } as TransferTask;
    mockQueueTasks = [active, paused];
    const { props, rerender } = renderMain();
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledTimes(1));
    mockQueueTasks = [{ ...active, status: "completed" }, paused];
    await act(async () => {
      rerender(
        <ClipboardProvider>
          <Main {...props} />
        </ClipboardProvider>
      );
    });
    await waitFor(() =>
      expect(mockFetchPath.mock.calls.length).toBeGreaterThanOrEqual(2)
    );
  });
});

describe("Main 多选状态清理", () => {
  test("切换页面后清空选择", async () => {
    const { props, rerender } = renderMain();
    await waitFor(() => expect(screen.getByText("a.txt")).toBeInTheDocument());
    fireEvent.click(
      screen.getByLabelText(translate("selectFileLabel", { name: "a.txt" }))
    );
    await waitFor(() =>
      expect(
        screen.getByText(translate("itemsSuffix", { count: 1 }))
      ).toBeInTheDocument()
    );

    await act(async () => {
      rerender(
        <ClipboardProvider>
          <Main {...props} route={{ kind: "trash" }} />
        </ClipboardProvider>
      );
    });
    await waitFor(() =>
      expect(
        screen.getByText(translate("itemsSuffix", { count: 0 }))
      ).toBeInTheDocument()
    );
  });
});
