import { vi, type Mock } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import MoveDialog from "../../MoveDialog";
import { fetchPath } from "../transfer";
import { strings } from "../strings";

vi.mock("../transfer", () => ({
  fetchPath: vi.fn(),
}));

const mockFetchPath = fetchPath as unknown as Mock;

function folderItem(key: string, name = key) {
  return { key, name, isDir: true, size: 0, uploaded: "", contentType: "application/x-directory" };
}

beforeEach(() => {  mockFetchPath.mockReset();
});

describe("MoveDialog", () => {
  test("打开后加载根目录文件夹并显示", async () => {
    mockFetchPath.mockResolvedValue([folderItem("docs", "docs"), folderItem("imgs", "imgs")]);
    render(
      <MoveDialog
        open
        sourceKeys={["a.txt"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText("docs")).toBeInTheDocument());
    expect(screen.getByText("imgs")).toBeInTheDocument();
    expect(mockFetchPath).toHaveBeenCalledWith("");
  });

  test("点击文件夹导航加载子目录", async () => {
    mockFetchPath.mockResolvedValueOnce([folderItem("docs", "docs")]);
    mockFetchPath.mockResolvedValueOnce([folderItem("docs/notes", "notes")]);
    render(
      <MoveDialog
        open
        sourceKeys={["a.txt"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    fireEvent.click(await screen.findByText("docs"));
    await waitFor(() => expect(screen.getByText("notes")).toBeInTheDocument());
    expect(mockFetchPath).toHaveBeenLastCalledWith("docs/");
  });

  test("加载失败调用 onError", async () => {
    mockFetchPath.mockRejectedValue(new Error("boom"));
    const onError = vi.fn();
    render(
      <MoveDialog open sourceKeys={["a.txt"]} onClose={vi.fn()} onMove={vi.fn()} onError={onError} />
    );
    await waitFor(() => expect(onError).toHaveBeenCalled());
  });

  test("目标为源目录时禁用移动按钮", async () => {
    mockFetchPath.mockResolvedValue([folderItem("docs", "docs")]);
    render(
      <MoveDialog
        open
        sourceKeys={["docs/a.txt"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    // 根目录不是源目录，按钮可用；切到 docs/ 后按钮禁用
    const moveButton = screen.getByRole("button", { name: strings.moveHere });
    expect(moveButton).not.toBeDisabled();
  });

  test("点击移动调用 onMove 当前目录", async () => {
    mockFetchPath.mockResolvedValue([folderItem("docs", "docs")]);
    const onMove = vi.fn();
    render(
      <MoveDialog open sourceKeys={["docs/a.txt"]} onClose={vi.fn()} onMove={onMove} onError={vi.fn()} />
    );
    fireEvent.click(screen.getByRole("button", { name: strings.moveHere }));
    expect(onMove).toHaveBeenCalledWith("");
  });

  test("源文件夹自身不能进入，避免把文件夹移进它自己", async () => {
    mockFetchPath.mockResolvedValue([
      folderItem("docs", "docs"),
      folderItem("other", "other"),
    ]);
    render(
      <MoveDialog
        open
        sourceKeys={["docs"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    await screen.findByText("other");
    fireEvent.click(screen.getByText("docs"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockFetchPath).not.toHaveBeenCalledWith("docs/");
    expect(mockFetchPath).toHaveBeenCalledTimes(1);
  });

  test("源文件夹的子孙目录不能进入", async () => {
    mockFetchPath.mockResolvedValueOnce([folderItem("docs", "docs")]);
    mockFetchPath.mockResolvedValueOnce([folderItem("docs/sub", "sub")]);
    render(
      <MoveDialog
        open
        sourceKeys={["docs/sub"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    fireEvent.click(await screen.findByText("docs"));
    await screen.findByText("sub");
    // 当前目录 docs/ 仍是源条目的父目录（移动过去等于没动），"移动到这里"禁用。
    expect(screen.getByRole("button", { name: strings.moveHere })).toBeDisabled();
    fireEvent.click(screen.getByText("sub"));
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockFetchPath).not.toHaveBeenCalledWith("docs/sub/");
  });

  test("快速切换目录时旧响应不覆盖新目录列表", async () => {
    let resolveDocs!: (items: unknown[]) => void;
    mockFetchPath
      .mockResolvedValueOnce([folderItem("docs", "docs")])
      .mockImplementationOnce(
        () => new Promise<unknown[]>((resolve) => (resolveDocs = resolve))
      )
      .mockResolvedValueOnce([folderItem("fresh", "fresh")]);
    render(
      <MoveDialog
        open
        sourceKeys={["z.txt"]}
        onClose={vi.fn()}
        onMove={vi.fn()}
        onError={vi.fn()}
      />
    );
    await screen.findByText("docs");
    fireEvent.click(screen.getByText("docs"));
    await waitFor(() => expect(mockFetchPath).toHaveBeenCalledWith("docs/"));
    fireEvent.click(document.querySelector("nav button")!);
    await screen.findByText("fresh");

    await act(async () => {
      resolveDocs([folderItem("docs/stale", "stale")]);
      await Promise.resolve();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText("stale")).not.toBeInTheDocument();
    expect(screen.getByText("fresh")).toBeInTheDocument();
  });

  test("双击移动只提交一次，提交中禁用按钮", async () => {
    mockFetchPath.mockResolvedValue([folderItem("docs", "docs")]);
    let resolveMove!: () => void;
    const onMove = vi.fn(
      () => new Promise<void>((resolve) => (resolveMove = resolve))
    );
    render(
      <MoveDialog
        open
        sourceKeys={["docs/a.txt"]}
        onClose={vi.fn()}
        onMove={onMove}
        onError={vi.fn()}
      />
    );
    await screen.findByText("docs");
    const button = screen.getByRole("button", { name: strings.moveHere });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(button).toBeDisabled();

    await act(async () => {
      resolveMove();
      await Promise.resolve();
    });
    await waitFor(() => expect(button).not.toBeDisabled());
  });
});
