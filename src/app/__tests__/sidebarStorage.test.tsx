import { vi, type Mock } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

import SidebarStorage from "../../SidebarStorage";
import {
  authFetch,
  clearCredentials,
  setCredentials,
} from "../auth";
import { notifyStorageUsageChanged } from "../storageEvents";
import { TransferTask } from "../types";

vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return { ...actual, authFetch: vi.fn() };
});

let mockQueueTasks: TransferTask[] = [];
vi.mock("../transferQueue", () => ({
  useTransferQueue: () => mockQueueTasks,
}));

const mockAuthFetch = authFetch as unknown as Mock;

function storageResponse(usedBytes: number) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      usedBytes,
      reservedBytes: 0,
      limitBytes: null,
    }),
  } as unknown as Response;
}

beforeEach(() => {
  clearCredentials();
  mockQueueTasks = [];
  mockAuthFetch.mockReset();
});

describe("SidebarStorage", () => {
  test("删除/恢复等操作通知后重新拉取用量并更新显示", async () => {
    mockAuthFetch
      .mockResolvedValueOnce(storageResponse(1_000_000_000))
      .mockResolvedValueOnce(storageResponse(2_000_000_000));

    render(<SidebarStorage />);
    await waitFor(() => expect(screen.getByText(/1\.00 GB/)).toBeInTheDocument());
    expect(mockAuthFetch).toHaveBeenCalledTimes(1);

    act(() => {
      notifyStorageUsageChanged();
    });
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText(/2\.00 GB/)).toBeInTheDocument());
  });

  test("较早的用量响应晚到时不覆盖较新的结果", async () => {
    let resolveFirst!: (value: Response) => void;
    let resolveSecond!: (value: Response) => void;
    mockAuthFetch
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => (resolveFirst = resolve))
      )
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => (resolveSecond = resolve))
      );

    render(<SidebarStorage />);
    expect(mockAuthFetch).toHaveBeenCalledTimes(1);

    act(() => {
      notifyStorageUsageChanged();
    });
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));

    await act(async () => {
      resolveSecond(storageResponse(3_000_000_000));
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText(/3\.00 GB/)).toBeInTheDocument());

    await act(async () => {
      resolveFirst(storageResponse(1_000_000_000));
      await Promise.resolve();
    });
    expect(screen.getByText(/3\.00 GB/)).toBeInTheDocument();
    expect(screen.queryByText(/1\.00 GB/)).not.toBeInTheDocument();
  });

  test("首次登录后重新拉取用量", async () => {
    mockAuthFetch
      .mockResolvedValueOnce(storageResponse(1_000_000_000))
      .mockResolvedValueOnce(storageResponse(2_000_000_000));

    render(<SidebarStorage />);
    await waitFor(() => expect(screen.getByText(/1\.00 GB/)).toBeInTheDocument());

    act(() => {
      setCredentials({ username: "alice", password: "secret" });
    });
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText(/2\.00 GB/)).toBeInTheDocument());

    act(() => {
      clearCredentials();
    });
  });

  test("存在暂停任务时，其它上传完成仍刷新用量", async () => {
    const upload = {
      id: "active",
      type: "upload",
      status: "in-progress",
      name: "x.txt",
      basedir: "",
      remoteKey: "x.txt",
      loaded: 0,
      total: 1,
    } as TransferTask;
    const paused = {
      ...upload,
      id: "paused",
      status: "paused",
      remoteKey: "y.txt",
    } as TransferTask;
    mockQueueTasks = [upload, paused];
    mockAuthFetch.mockResolvedValue(storageResponse(1_000_000_000));

    const { rerender } = render(<SidebarStorage />);
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(1));

    mockQueueTasks = [{ ...upload, status: "completed" }, paused];
    rerender(<SidebarStorage />);
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));
  });
});
