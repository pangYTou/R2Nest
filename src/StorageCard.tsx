import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { authFetch } from "./app/auth";
import { notifyStorageUsageChanged } from "./app/storageEvents";
import { strings, translate } from "./app/strings";

type StorageStatus = {
  usedBytes: number;
  reservedBytes: number;
  limitBytes: number | null;
  pendingOperations: number;
  failedOperations: number;
  incompleteUploads: number;
};
const GB = 1_000_000_000;

export default function StorageCard() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [limit, setLimit] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const load = async (
    patch?: Record<string, unknown>,
    syncSidebar = false
  ) => {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const response = await authFetch(
        "/api/storage",
        patch
          ? {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(patch),
            }
          : undefined
      );
      if (!response.ok) throw new Error(await response.text());
      const next: StorageStatus = await response.json();
      setStatus(next);
      setLimit(next.limitBytes === null ? "" : String(next.limitBytes / GB));
      setSaved(Boolean(patch && "limitBytes" in patch));
      if (syncSidebar) {
        // 保存上限 / 重新统计 / 恢复等会改变存储状态，通知侧栏同步刷新，
        // 不要等到整页刷新后才显示新的用量或上限。
        notifyStorageUsageChanged();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);
  const bytes = limit.trim() === "" ? null : Math.round(Number(limit) * GB);
  const invalid =
    bytes !== null && (!Number.isSafeInteger(bytes) || bytes <= 0);
  const occupied = status ? status.usedBytes + status.reservedBytes : 0;
  const percent = status?.limitBytes
    ? (occupied / status.limitBytes) * 100
    : 0;

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        mb: 2,
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 1.5,
        backgroundColor: "background.paper",
      }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {strings.storageTitle}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, mb: 2 }}>
        {strings.storageHint}
      </Typography>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {saved && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {strings.storageSaved}
        </Alert>
      )}
      {status && (
        <>
          <Typography sx={{ fontSize: 14 }}>
            {translate("storageUsage", {
              used: (status.usedBytes / GB).toFixed(3),
              total:
                status.limitBytes === null
                  ? "∞"
                  : (status.limitBytes / GB).toFixed(3),
            })}
            <Box component="span" sx={{ color: "text.secondary" }}>
              {" "}
              · {strings.storageReserved} {(status.reservedBytes / GB).toFixed(3)} GB
            </Box>
          </Typography>
          {status.limitBytes !== null && (
            <LinearProgress
              aria-label={strings.storageUsed}
              variant="determinate"
              value={Math.min(100, percent)}
              sx={{
                my: 1.25,
                height: 6,
                borderRadius: 999,
                backgroundColor: "divider",
              }}
            />
          )}
          {percent >= 90 && (
            <Alert severity="warning" sx={{ my: 1 }}>
              {strings.storageWarning}
            </Alert>
          )}
          {(status.pendingOperations > 0 || status.incompleteUploads > 0) && (
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {strings.storagePending}: {status.pendingOperations} ·{" "}
              {strings.storageUploads}: {status.incompleteUploads}
            </Typography>
          )}
        </>
      )}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2 }}>
        <TextField
          label={strings.storageLimit}
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          size="small"
          type="number"
          error={invalid}
          helperText={strings.storageUnlimited}
          disabled={busy}
          slotProps={{ htmlInput: { min: 0, step: "any" } }}
          sx={{ minWidth: { sm: 220 } }}
        />
        <Button
          variant="contained"
          disabled={busy || !status || invalid}
          onClick={() => void load({ limitBytes: bytes }, true)}
        >
          {strings.save}
        </Button>
        <Button disabled={busy} onClick={() => void load(undefined, true)}>
          {strings.refresh}
        </Button>
        <Button
          disabled={busy || !status || status.pendingOperations > 0}
          onClick={() => void load({ action: "recount" }, true)}
        >
          {strings.storageRecount}
        </Button>
        {status &&
          (status.failedOperations > 0 || status.incompleteUploads > 0) && (
            <Button
              color="error"
              disabled={busy || status.pendingOperations > status.failedOperations}
              onClick={() => {
                if (window.confirm(strings.storageRecoverConfirm)) {
                  void load({ action: "recover" }, true);
                }
              }}
            >
              {strings.storageRecover}
            </Button>
          )}
      </Stack>
    </Box>
  );
}
