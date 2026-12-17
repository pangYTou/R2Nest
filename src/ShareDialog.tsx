/* eslint-disable react-hooks/exhaustive-deps */
import { useEffect, useRef, useState } from "react";
import { strings, translate } from "./app/strings";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormHelperText,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import type { MenuProps } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import ShareQrButton from "./ShareQrButton";
import {
  CUSTOM_EXPIRY_DEFAULT,
  CUSTOM_EXPIRY_LIMITS,
  createShare,
  customExpiryToIso,
  customExpiryTotalMinutes,
  formatShareClipboard,
  listShares,
  revokeShare,
  shareExpiryView,
} from "./app/share";
import type { CreateShareOptions } from "./app/share";
import { NotifyFn } from "./app/notify";
import { FileItem, ShareInfo } from "./app/types";
import { errorMessage, formatDateTime, formatRelativeDateTime } from "./app/utils";

const DAY_OPTIONS = Array.from(
  { length: CUSTOM_EXPIRY_LIMITS.days + 1 },
  (_, index) => String(index)
);
const HOUR_OPTIONS = Array.from(
  { length: CUSTOM_EXPIRY_LIMITS.hours + 1 },
  (_, index) => String(index)
);
const MINUTE_OPTIONS = Array.from(
  { length: CUSTOM_EXPIRY_LIMITS.minutes + 1 },
  (_, index) => String(index)
);

// 日/时/分下拉：限制菜单高度并让其从选择框正下方展开，避免长列表把菜单顶到选择框上方。
const UNIT_MENU_PROPS: Partial<MenuProps> = {
  anchorOrigin: { vertical: "bottom", horizontal: "left" },
  transformOrigin: { vertical: "top", horizontal: "left" },
  slotProps: {
    paper: {
      sx: {
        mt: 0.5,
        width: 88,
        maxHeight: 240,
      },
    },
  },
};
const UNIT_MENU_ITEM_SX = {
  minHeight: 32,
  py: 0.5,
  fontSize: "0.875rem",
};

function ExpiryUnitSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <FormControl size="small" sx={{ minWidth: 80 }}>
      <Select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputProps={{ "aria-label": label }}
        MenuProps={UNIT_MENU_PROPS}
      >
        {options.map((option) => (
          <MenuItem key={option} value={option} sx={UNIT_MENU_ITEM_SX}>
            {option}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

function ShareDialog({
  open,
  file,
  onClose,
  onExited,
  onNotify,
}: {
  open: boolean;
  file: FileItem | null;
  onClose: () => void;
  /** Dialog 退场动画完成后再清理目标文件，避免标题在面板消失前变空 */
  onExited?: () => void;
  onNotify: NotifyFn;
}) {
  const [expiry, setExpiry] = useState<string>("never");
  const [customDays, setCustomDays] = useState(String(CUSTOM_EXPIRY_DEFAULT.days));
  const [customHours, setCustomHours] = useState(String(CUSTOM_EXPIRY_DEFAULT.hours));
  const [customMinutes, setCustomMinutes] = useState(String(CUSTOM_EXPIRY_DEFAULT.minutes));
  const [extractCode, setExtractCode] = useState("");
  const [shares, setShares] = useState<ShareInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const activeKeyRef = useRef<string | null>(null);
  const refreshSeqRef = useRef(0);

  const refresh = async (targetKey?: string) => {
    const key = targetKey ?? activeKeyRef.current;
    if (!key) return;
    const seq = ++refreshSeqRef.current;
    try {
      const all = await listShares();
      // 用户已切到别的文件（或又发起了一次刷新）：晚到的旧列表直接丢弃。
      if (seq !== refreshSeqRef.current || activeKeyRef.current !== key) return;
      setShares(all.filter((share) => share.key === key));
    } catch (error) {
      if (seq !== refreshSeqRef.current || activeKeyRef.current !== key) return;
      onNotify(errorMessage(error), "error");
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (open && file) {
      activeKeyRef.current = file.key;
      // 使上一个文件尚未返回的分享列表请求失效。
      refreshSeqRef.current += 1;
      setShares([]);
      setExpiry("never");
      setCustomDays(String(CUSTOM_EXPIRY_DEFAULT.days));
      setCustomHours(String(CUSTOM_EXPIRY_DEFAULT.hours));
      setCustomMinutes(String(CUSTOM_EXPIRY_DEFAULT.minutes));
      setExtractCode("");
      void refresh(file.key);
    } else {
      activeKeyRef.current = null;
      refreshSeqRef.current += 1;
    }
  }, [open, file]);

  const handleCreate = async () => {
    if (!file) return;
    const options: CreateShareOptions = {};
    if (expiry === "custom") {
      const expiresAt = customExpiryToIso(
        Number(customDays),
        Number(customHours),
        Number(customMinutes)
      );
      if (!expiresAt) {
        onNotify(translate("expiryDurationInvalid"), "error");
        return;
      }
      options.expiresAt = expiresAt;
    } else if (expiry !== "never") {
      options.expiresInHours = Number(expiry);
    }
    const code = extractCode.trim();
    if (code && /[^0-9]/.test(code)) {
      onNotify(translate("extractCodeDigitsOnly"), "error");
      return;
    }
    if (code && !/^[0-9]{4,8}$/.test(code)) {
      onNotify(translate("extractCodeInvalid"), "error");
      return;
    }
    if (code) options.extractCode = code;
    setLoading(true);
    try {
      const created = await createShare(file.key, options);
      await refresh(file.key);
      onNotify(translate("shareLinkCreated"), "success");
      try {
        await navigator.clipboard.writeText(formatShareClipboard(created));
      } catch {
        // ignore; user can still copy from the list
      }
    } catch (error) {
      onNotify(errorMessage(error), "error");
    } finally {
      setLoading(false);
    }
  };

  const copy = async (share: ShareInfo) => {
    try {
      await navigator.clipboard.writeText(formatShareClipboard(share));
      onNotify(translate("linkCopied"), "success");
    } catch {
      onNotify(translate("copyFailed2"), "error");
    }
  };

  const customDurationError =
    expiry === "custom" &&
    customExpiryTotalMinutes(
      Number(customDays),
      Number(customHours),
      Number(customMinutes)
    ) === null
      ? translate("expiryDurationInvalid")
      : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      slotProps={{ transition: { onExited } }}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>{translate("shareOf", { name: file?.name ?? "" })}</DialogTitle>
      <DialogContent>
        {/* MUI v7 在 DialogTitle 之后会把 DialogContent 的 padding-top 清零，而
            外框的浮动 label 会伸到输入框上方 9px。这里必须留出顶部空间，否则
            「有效期」会被 DialogContent 的 overflow-y:auto 裁掉一半。 */}
        <Stack spacing={2} sx={{ pt: 2 }}>
          <FormControl fullWidth>
            <InputLabel id="share-expiry-label">{strings.expiry}</InputLabel>
            <Select
              id="share-expiry"
              labelId="share-expiry-label"
              value={expiry}
              label={strings.expiry}
              onChange={(event) => setExpiry(event.target.value)}
            >
              <MenuItem value="never">{strings.apiNever}</MenuItem>
              <MenuItem value="24">{strings.apiExpiry1d}</MenuItem>
              <MenuItem value="168">{strings.apiExpiry7d}</MenuItem>
              <MenuItem value="720">{strings.apiExpiry30d}</MenuItem>
              <MenuItem value="custom">{strings.apiExpiryCustom}</MenuItem>
            </Select>
          </FormControl>
          {expiry === "custom" && (
            <Box>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}
              >
                <ExpiryUnitSelect
                  label={strings.expiryDay}
                  value={customDays}
                  onChange={setCustomDays}
                  options={DAY_OPTIONS}
                />
                <Typography variant="body2" color="text.secondary">
                  {strings.expiryDay}
                </Typography>
                <ExpiryUnitSelect
                  label={strings.expiryHour}
                  value={customHours}
                  onChange={setCustomHours}
                  options={HOUR_OPTIONS}
                />
                <Typography variant="body2" color="text.secondary">
                  {strings.expiryHour}
                </Typography>
                <ExpiryUnitSelect
                  label={strings.expiryMinute}
                  value={customMinutes}
                  onChange={setCustomMinutes}
                  options={MINUTE_OPTIONS}
                />
                <Typography variant="body2" color="text.secondary">
                  {strings.expiryMinute}
                </Typography>
              </Stack>
              {customDurationError && (
                <FormHelperText error>{customDurationError}</FormHelperText>
              )}
            </Box>
          )}
          <TextField
            fullWidth
            label={strings.extractCodeOptional}
            placeholder={strings.extractCodeHint}
            value={extractCode}
            onChange={(event) => setExtractCode(event.target.value)}
          />
          <Button
            variant="contained"
            disabled={!file || loading || Boolean(customDurationError)}
            onClick={handleCreate}
          >
            {strings.createShareLink}
          </Button>

          {shares.length > 0 && (
            <Box>
              <Typography variant="subtitle2">{strings.existingShare}</Typography>
              <List>
                {shares.map((share) => {
                  const expiry = shareExpiryView(share.expiresAt);
                  return (
                  <ListItem
                    key={share.token}
                    alignItems="flex-start"
                    sx={{
                      display: "block",
                      px: 0,
                      py: 1.25,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <ListItemText
                      primary={
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ flexWrap: "wrap", rowGap: 0.5, alignItems: "center" }}
                        >
                          <Chip
                            size="small"
                            color={expiry?.urgent ? "warning" : "default"}
                            label={expiry ? expiry.label : strings.shareNeverExpires}
                          />
                          {share.createdAt && (
                            <Tooltip title={formatDateTime(share.createdAt)} enterDelay={400}>
                              <Chip
                                size="small"
                                label={translate("shareCreatedAt", {
                                  time: formatRelativeDateTime(share.createdAt),
                                })}
                              />
                            </Tooltip>
                          )}
                          {share.extractCode && (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={`${strings.extractCode} ${share.extractCode}`}
                            />
                          )}
                        </Stack>
                      }
                      secondary={share.url}
                      secondaryTypographyProps={{
                        sx: { wordBreak: "break-all", pr: 0 },
                      }}
                    />
                    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                      <ShareQrButton url={share.url} />
                      <Button
                        type="button"
                        size="small"
                        startIcon={<ContentCopyIcon />}
                        onClick={(event) => {
                          event.stopPropagation();
                          copy(share);
                        }}
                      >
                        {strings.copy}
                      </Button>
                      <Button
                        type="button"
                        size="small"
                        color="error"
                        onClick={async (event) => {
                          event.stopPropagation();
                          event.preventDefault();
                          try {
                            await revokeShare(share.token);
                            setShares((prev) =>
                              prev.filter((item) => item.token !== share.token)
                            );
                            onNotify(translate("shareLinkRevoked"), "success");
                          } catch (error) {
                            onNotify(errorMessage(error), "error");
                            await refresh();
                          }
                        }}
                      >
                        {strings.revoke}
                      </Button>
                    </Stack>
                  </ListItem>
                  );
                })}
              </List>
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{strings.close}</Button>
      </DialogActions>
    </Dialog>
  );
}

export default ShareDialog;
