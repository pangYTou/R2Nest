import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { notifySessionCleared } from "./sessionEvents";

export type AuthStatus = "checking" | "authenticated" | "anonymous";

// 旧版本把用户名和密码明文放在 localStorage；升级后主动移除遗留副本。
// 会话现在只存在于服务端下发的 HttpOnly cookie 中，JavaScript 读不到。
const LEGACY_STORAGE_KEY = "flaredrive.auth";
export function purgeLegacyStoredCredentials() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // 隐私模式 / 存储不可用时忽略
  }
}
purgeLegacyStoredCredentials();

// 相对路径 API 请求的基址:Web 端保持空串(请求同源相对路径)。
let apiBase = "";

export function setApiBase(base: string) {
  apiBase = (base || "").replace(/\/+$/, "");
}

export function getApiBase() {
  return apiBase || window.location.origin;
}

let currentUsername: string | null = null;
let currentStatus: AuthStatus = "checking";
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function publish(username: string | null, status: AuthStatus) {
  if (currentUsername === username && currentStatus === status) return;
  currentUsername = username;
  currentStatus = status;
  emit();
}

export function getSessionUsername() {
  return currentUsername;
}

export function getAuthStatus() {
  return currentStatus;
}

/** 服务端校验/刷新会话成功后调用；只保存显示用的用户名，不保存密码。 */
export function setSessionUsername(username: string) {
  publish(username, "authenticated");
}

/** 清空网页端会话状态并通知订阅者（传输队列、缩略图缓存等）。 */
export function clearSession() {
  currentUsername = null;
  currentStatus = "anonymous";
  emit();
  notifySessionCleared();
}

// 组件测试用：模拟全新的页面加载（等待会话校验的初始状态）。
export function __resetAuthForTests() {
  currentUsername = null;
  currentStatus = "checking";
  sessionCheck = null;
  emit();
}

export function utf8ToBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function resolveApiUrl(input: RequestInfo | URL) {
  return apiBase && typeof input === "string" && input.startsWith("/")
    ? apiBase + input
    : input;
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
) {
  const headers = new Headers(init.headers || {});
  // Lets /webdav keep serving the file manager when the WebDAV mount switch is off.
  // Header name is kept for compatibility with cached pages from before the rename.
  headers.set("X-Davflare-UI", "1");

  const response = await fetch(resolveApiUrl(input), {
    credentials: "same-origin",
    ...init,
    headers,
  });
  if (response.status === 401) clearSession();
  return response;
}

let sessionCheck: Promise<void> | null = null;

function checkSession() {
  if (currentStatus !== "checking") return Promise.resolve();
  if (sessionCheck) return sessionCheck;

  sessionCheck = (async () => {
    try {
      const response = await authFetch("/api/session");
      if (response.ok) {
        const body = (await response.json().catch(() => null)) as {
          username?: unknown;
        } | null;
        if (body && typeof body.username === "string" && body.username) {
          setSessionUsername(body.username);
          return;
        }
      }
      // 401 已由 authFetch 清理；其它失败也保持为未登录，避免卡在 checking。
      if (response.status !== 401) clearSession();
    } catch {
      clearSession();
    }
  })();
  return sessionCheck;
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

interface AuthContextValue {
  username: string | null;
  status: AuthStatus;
  login: (username: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  username: null,
  status: "anonymous",
  login: () => {},
  logout: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(() => ({
    username: currentUsername,
    status: currentStatus,
  }));

  useEffect(
    () =>
      subscribeAuth(() => {
        setState({ username: currentUsername, status: currentStatus });
      }),
    []
  );

  useEffect(() => {
    if (currentStatus === "checking") void checkSession();
  }, []);

  const login = useCallback((username: string) => {
    setSessionUsername(username);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authFetch("/api/session", { method: "DELETE" });
    } catch {
      // cookie 清除请求失败时仍结束本地会话，避免界面继续显示已登录。
    } finally {
      clearSession();
    }
  }, []);

  const value = useMemo(
    () => ({
      username: state.username,
      status: state.status,
      login,
      logout,
    }),
    [state, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
