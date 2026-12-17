import { vi } from "vitest";
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";

import {
  AuthProvider,
  __resetAuthForTests,
  authFetch,
  clearSession,
  getAuthStatus,
  getSessionUsername,
  purgeLegacyStoredCredentials,
  setSessionUsername,
  subscribeAuth,
  useAuth,
  utf8ToBase64,
} from "../auth";

const originalFetch = global.fetch;

beforeEach(() => {
  localStorage.clear();
  __resetAuthForTests();
  vi.restoreAllMocks();
});

afterEach(() => {
  global.fetch = originalFetch;
  __resetAuthForTests();
  localStorage.clear();
});

function mockFetchResponse(response: Response) {
  const fetchMock = vi.fn(async () => response);
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe("auth / session state", () => {
  test("初始状态为检查中，且不会写入 localStorage", () => {
    expect(getAuthStatus()).toBe("checking");
    expect(getSessionUsername()).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  test("setSessionUsername 只记录用户名并通知订阅者", () => {
    setSessionUsername("user");
    expect(getAuthStatus()).toBe("authenticated");
    expect(getSessionUsername()).toBe("user");
    expect(localStorage.length).toBe(0);
  });

  test("clearSession 清空状态并通知订阅者", () => {
    setSessionUsername("user");
    const listener = vi.fn();
    const unsubscribe = subscribeAuth(listener);
    clearSession();
    expect(getAuthStatus()).toBe("anonymous");
    expect(getSessionUsername()).toBeNull();
    expect(listener).toHaveBeenCalled();
    unsubscribe();
  });

  test("purgeLegacyStoredCredentials 移除旧版本明文凭据", () => {
    localStorage.setItem(
      "flaredrive.auth",
      JSON.stringify({ username: "user", password: "pass" })
    );
    purgeLegacyStoredCredentials();
    expect(localStorage.getItem("flaredrive.auth")).toBeNull();
  });

  test("utf8ToBase64 支持非 ASCII 用户名", () => {
    expect(utf8ToBase64("用户:密码")).toBe("55So5oi3OuWvhueggQ==");
  });
});

describe("auth / authFetch", () => {
  test("携带 cookie 和 UI 标识，不附加 Authorization", async () => {
    setSessionUsername("user");
    const fetchMock = mockFetchResponse(new Response(null, { status: 200 }));

    await authFetch("/api/keys", { headers: { "X-Test": "1" } });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit
    ];
    expect(url).toBe("/api/keys");
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("X-Test")).toBe("1");
    expect(headers.get("X-Davflare-UI")).toBe("1");
    expect(init.credentials).toBe("same-origin");
  });

  test("401 清除网页会话", async () => {
    setSessionUsername("user");
    mockFetchResponse(new Response(null, { status: 401 }));

    const res = await authFetch("/api/keys");
    expect(res.status).toBe(401);
    expect(getAuthStatus()).toBe("anonymous");
    expect(getSessionUsername()).toBeNull();
  });
});

describe("auth / AuthProvider", () => {
  test("从 /api/session 恢复已有会话", async () => {
    const fetchMock = mockFetchResponse(
      new Response(JSON.stringify({ username: "user" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.username).toBe("user"));
    expect(result.current.status).toBe("authenticated");
    expect(getAuthStatus()).toBe("authenticated");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit
    ];
    expect(url).toBe("/api/session");
    expect((init.headers as Headers).get("X-Davflare-UI")).toBe("1");
    expect(init.credentials).toBe("same-origin");
    expect(localStorage.length).toBe(0);
  });

  test("会话检查失败时显示登录界面", async () => {
    mockFetchResponse(new Response(null, { status: 401 }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    expect(result.current.username).toBeNull();
  });

  test("login 更新用户名，logout 调用服务端并清空状态", async () => {
    setSessionUsername("initial");
    const fetchMock = mockFetchResponse(new Response(null, { status: 204 }));
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <AuthProvider>{children}</AuthProvider>
    );
    const { result } = renderHook(() => useAuth(), { wrapper });

    act(() => result.current.login("user"));
    expect(result.current.username).toBe("user");
    expect(localStorage.length).toBe(0);

    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.username).toBeNull();
    expect(result.current.status).toBe("anonymous");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit
    ];
    expect(url).toBe("/api/session");
    expect(init.method).toBe("DELETE");
  });
});
