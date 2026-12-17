import { vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import LoginDialog from "../../LoginDialog";
import { strings, translate } from "../strings";

const mockLogin = vi.fn();
const mockAuthFetch = vi.fn();

vi.mock("../auth", () => ({
  useAuth: () => ({ login: mockLogin, logout: vi.fn(), username: null }),
  authFetch: (...args: unknown[]) => mockAuthFetch(...args),
  utf8ToBase64: (value: string) => {
    const bytes = new TextEncoder().encode(value);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary);
  },
}));

beforeEach(() => {
  mockLogin.mockReset();
  mockAuthFetch.mockReset();
});

describe("LoginDialog", () => {
  test("空账号密码不提交", () => {
    render(<LoginDialog />);
    fireEvent.click(screen.getByText(strings.login));
    expect(mockAuthFetch).not.toHaveBeenCalled();
  });

  test("登录成功只记录用户名，不保存凭据", async () => {
    mockAuthFetch.mockResolvedValue({ ok: true, status: 200 } as unknown as Response);
    render(<LoginDialog />);

    fireEvent.change(screen.getByLabelText(strings.username), { target: { value: "user" } });
    fireEvent.change(screen.getByLabelText(strings.password), { target: { value: "pass" } });
    fireEvent.click(screen.getByText(strings.login));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith("user"));
    expect(mockAuthFetch).toHaveBeenCalledWith(
      "/api/session",
      expect.objectContaining({ method: "POST" })
    );
    expect(localStorage.length).toBe(0);
  });

  test("凭据错误显示提示", async () => {
    mockAuthFetch.mockResolvedValue({ ok: false, status: 401 } as unknown as Response);
    render(<LoginDialog />);

    fireEvent.change(screen.getByLabelText(strings.username), { target: { value: "user" } });
    fireEvent.change(screen.getByLabelText(strings.password), { target: { value: "bad" } });
    fireEvent.click(screen.getByText(strings.login));

    await waitFor(() =>
      expect(screen.getByText(translate("wrongCredentials"))).toBeInTheDocument()
    );
    expect(mockLogin).not.toHaveBeenCalled();
  });

  test("网络错误显示提示", async () => {
    mockAuthFetch.mockRejectedValue(new Error("network"));
    render(<LoginDialog />);

    fireEvent.change(screen.getByLabelText(strings.username), { target: { value: "user" } });
    fireEvent.change(screen.getByLabelText(strings.password), { target: { value: "pass" } });
    fireEvent.click(screen.getByText(strings.login));

    await waitFor(() =>
      expect(screen.getByText(translate("networkError"))).toBeInTheDocument()
    );
  });

  test("有回跳地址时提示登录后返回", () => {
    window.history.replaceState(null, "", "/?next=%2Fwebdav%2Fdocs%2F");
    try {
      render(<LoginDialog />);
      expect(
        screen.getByText(translate("loginReturnHint"))
      ).toBeInTheDocument();
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });
});
