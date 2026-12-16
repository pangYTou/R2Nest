import { vi, type Mock } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

import SidebarStorage from "../../SidebarStorage";
import { authFetch } from "../auth";
import { notifyStorageUsageChanged } from "../storageEvents";

vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return { ...actual, authFetch: vi.fn() };
});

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
});
