// 侧栏存储用量刷新：删除 / 恢复 / 彻底删除 / 复制等会改变占用的操作完成后，
// 通知已挂载的用量组件重新拉取，而不是等到下次整页刷新。
const listeners = new Set<() => void>();
let scheduled = false;

export function subscribeStorageUsageChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 通知所有订阅者重新统计存储用量；同一轮事件里多次调用合并成一次。 */
export function notifyStorageUsageChanged(): void {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // 一个订阅者失败不影响其他订阅者
      }
    }
  });
}

/** 仅测试用：清空订阅者。 */
export function __resetStorageUsageListenersForTests(): void {
  listeners.clear();
  scheduled = false;
}
