// 会话结束（主动退出登录、401 自动清理凭据）广播。
// 独立成不依赖 auth 的小模块：队列/剪贴板等订阅者不必直接引入 auth，
// 也避免在只 mock 了 useAuth/authFetch 的测试里解析不到 auth 的其它导出。
const listeners = new Set<() => void>();

export function subscribeSessionCleared(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySessionCleared(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // 一个订阅者失败不影响其他订阅者
    }
  }
}
