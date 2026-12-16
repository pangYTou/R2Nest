import { vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

import AuthThumbnail from "../../AuthThumbnail";
import {
  authFetch,
  clearCredentials,
  setCredentials,
} from "../auth";
import { installThumbnailCacheCleanup } from "../thumbnailCache";

vi.mock("../auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../auth")>();
  return { ...actual, authFetch: vi.fn() };
});

const mockAuthFetch = authFetch as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  mockAuthFetch.mockReset();
  localStorage.clear();
  clearCredentials();
  setCredentials({ username: "alice", password: "p" });
});

afterEach(() => {
  clearCredentials();
  localStorage.clear();
});

describe("AuthThumbnail 预生成缩略图缓存", () => {
  test("请求失败不缓存，重新挂载会再次请求", async () => {
    mockAuthFetch.mockResolvedValue({ ok: false, status: 404 } as unknown as Response);
    const first = render(
      <AuthThumbnail digest="missing" name="a.png" contentType="image/png" size={32} />
    );
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(1));
    first.unmount();

    render(<AuthThumbnail digest="missing" name="a.png" contentType="image/png" size={32} />);
    await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));
  });

  test("退出登录清空缓存并释放 objectURL，之后可重新加载", async () => {
    installThumbnailCacheCleanup();
    let n = 0;
    const createObjectURL = vi.fn(() => `blob:pregen-${++n}`);
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeObjectURL as typeof URL.revokeObjectURL;
    try {
      mockAuthFetch.mockResolvedValue({
        ok: true,
        status: 200,
        blob: async () => new Blob(["png"], { type: "image/png" }),
      } as unknown as Response);

      const first = render(
        <AuthThumbnail digest="ok" name="a.png" contentType="image/png" size={48} />
      );
      await waitFor(() => expect(screen.getByAltText("a.png")).toBeInTheDocument());
      expect(createObjectURL).toHaveBeenCalledTimes(1);

      act(() => clearCredentials());
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith("blob:pregen-1"));
      first.unmount();

      // 重新登录后再打开同一个缩略图：缓存已清空，必须重新请求。
      setCredentials({ username: "alice", password: "p" });
      render(<AuthThumbnail digest="ok" name="a.png" contentType="image/png" size={48} />);
      await waitFor(() => expect(mockAuthFetch).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(2));
    } finally {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });
});
