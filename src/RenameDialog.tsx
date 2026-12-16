import React, { useEffect, useRef, useState } from "react";
import { strings, translate } from "./app/strings";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from "@mui/material";
import { extensionChanged } from "./app/utils";

function RenameDialog({
  open,
  currentName,
  existingNames = [],
  isDirectory = false,
  onClose,
  onSubmit,
}: {
  open: boolean;
  currentName: string;
  /** 当前目录中除自身以外的已有名称；命中时不允许提交 */
  existingNames?: string[];
  /** 文件夹没有「扩展名」概念，不展示扩展名警告 */
  isDirectory?: boolean;
  onClose: () => void;
  /** 返回非空字符串表示提交失败（在对话框内展示），成功后由调用方关闭 */
  onSubmit: (name: string) => Promise<string | void> | string | void;
}) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setName(currentName);
      setError(null);
      setSubmitting(false);
      submittingRef.current = false;
    }
  }, [open, currentName]);

  const trimmed = name.trim();
  const showExtensionWarning =
    open &&
    !isDirectory &&
    currentName !== "" &&
    trimmed !== "" &&
    trimmed !== currentName &&
    extensionChanged(currentName, trimmed);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!trimmed) {
      setError(translate("nameEmpty"));
      return;
    }
    if (trimmed.includes("/")) {
      setError(translate("nameNoSlash"));
      return;
    }
    if (trimmed === currentName) {
      onClose();
      return;
    }
    if (existingNames.includes(trimmed)) {
      setError(translate("nameExists"));
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await Promise.resolve(onSubmit(trimmed));
      if (typeof result === "string" && result) {
        setError(result);
      }
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : translate("requestFailed")
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submittingRef.current) onClose();
      }}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle>{strings.renameTitle}</DialogTitle>
      <form onSubmit={handleSubmit}>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            label={strings.name}
            value={name}
            disabled={submitting}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
            error={Boolean(error)}
            helperText={error}
          />
          {showExtensionWarning && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {strings.renameExtWarning}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={submitting}>
            {strings.cancel}
          </Button>
          <Button type="submit" variant="contained" disabled={submitting}>
            {strings.ok}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export default RenameDialog;
