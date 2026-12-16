import { useEffect, useRef, useState } from "react";
import { Box, Typography } from "@mui/material";
import { authFetch } from "./app/auth";
import { translate, strings } from "./app/strings";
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
    ["pending", "in-progress", "paused"].includes(task.status)
  ).length;
  const previousActive = useRef(active);

  useEffect(() => {
    let canceled = false;
    const load = async () => {
      try {
        const response = await authFetch("/api/storage");
        if (!response.ok) return;
        const data = (await response.json()) as StorageStatus;
        if (!canceled) setStatus(data);
      } catch {
        // The sidebar widget stays hidden when storage status is unavailable.
      }
    };
    void load();
    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    if (previousActive.current > 0 && active === 0) {
      authFetch("/api/storage")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data) setStatus(data as StorageStatus);
        })
        .catch(() => {});
    }
    previousActive.current = active;
  }, [active]);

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
