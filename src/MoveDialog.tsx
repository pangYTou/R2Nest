/* eslint-disable react-hooks/exhaustive-deps */
import { useEffect, useRef, useState } from "react";
import { strings } from "./app/strings";
import {
  Box,
  Breadcrumbs,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Link,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import HomeIcon from "@mui/icons-material/Home";
import FolderIcon from "@mui/icons-material/Folder";

import { fetchPath } from "./app/transfer";
import { FileItem } from "./app/types";
import { isDirectory } from "./app/utils";

function normalizeDir(path: string) {
  return path.replace(/\/+$/, "");
}

function MoveDialog({
  open,
  sourceKeys,
  onClose,
  onMove,
  onError,
}: {
  open: boolean;
  sourceKeys: string[];
  onClose: () => void;
  onMove: (destination: string) => void | Promise<void>;
  onError: (error: Error) => void;
}) {
  const [cwd, setCwd] = useState("");
  const [folders, setFolders] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const requestIdRef = useRef(0);
  const submittingRef = useRef(false);

  const load = async (path: string) => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const items = await fetchPath(path);
      // 快速切换目录时，只采用最后一次请求的结果。
      if (requestId !== requestIdRef.current) return;
      setFolders(items.filter((item) => isDirectory(item)));
    } catch (error) {
      if (requestId === requestIdRef.current) onError(error as Error);
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setCwd("");
      setFolders([]);
      submittingRef.current = false;
      setSubmitting(false);
      void load("");
    } else {
      // 关闭后到达的响应不再写回。
      requestIdRef.current += 1;
      setLoading(false);
    }
  }, [open]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    []
  );

  const navigate = (path: string) => {
    if (submittingRef.current) return;
    // 禁用态在个别浏览器/测试环境仍可能派发 click；这里再拦一道，绝不进入
    // 源文件夹自身或其子孙目录（把文件夹移进自己会被服务端拒绝）。
    if (isInsideSource(path)) return;
    setCwd(path);
    void load(path);
  };

  const parts = cwd.replace(/\/$/, "").split("/").filter(Boolean);

  /** 目标目录是某个源文件夹自身或它的子孙目录。 */
  const isInsideSource = (path: string) => {
    const destination = normalizeDir(path);
    return sourceKeys.some((key) => {
      const source = normalizeDir(key);
      if (!source) return false;
      return destination === source || destination.startsWith(`${source}/`);
    });
  };

  /** 目标仍是源条目的当前父目录（移动过去等于没动）。 */
  const isSameParent = (path: string) => {
    const destination = normalizeDir(path);
    return sourceKeys.some((key) => {
      const normalized = normalizeDir(key);
      const name = normalized.split("/").pop() ?? "";
      return normalizeDir(normalized.slice(0, normalized.length - name.length)) === destination;
    });
  };

  const targetBlocked = isSameParent(cwd) || isInsideSource(cwd);

  const handleMove = async () => {
    if (submittingRef.current || targetBlocked) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onMove(cwd);
    } catch (error) {
      onError(error as Error);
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
      maxWidth="sm"
    >
      <DialogTitle>{strings.chooseTargetFolder}</DialogTitle>
      <DialogContent>
        <Breadcrumbs separator="›" sx={{ paddingY: 1 }}>
          <Button size="small" onClick={() => navigate("")}>
            <HomeIcon fontSize="small" />
          </Button>
          {parts.map((part, index) =>
            index === parts.length - 1 ? (
              <Typography key={index} color="text.primary">
                {part}
              </Typography>
            ) : (
              <Link
                key={index}
                component="button"
                onClick={() =>
                  navigate(parts.slice(0, index + 1).join("/") + "/")
                }
              >
                {part}
              </Link>
            )
          )}
        </Breadcrumbs>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", padding: 3 }}>
            <CircularProgress />
          </Box>
        ) : folders.length === 0 ? (
          <Typography sx={{ textAlign: "center" }} color="text.secondary">
            {strings.noSubFolders}
          </Typography>
        ) : (
          <List>
            {folders.map((folder) => {
              const folderPath = `${normalizeDir(folder.key)}/`;
              return (
                <ListItemButton
                  key={folder.key}
                  disabled={submitting || isInsideSource(folderPath)}
                  onClick={() => navigate(folderPath)}
                >
                  <ListItemIcon>
                    <FolderIcon />
                  </ListItemIcon>
                  <ListItemText primary={folder.name} />
                </ListItemButton>
              );
            })}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {strings.cancel}
        </Button>
        <Button
          variant="contained"
          disabled={targetBlocked || submitting}
          onClick={() => void handleMove()}
        >
          {strings.moveHere}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default MoveDialog;
