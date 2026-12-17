import { useRef, useState } from "react";
import { strings } from "./app/strings";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";

function ConfirmDialog({
  open,
  title,
  message,
  confirmText = strings.ok,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmText?: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  // 关闭时调用方通常会把数据置空；退场动画期间仍要显示最后一次打开时的文案，
  // 否则“将删除 N 项”会在面板消失前跳成 0。
  const contentRef = useRef({ title, message, confirmText });
  if (open) {
    contentRef.current = { title, message, confirmText };
  }
  const content = open ? { title, message, confirmText } : contentRef.current;

  const handleConfirm = async () => {
    // 用 ref 同步上锁：双击时第二次点击发生在重新渲染之前，单靠 state 挡不住。
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onConfirm();
    } catch {
      // 提交失败由调用方负责提示；这里只负责结束提交中状态。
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
      <DialogTitle>{content.title}</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ whiteSpace: "pre-line" }}>
          {content.message}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        {/* 打开时焦点落在「取消」——破坏性确认场景下回车不误触 */}
        <Button autoFocus onClick={onClose} disabled={submitting}>
          {strings.cancel}
        </Button>
        <Button
          color="error"
          variant="contained"
          onClick={() => void handleConfirm()}
          disabled={submitting}
        >
          {content.confirmText}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default ConfirmDialog;
