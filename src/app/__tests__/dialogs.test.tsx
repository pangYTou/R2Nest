import { vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import ConfirmDialog from "../../ConfirmDialog";
import CreateFolderDialog from "../../CreateFolderDialog";
import RenameDialog from "../../RenameDialog";
import { strings, translate } from "../strings";

beforeEach(() => {});

describe("ConfirmDialog", () => {
  test("渲染标题与内容并触发回调", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        title="删除确认"
        message="确定删除吗？"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );
    expect(screen.getByText("删除确认")).toBeInTheDocument();
    expect(screen.getByText("确定删除吗？")).toBeInTheDocument();
    fireEvent.click(screen.getByText(strings.cancel));
    expect(onClose).toHaveBeenCalled();
    fireEvent.click(screen.getByText(strings.ok));
    expect(onConfirm).toHaveBeenCalled();
  });

  test("关闭退场期间保留最后一次文案，不跳成 0 项", () => {
    const props = {
      title: "移入回收站",
      onClose: vi.fn(),
      onConfirm: vi.fn(),
    };
    const { rerender } = render(
      <ConfirmDialog open message="将删除 2 项，删除后可到回收站恢复。" {...props} />
    );
    expect(
      screen.getByText("将删除 2 项，删除后可到回收站恢复。")
    ).toBeInTheDocument();

    rerender(
      <ConfirmDialog
        open={false}
        message="将删除 0 项，删除后可到回收站恢复。"
        {...props}
      />
    );
    expect(
      screen.getByText("将删除 2 项，删除后可到回收站恢复。")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("将删除 0 项，删除后可到回收站恢复。")
    ).not.toBeInTheDocument();

    rerender(
      <ConfirmDialog open message="将删除 3 项，删除后可到回收站恢复。" {...props} />
    );
    expect(
      screen.getByText("将删除 3 项，删除后可到回收站恢复。")
    ).toBeInTheDocument();
  });

  test("提交中禁用确认/取消并忽略重复点击", async () => {
    let resolveConfirm!: () => void;
    const onConfirm = vi.fn(
      () => new Promise<void>((resolve) => (resolveConfirm = resolve))
    );
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        title="删除确认"
        message="确定删除吗？"
        onClose={onClose}
        onConfirm={onConfirm}
      />
    );
    const confirm = screen.getByRole("button", { name: strings.ok });
    const cancel = screen.getByRole("button", { name: strings.cancel });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(confirm).toBeDisabled();
    expect(cancel).toBeDisabled();

    await act(async () => {
      resolveConfirm();
      await Promise.resolve();
    });
    await waitFor(() => expect(confirm).not.toBeDisabled());
  });
});

describe("CreateFolderDialog", () => {
  test("输入合法名称提交", () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(<CreateFolderDialog open onClose={onClose} onSubmit={onSubmit} />);

    fireEvent.change(screen.getByLabelText(strings.folderName), {
      target: { value: "  docs  " },
    });
    fireEvent.click(screen.getByText(strings.create));
    expect(onSubmit).toHaveBeenCalledWith("docs");
  });

  test("空名称与斜杠显示错误", () => {
    render(<CreateFolderDialog open onClose={vi.fn()} onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByText(strings.create));
    expect(screen.getByText(translate("folderNameEmpty"))).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(strings.folderName), {
      target: { value: "a/b" },
    });
    fireEvent.click(screen.getByText(strings.create));
    expect(screen.getByText(translate("folderNameNoSlash"))).toBeInTheDocument();
  });
});

describe("RenameDialog", () => {
  test("输入新名称提交", () => {
    const onSubmit = vi.fn();
    render(
      <RenameDialog open currentName="a.txt" onClose={vi.fn()} onSubmit={onSubmit} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "b.txt" },
    });
    fireEvent.click(screen.getByText(strings.ok));
    expect(onSubmit).toHaveBeenCalledWith("b.txt");
  });

  test("名称不变直接关闭", () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(
      <RenameDialog open currentName="a.txt" onClose={onClose} onSubmit={onSubmit} />
    );
    fireEvent.click(screen.getByText(strings.ok));
    expect(onClose).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("空名称显示错误", () => {
    render(
      <RenameDialog open currentName="a.txt" onClose={vi.fn()} onSubmit={vi.fn()} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), { target: { value: "" } });
    fireEvent.click(screen.getByText(strings.ok));
    expect(screen.getByText(translate("nameEmpty"))).toBeInTheDocument();
  });

  test("目标名称已存在于当前目录时不允许提交", () => {
    const onSubmit = vi.fn();
    render(
      <RenameDialog
        open
        currentName="a.txt"
        existingNames={["b.txt", "docs"]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "b.txt" },
    });
    fireEvent.click(screen.getByText(strings.ok));
    expect(screen.getByText(translate("nameExists"))).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("修改扩展名显示通用警告，但仍可提交", () => {
    const onSubmit = vi.fn();
    render(
      <RenameDialog open currentName="a.xlsx" onClose={vi.fn()} onSubmit={onSubmit} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "a.docx" },
    });
    expect(screen.getByText(strings.renameExtWarning)).toBeInTheDocument();
    // 提示为固定文案，不带具体的扩展名信息，也没有保留原扩展名按钮
    expect(screen.queryByText(strings.keepOriginalExtension)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(strings.ok));
    expect(onSubmit).toHaveBeenCalledWith("a.docx");
  });

  test("删除扩展名同样显示通用警告", () => {
    render(
      <RenameDialog open currentName="a.xlsx" onClose={vi.fn()} onSubmit={vi.fn()} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "a" },
    });
    expect(screen.getByText(strings.renameExtWarning)).toBeInTheDocument();
  });

  test("提交返回冲突文案时在对话框内展示", async () => {
    const onSubmit = vi.fn().mockResolvedValue(translate("nameExists"));
    render(
      <RenameDialog open currentName="a.txt" onClose={vi.fn()} onSubmit={onSubmit} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "b.txt" },
    });
    fireEvent.click(screen.getByText(strings.ok));
    expect(await screen.findByText(translate("nameExists"))).toBeInTheDocument();
    expect(screen.getByLabelText(strings.name)).toBeInTheDocument();
  });

  test("关闭对话框时不再显示扩展名警告", () => {
    const { rerender } = render(
      <RenameDialog
        open
        currentName="test"
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "test.txt" },
    });
    expect(screen.getByText(/不会转换文件内容/)).toBeInTheDocument();

    // 关闭时 Main 会把 currentName 置空；退场动画期间不能把空名称当成「无扩展名」来提示
    rerender(
      <RenameDialog
        open={false}
        currentName=""
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    expect(screen.queryByText(/不会转换文件内容/)).not.toBeInTheDocument();
  });

  test("文件夹重命名不显示扩展名警告", () => {
    render(
      <RenameDialog
        open
        currentName="docs"
        isDirectory
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "docs.v2" },
    });
    expect(screen.queryByText(/不会转换文件内容/)).not.toBeInTheDocument();
  });

  test("重命名提交中禁用按钮并忽略重复提交", async () => {
    let resolveRename!: (value?: string) => void;
    const onSubmit = vi.fn(
      () => new Promise<string | void>((resolve) => (resolveRename = resolve))
    );
    render(
      <RenameDialog open currentName="a.txt" onClose={vi.fn()} onSubmit={onSubmit} />
    );
    fireEvent.change(screen.getByLabelText(strings.name), {
      target: { value: "b.txt" },
    });
    const ok = screen.getByRole("button", { name: strings.ok });
    fireEvent.click(ok);
    fireEvent.click(ok);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(ok).toBeDisabled();
    expect(screen.getByRole("button", { name: strings.cancel })).toBeDisabled();
    expect(screen.getByLabelText(strings.name)).toBeDisabled();

    await act(async () => {
      resolveRename();
      await Promise.resolve();
    });
    await waitFor(() => expect(ok).not.toBeDisabled());
  });
});
