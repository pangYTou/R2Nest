import { vi, type Mock } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

import ShareDialog from "../../ShareDialog";
import { createShare, listShares, revokeShare } from "../share";
import { strings, translate } from "../strings";
import { FileItem, ShareInfo } from "../types";

vi.mock("../share", async () => {
  const actual = await vi.importActual("../share");
  return {
    ...actual,
    createShare: vi.fn(),
    listShares: vi.fn(),
    revokeShare: vi.fn(),
  };
});

const mockCreateShare = createShare as unknown as Mock;
const mockListShares = listShares as unknown as Mock;
const mockRevokeShare = revokeShare as unknown as Mock;

function selectExpiry(optionName: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: strings.expiry }));
  fireEvent.click(screen.getByRole("option", { name: optionName }));
}

function selectUnit(unitName: string, optionName: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: unitName }));
  fireEvent.click(screen.getByRole("option", { name: optionName }));
}

const file: FileItem = {
  key: "a.txt",
  name: "a.txt",
  isDir: false,
  size: 1,
  uploaded: "",
  contentType: "text/plain",
};

const share: ShareInfo = {
  token: "tok1",
  key: "a.txt",
  name: "a.txt",
  expiresAt: null,
  createdAt: "2026-01-01",
  url: "https://x.example/s/tok1",
};

beforeEach(() => {  mockCreateShare.mockReset();
  mockListShares.mockReset();
  mockRevokeShare.mockReset();
  mockListShares.mockResolvedValue([share]);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
});

describe("ShareDialog", () => {
  test("opens existing shares and creates a link", async () => {
    mockCreateShare.mockResolvedValue({ ...share, token: "tok2", url: "https://x.example/s/tok2" });
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);

    await waitFor(() => expect(screen.getByText(share.url)).toBeInTheDocument());
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() => expect(mockCreateShare).toHaveBeenCalledWith("a.txt", {}));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(translate("shareLinkCreated"), "success")
    );
  });

  test("listShares error notifies", async () => {
    mockListShares.mockRejectedValue(new Error("boom"));
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("boom", "error"));
  });

  test("copy existing link", async () => {
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    fireEvent.click(await screen.findByText(strings.copy));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(translate("linkCopied"), "success")
    );
  });

  test("revokes an existing share without closing via overlay", async () => {
    mockRevokeShare.mockResolvedValue(undefined);
    const onClose = vi.fn();
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={onClose} onNotify={onNotify} />);
    fireEvent.click(await screen.findByText(strings.revoke));
    await waitFor(() => expect(mockRevokeShare).toHaveBeenCalledWith("tok1"));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(translate("shareLinkRevoked"), "success")
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByText(share.url)).not.toBeInTheDocument();
  });

  test("create share failure notifies error", async () => {
    mockCreateShare.mockRejectedValue(new Error("create-fail"));
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await screen.findByText(share.url);
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("create-fail", "error"));
  });

  test("copy failure notifies error", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    fireEvent.click(await screen.findByText(strings.copy));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(translate("copyFailed2"), "error")
    );
  });

  test("expiry and extract code passed to createShare", async () => {
    mockCreateShare.mockResolvedValue({ ...share, token: "tok3" });
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await screen.findByText(share.url);
    selectExpiry(strings.apiExpiry1d);
    fireEvent.change(screen.getByLabelText(strings.extractCodeOptional), {
      target: { value: "12345678" },
    });
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() =>
      expect(mockCreateShare).toHaveBeenCalledWith("a.txt", {
        expiresInHours: 24,
        extractCode: "12345678",
      })
    );
  });

  test("提取码不足 4 位时不创建分享并提示", async () => {
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await screen.findByText(share.url);
    fireEvent.change(screen.getByLabelText(strings.extractCodeOptional), {
      target: { value: "123" },
    });
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(strings.extractCodeInvalid, "error")
    );
    expect(mockCreateShare).not.toHaveBeenCalled();
  });

  test("提取码输入允许输入任意内容，创建时提示不允许非数字字符", async () => {
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await screen.findByText(share.url);
    const input = screen.getByLabelText(strings.extractCodeOptional);
    fireEvent.change(input, { target: { value: "12a34567890" } });
    expect(input).toHaveValue("12a34567890");
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(strings.extractCodeDigitsOnly, "error")
    );
    expect(mockCreateShare).not.toHaveBeenCalled();
  });

  test("提取码数字长度不在 4–8 位时不创建分享并提示", async () => {
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    await screen.findByText(share.url);
    const input = screen.getByLabelText(strings.extractCodeOptional);
    fireEvent.change(input, { target: { value: "123456789" } });
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith(strings.extractCodeInvalid, "error")
    );
    expect(mockCreateShare).not.toHaveBeenCalled();
  });

  test("自定义默认 0 日 0 时 1 分，并按该时长传 expiresAt", async () => {
    mockCreateShare.mockResolvedValue({ ...share, token: "tok4" });
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    selectExpiry(strings.apiExpiryCustom);
    expect(screen.getByRole("combobox", { name: strings.expiryDay })).toHaveTextContent("0");
    expect(screen.getByRole("combobox", { name: strings.expiryHour })).toHaveTextContent("0");
    expect(screen.getByRole("combobox", { name: strings.expiryMinute })).toHaveTextContent("1");

    const clickedAt = Date.now();
    fireEvent.click(screen.getByText(strings.createShareLink));
    await waitFor(() => expect(mockCreateShare).toHaveBeenCalled());
    const options = mockCreateShare.mock.calls[0][1] as { expiresAt: string };
    const expires = Date.parse(options.expiresAt);
    expect(expires).toBeGreaterThanOrEqual(clickedAt + 60_000);
    expect(expires).toBeLessThanOrEqual(Date.now() + 60_000);
  });

  test("自定义单位下拉菜单紧凑并从选择框下方展开", async () => {
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    selectExpiry(strings.apiExpiryCustom);
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    fireEvent.mouseDown(screen.getByRole("combobox", { name: strings.expiryDay }));
    const menuPaper = document.querySelector(".MuiMenu-paper") as HTMLElement;
    const styles = getComputedStyle(menuPaper);
    expect(styles.maxHeight).toBe("240px");
    expect(styles.width).toBe("88px");
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(31);
    expect(options[0]).toHaveTextContent("0");
    expect(options[30]).toHaveTextContent("30");
    expect(getComputedStyle(options[0]).minHeight).toBe("32px");
    expect(getComputedStyle(options[0]).fontSize).toBe("0.875rem");
  });

  test("自定义 0 日 0 时 0 分禁止创建，调整后恢复", async () => {
    mockCreateShare.mockResolvedValue({ ...share, token: "tok5" });
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    selectExpiry(strings.apiExpiryCustom);
    selectUnit(strings.expiryMinute, "0");

    const createButton = () => screen.getByRole("button", { name: strings.createShareLink });
    expect(screen.getByText(strings.expiryDurationInvalid)).toBeInTheDocument();
    expect(createButton()).toBeDisabled();
    fireEvent.click(createButton());
    expect(mockCreateShare).not.toHaveBeenCalled();

    selectUnit(strings.expiryDay, "1");
    expect(screen.queryByText(strings.expiryDurationInvalid)).not.toBeInTheDocument();
    expect(createButton()).not.toBeDisabled();

    selectUnit(strings.expiryHour, "2");
    selectUnit(strings.expiryMinute, "3");
    const clickedAt = Date.now();
    fireEvent.click(createButton());
    await waitFor(() => expect(mockCreateShare).toHaveBeenCalled());
    const options = mockCreateShare.mock.calls[0][1] as { expiresAt: string };
    const expectedMs = (1 * 24 * 60 + 2 * 60 + 3) * 60_000;
    expect(Date.parse(options.expiresAt)).toBeGreaterThanOrEqual(clickedAt + expectedMs);
    expect(Date.parse(options.expiresAt)).toBeLessThanOrEqual(Date.now() + expectedMs);
  });

  test("每次打开分享面板都重置为默认值", async () => {
    const onClose = vi.fn();
    const onNotify = vi.fn();
    const { rerender } = render(
      <ShareDialog open file={file} onClose={onClose} onNotify={onNotify} />
    );
    await screen.findByText(share.url);
    selectExpiry(strings.apiExpiryCustom);
    selectUnit(strings.expiryDay, "2");
    fireEvent.change(screen.getByLabelText(strings.extractCodeOptional), {
      target: { value: "1234" },
    });
    expect(screen.getByRole("combobox", { name: strings.expiryDay })).toHaveTextContent("2");

    rerender(<ShareDialog open={false} file={file} onClose={onClose} onNotify={onNotify} />);
    rerender(<ShareDialog open file={file} onClose={onClose} onNotify={onNotify} />);

    expect(screen.getByRole("combobox", { name: strings.expiry })).toHaveTextContent(
      strings.apiNever
    );
    expect(screen.getByLabelText(strings.extractCodeOptional)).toHaveValue("");
    selectExpiry(strings.apiExpiryCustom);
    expect(screen.getByRole("combobox", { name: strings.expiryDay })).toHaveTextContent("0");
    expect(screen.getByRole("combobox", { name: strings.expiryHour })).toHaveTextContent("0");
    expect(screen.getByRole("combobox", { name: strings.expiryMinute })).toHaveTextContent("1");
  });

  test("关闭退场期间文件名仍保留在标题里", async () => {
    const onClose = vi.fn();
    const onNotify = vi.fn();
    const { rerender } = render(
      <ShareDialog open file={file} onClose={onClose} onNotify={onNotify} />
    );
    await screen.findByText(share.url);
    rerender(<ShareDialog open={false} file={file} onClose={onClose} onNotify={onNotify} />);
    expect(screen.getByText(translate("shareOf", { name: file.name }))).toBeInTheDocument();
  });

  test("revoke failure notifies and reloads", async () => {
    mockRevokeShare.mockRejectedValue(new Error("revoke-fail"));
    const onNotify = vi.fn();
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={onNotify} />);
    fireEvent.click(await screen.findByText(strings.revoke));
    await waitFor(() => expect(onNotify).toHaveBeenCalledWith("revoke-fail", "error"));
    await waitFor(() => expect(mockListShares.mock.calls.length).toBeGreaterThan(1));
  });

  test("已有分享的提取码默认显示星号，点击显示/再次点击隐藏", async () => {
    mockListShares.mockResolvedValue([{ ...share, extractCode: "1234" }]);
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    const hiddenLabel = translate("extractCodeLabel", { code: "****" });
    const visibleLabel = translate("extractCodeLabel", { code: "1234" });
    expect(screen.getByText(hiddenLabel)).toBeInTheDocument();
    expect(screen.queryByText(visibleLabel)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(hiddenLabel));
    expect(screen.getByText(visibleLabel)).toBeInTheDocument();

    fireEvent.click(screen.getByText(visibleLabel));
    expect(screen.getByText(hiddenLabel)).toBeInTheDocument();
    expect(screen.queryByText(visibleLabel)).not.toBeInTheDocument();
  });

  test("列表项展示倒计时/永久徽标", async () => {
    mockListShares.mockResolvedValue([
      share,
      {
        ...share,
        token: "tok-urgent",
        url: "https://x.example/s/tok-urgent",
        expiresAt: new Date(Date.now() + 3.5 * 60 * 60 * 1000).toISOString(),
      },
    ]);
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    expect(screen.getByText(strings.shareNeverExpires)).toBeInTheDocument();
    const urgentChip = await screen.findByText(translate("shareExpiresIn", { time: "3 小时" }));
    expect(urgentChip.closest(".MuiChip-root")).toHaveClass("MuiChip-colorWarning");
  });

  test("内容区顶部留白，避免悬浮 label 被 DialogContent 裁切", async () => {
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    const content = document.querySelector(".MuiDialogContent-root") as HTMLElement;
    // MUI v7 对 DialogTitle + DialogContent 会把 padding-top 置 0；外框 label 向上
    // 伸出约 9px，顶部留白不足时会被 overflow-y:auto 裁掉一半。
    const stack = content.firstElementChild as HTMLElement;
    expect(parseFloat(getComputedStyle(stack).paddingTop)).toBeGreaterThanOrEqual(9);
  });

  test("每个分享带二维码入口且弹层渲染 dataURL 图片", async () => {
    render(<ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />);
    await screen.findByText(share.url);
    const qrButtons = screen.getAllByRole("button", { name: strings.shareQrTitle });
    expect(qrButtons.length).toBeGreaterThan(0);
    fireEvent.click(qrButtons[0]);
    expect(await screen.findByRole("img", { name: strings.shareQrTitle })).toHaveAttribute(
      "src",
      expect.stringMatching(/^data:image\/png;base64,/)
    );
  });

  test("切换文件后，旧文件的分享列表晚到不会覆盖当前文件", async () => {
    let resolveA!: (values: ShareInfo[]) => void;
    let resolveB!: (values: ShareInfo[]) => void;
    mockListShares
      .mockImplementationOnce(
        () => new Promise<ShareInfo[]>((resolve) => (resolveA = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<ShareInfo[]>((resolve) => (resolveB = resolve))
      );
    const fileB = { ...file, key: "b.txt", name: "b.txt" };
    const shareB: ShareInfo = {
      ...share,
      token: "tokB",
      key: "b.txt",
      name: "b.txt",
      url: "https://x.example/s/tokB",
    };
    const { rerender } = render(
      <ShareDialog open file={file} onClose={vi.fn()} onNotify={vi.fn()} />
    );
    await waitFor(() => expect(mockListShares).toHaveBeenCalledTimes(1));
    rerender(
      <ShareDialog open file={fileB} onClose={vi.fn()} onNotify={vi.fn()} />
    );
    await waitFor(() => expect(mockListShares).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveB([shareB]);
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText(shareB.url)).toBeInTheDocument());

    await act(async () => {
      resolveA([share]);
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.queryByText(share.url)).not.toBeInTheDocument());
    expect(screen.getByText(shareB.url)).toBeInTheDocument();
  });
});
