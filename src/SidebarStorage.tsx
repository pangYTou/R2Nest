import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { authFetch, getAuthStatus, subscribeAuth } from "./app/auth";
import { translate, strings } from "./app/strings";
import { subscribeStorageUsageChanged } from "./app/storageEvents";
import { useTransferQueue } from "./app/transferQueue";

type StorageStatus = {
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number | null;
};

const GB = 1_000_000_000;

export default function SidebarStorage() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const queue = useTransferQueue();
  const active = queue.filter((task) =>
    // 与 Main 一致：暂停的任务不应阻止后续上传完成时刷新容量。
    ["pending", "in-progress"].includes(task.status)
  ).length;
  const previousActive = useRef(active);
  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    try {
      const response = await authFetch("/api/storage");
      if (!response.ok) return;
      const data = (await response.json()) as StorageStatus;
      // 只采用最新一次请求，避免晚到的旧用量覆盖删除后的新值。
      if (mountedRef.current && seq === loadSeqRef.current) setStatus(data);
    } catch {
      // The sidebar widget stays hidden when storage status is unavailable.
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void load();
    // 无会话时首次挂载会得到 401；登录/重新登录后（auth 状态变为 authenticated）
    // 必须再拉一次，否则侧栏容量在首次会话里一直是空的。退出登录不触发重拉，
    // 避免 401 -> clearSession -> 再次请求的循环。
    const unsubscribeAuth = subscribeAuth(() => {
      if (getAuthStatus() === "authenticated") {
        void load();
      } else {
        // 作废注销前在途的请求，避免旧用量晚到后重新显示。
        loadSeqRef.current += 1;
        setStatus(null);
      }
    });
    // 删除 / 恢复 / 彻底删除等操作完成后刷新，不必等上传队列或整页重载。
    const unsubscribe = subscribeStorageUsageChanged(() => {
      void load();
    });
    return () => {
      mountedRef.current = false;
      unsubscribeAuth();
      unsubscribe();
    };
  }, [load]);

  useEffect(() => {
    if (previousActive.current > 0 && active === 0) {
      void load();
    }
    previousActive.current = active;
  }, [active, load]);

  if (!status) return null;

  const used = status.usedBytes + status.reservedBytes;
  const percent =
    status.limitBytes && status.limitBytes > 0
      ? Math.min(100, Math.round((used / status.limitBytes) * 100))
      : 0;

  return (
    <Box
      sx={{
        px: 1.25,
        py: 1.25,
        mb: 1,
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2.5,
        backgroundColor: "background.default",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          mb: status.limitBytes !== null ? 1 : 0.75,
        }}
      >
        <Typography
          sx={{ fontSize: 12, color: "text.secondary", fontWeight: 600 }}
        >
          {strings.storageTitle}
        </Typography>
        {status.limitBytes !== null && (
          <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
            {percent}%
          </Typography>
        )}
      </Box>
      {status.limitBytes !== null && (
        <Box
          sx={{
            height: 4,
            borderRadius: 999,
            backgroundColor: "divider",
            overflow: "hidden",
          }}
        >
          <Box
            sx={{
              width: `${percent}%`,
              height: "100%",
              backgroundColor: "primary.main",
              borderRadius: "inherit",
            }}
          />
        </Box>
      )}
      <Typography
        sx={{ fontSize: 11, color: "text.secondary", mt: 1, lineHeight: 1.5 }}
      >
        {status.limitBytes !== null
          ? translate("storageUsage", {
              used: (used / GB).toFixed(2),
              total: (status.limitBytes / GB).toFixed(2),
            })
          : `${strings.storageUsed} ${(used / GB).toFixed(2)} GB`}
      </Typography>
    </Box>
  );
}
