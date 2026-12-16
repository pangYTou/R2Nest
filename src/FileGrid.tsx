import React, { useRef } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import {
  Box,
  Checkbox,
  Grid,
  IconButton,
  List,
  ListItemButton,
  Skeleton,
  Tooltip,
  Typography,
} from "@mui/material";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import DownloadIcon from "@mui/icons-material/Download";
import ShareIcon from "@mui/icons-material/Share";
import DeleteIcon from "@mui/icons-material/Delete";

import AuthThumbnail, { LazyThumbnail } from "./AuthThumbnail";
import MimeIcon from "./MimeIcon";
import { ViewMode } from "./app/prefs";
import { fileIconKind } from "./app/preview";
import { MOTION, Z_INDEX, warmShadow } from "./app/theme";
import { strings, translate } from "./app/strings";
import { canLazyThumbnail } from "./app/lazyThumbnail";
import { FileItem } from "./app/types";
import {
  formatDateTime,
  formatRelativeDateTime,
  humanReadableSize,
  isDirectory,
} from "./app/utils";

// 搜索命中高亮：纯文本拆分（React 转义，天然防 XSS），命中片段用主色加粗
function highlightName(name: string, query?: string): React.ReactNode {
  const q = (query || "").trim().toLowerCase();
  if (!q) return name;
  const lower = name.toLowerCase();
  if (!lower.includes(q)) return name;
  const nodes: React.ReactNode[] = [];
  let pos = 0;
  let index = lower.indexOf(q);
  let key = 0;
  while (index >= 0) {
    if (index > pos) nodes.push(name.slice(pos, index));
    nodes.push(
      <Box
        component="mark"
        key={key}
        sx={{
          backgroundColor: "transparent",
          color: "primary.main",
          fontWeight: 800,
          padding: 0,
        }}
      >
        {name.slice(index, index + q.length)}
      </Box>
    );
    key += 1;
    pos = index + q.length;
    index = lower.indexOf(q, pos);
  }
  if (pos < name.length) nodes.push(name.slice(pos));
  return nodes;
}

interface FileGridProps {
  files: FileItem[];
  view: ViewMode;
  folderCounts?: Record<string, number>;
  selectedKeys: string[];
  dimmedKeys?: ReadonlySet<string>;
  focusedKey?: string | null;
  highlight?: string;
  onToggleSelect: (key: string, event?: { shiftKey?: boolean }) => void;
  onNavigate: (key: string) => void;
  onOpen: (key: string) => void;
  onOpenMenu: (
    position: { clientX: number; clientY: number },
    file: FileItem
  ) => void;
  onDropOnFolder?: (folder: FileItem, dataTransfer: DataTransfer) => void;
  onDownload?: (file: FileItem) => void;
  onShareFile?: (file: FileItem) => void;
  onDeleteFile?: (file: FileItem) => void;
  emptyMessage?: React.ReactNode;
}

export function FileGridSkeleton({ view }: { view: ViewMode }) {
  if (view === "list") {
    return (
      <Box sx={{ px: 1.5, py: 1 }}>
        {Array.from({ length: 10 }).map((_, index) => (
          <Box
            key={index}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              py: 1,
              px: 1,
              mb: 0.75,
              mx: 0.75,
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.5,
              backgroundColor: "background.paper",
            }}
          >
            <Skeleton variant="rounded" width={20} height={20} />
            <Skeleton variant="rounded" width={32} height={32} />
            <Skeleton variant="text" sx={{ flex: 1 }} height={22} />
            <Skeleton variant="text" width={72} height={18} />
            <Skeleton variant="text" width={140} height={18} />
          </Box>
        ))}
      </Box>
    );
  }

  return (
    <Grid container spacing={1.5} sx={{ padding: 2 }}>
      {Array.from({ length: 12 }).map((_, index) => (
        <Grid key={index} size={{ xs: 6, sm: 4, md: 3, lg: 2 }}>
          <Box
            sx={{
              height: 166,
              borderRadius: 1.5,
              border: "1px solid",
              borderColor: "divider",
              backgroundColor: "background.paper",
              p: 1,
              display: "flex",
              flexDirection: "column",
              gap: 1,
            }}
          >
            <Skeleton variant="rounded" height={96} />
            <Skeleton variant="text" width="80%" />
            <Skeleton variant="text" width="45%" />
          </Box>
        </Grid>
      ))}
    </Grid>
  );
}

function FileGrid({
  files,
  view,
  folderCounts,
  selectedKeys,
  dimmedKeys,
  focusedKey,
  highlight,
  onToggleSelect,
  onNavigate,
  onOpen,
  onOpenMenu,
  onDropOnFolder,
  onDownload,
  onShareFile,
  onDeleteFile,
  emptyMessage,
}: FileGridProps) {
  const theme = useTheme();
  const isSelected = (file: FileItem) => selectedKeys.includes(file.key);
  // roving tabindex：活动项（焦点项；无焦点时首项）可 Tab 到达，其余 -1
  const rovingTabIndex = (file: FileItem, index: number) => {
    if (focusedKey) return focusedKey === file.key ? 0 : -1;
    return index === 0 ? 0 : -1;
  };
  const folderMeta = (file: FileItem) => {
    const count = folderCounts?.[file.key];
    if (typeof count === "number") return `${count} ${strings.folderItems}`;
    return strings.folderLabel;
  };

  const openMenu = (
    event: { clientX: number; clientY: number; preventDefault?: () => void },
    file: FileItem
  ) => {
    event.preventDefault?.();
    onOpenMenu({ clientX: event.clientX, clientY: event.clientY }, file);
  };

  const pointer = useRef({ x: 0, y: 0, dragging: false });

  const markPointer = (event: { clientX: number; clientY: number }) => {
    pointer.current = { x: event.clientX, y: event.clientY, dragging: false };
  };

  const beginDrag = (event: React.DragEvent, file: FileItem) => {
    pointer.current.dragging = true;
    // 多选状态下拖动任一选中项 = 整组移动；单拖为旧格式（纯 key）
    const group =
      selectedKeys.includes(file.key) && selectedKeys.length > 1
        ? selectedKeys
        : [file.key];
    event.dataTransfer.setData("application/x-flaredrive", JSON.stringify(group));
    event.dataTransfer.effectAllowed = "move";
  };

  const clickItem = (file: FileItem, event?: React.MouseEvent) => {
    if (pointer.current.dragging) return;
    // Ctrl/Cmd+Click 切换选择，Shift+Click 范围选择（不触发打开/进入）
    if (event && (event.shiftKey || event.metaKey || event.ctrlKey)) {
      onToggleSelect(file.key, event);
      return;
    }
    if (isDirectory(file)) onNavigate(file.key);
    else onOpen(file.key);
  };

  const checkbox = (file: FileItem, overlay: boolean) => (
    <Checkbox
      size="small"
      className={overlay ? "grid-check" : "list-check"}
      checked={isSelected(file)}
      inputProps={{ "aria-label": translate("selectFileLabel", { name: file.name }) }}
      onPointerDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onToggleSelect(file.key, event);
      }}
      sx={
        overlay
          ? {
              position: "absolute",
              top: 4,
              left: 4,
              zIndex: Z_INDEX.cardOverlay,
              p: 0.5,
              borderRadius: 1,
              color: "text.secondary",
            }
          : { ml: -0.5, color: "text.secondary" }
      }
    />
  );

  const moreButton = (file: FileItem, corner?: "tile") => {
    const handle = (event: React.MouseEvent) => {
      event.stopPropagation();
      event.preventDefault();
      onOpenMenu({ clientX: event.clientX, clientY: event.clientY }, file);
    };

    const button = (
      <IconButton
        size="small"
        aria-label={translate("fileActionsLabel", { name: file.name })}
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={handle}
        sx={{
          width: "100%",
          height: "100%",
          minWidth: 0,
          padding: 0,
          margin: 0,
          borderRadius: 1,
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          "& .MuiSvgIcon-root": {
            fontSize: 20,
            display: "block",
            margin: 0,
          },
        }}
      >
        <MoreHorizIcon />
      </IconButton>
    );

    if (corner !== "tile") {
      return (
        <Box
          sx={{
            width: 40,
            height: 40,
            flexShrink: 0,
            position: "relative",
            zIndex: Z_INDEX.cardOverlay,
            pointerEvents: "auto",
          }}
          onPointerDown={(event) => event.stopPropagation()}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={handle}
        >
          {button}
        </Box>
      );
    }

    return (
      <Box
        className="tile-more"
        sx={{
          position: "absolute",
          top: 4,
          right: 4,
          zIndex: Z_INDEX.cardOverlay,
          width: 30,
          height: 30,
          boxSizing: "border-box",
          pointerEvents: "auto",
          backgroundColor: alpha(theme.palette.background.paper, 0.9),
          borderRadius: 1,
          color: "text.secondary",
        }}
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={handle}
      >
        {button}
      </Box>
    );
  };

  const folderDrop = (file: FileItem) =>
    isDirectory(file) && onDropOnFolder
      ? {
          onDragOver: (event: React.DragEvent) => {
            event.preventDefault();
            event.stopPropagation();
          },
          onDrop: (event: React.DragEvent) => {
            event.preventDefault();
            event.stopPropagation();
            onDropOnFolder(file, event.dataTransfer);
          },
        }
      : {};

  // 网格卡片 hover/focus 浮现的快捷操作（触屏设备隐藏，走 ⋯ 菜单）
  const quickActions = (file: FileItem) => {
    if (!onDownload && !onShareFile && !onDeleteFile) return null;
    const stop = (event: React.SyntheticEvent) => event.stopPropagation();
    const actionButton = (
      label: string,
      icon: React.ReactNode,
      handler: ((file: FileItem) => void) | undefined,
      color?: "error"
    ) =>
      handler ? (
        <Tooltip title={label} key={label}>
          <IconButton
            size="small"
            aria-label={`${file.name} ${label}`}
            color={color}
            onPointerDown={stop}
            onMouseDown={stop}
            onClick={(event) => {
              stop(event);
              handler(file);
            }}
            sx={{ "& .MuiSvgIcon-root": { fontSize: 16 } }}
          >
            {icon}
          </IconButton>
        </Tooltip>
      ) : null;

    return (
      <Box
        className="quick-actions-bar"
        sx={{
          position: "absolute",
          bottom: 6,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          alignItems: "center",
          zIndex: Z_INDEX.cardOverlay,
          backgroundColor: alpha(theme.palette.background.paper, 0.96),
          borderRadius: "999px",
          padding: "1px 4px",
          boxShadow: (t) =>
            warmShadow(t.palette.mode === "dark", "0 2px 10px", 0.16),
          opacity: 0,
          pointerEvents: "none",
          ".file-card:hover &, .file-card:focus-within &": {
            opacity: 1,
            pointerEvents: "auto",
          },
          transition: `opacity ${MOTION.fast}ms ease`,
        }}
        onPointerDown={stop}
        onClick={stop}
      >
        {actionButton(strings.download, <DownloadIcon />, onDownload)}
        {actionButton(strings.share, <ShareIcon />, onShareFile)}
        {actionButton(strings.delete, <DeleteIcon />, onDeleteFile, "error")}
      </Box>
    );
  };

  const itemList = (file: FileItem, index: number) => (
    <ListItemButton
      component="div"
      className="file-card"
      role="option"
      aria-selected={isSelected(file)}
      tabIndex={rovingTabIndex(file, index)}
      selected={isSelected(file)}
      data-file-key={file.key}
      onPointerDown={markPointer}
      onClick={(event) => clickItem(file, event)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") clickItem(file);
        if (event.key === " ") event.preventDefault();
      }}
      onContextMenu={(event) => openMenu(event, file)}
      draggable
      onDragStart={(event) => beginDrag(event, file)}
      {...folderDrop(file)}
      sx={{
        userSelect: "none",
        py: 0.5,
        px: 1,
        mx: 1.5,
        mb: 0.75,
        minHeight: 48,
        borderRadius: 1.5,
        gap: 0.5,
        border: "1px solid",
        borderColor: "divider",
        backgroundColor: "background.paper",
        opacity: dimmedKeys?.has(file.key) ? 0.5 : 1,
        "&.Mui-selected": {
          backgroundColor: "action.selected",
          borderColor: "primary.main",
        },
        "&.Mui-selected:hover": {
          backgroundColor: "action.selected",
        },
        "&:hover": {
          borderColor: (t) => alpha(t.palette.primary.main, 0.35),
        },
        ...(focusedKey === file.key
          ? {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: -1,
            }
          : {}),
      }}
    >
      {checkbox(file, false)}
      <Box
        sx={{
          width: 32,
          height: 32,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        {thumbnail(file, 28)}
      </Box>
      <Typography
        noWrap
        title={file.name}
        sx={{
          flex: 1,
          minWidth: 0,
          fontWeight: 600,
          fontSize: "0.875rem",
          userSelect: "none",
          pointerEvents: "auto",
        }}
      >
        {highlightName(file.name, highlight)}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{
          width: 88,
          flexShrink: 0,
          textAlign: "right",
          display: { xs: "none", sm: "block" },
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {isDirectory(file) ? folderMeta(file) : humanReadableSize(file.size)}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        title={formatDateTime(file.uploaded)}
        sx={{
          width: 168,
          flexShrink: 0,
          textAlign: "right",
          display: { xs: "none", md: "block" },
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {formatRelativeDateTime(file.uploaded)}
      </Typography>
      {moreButton(file)}
    </ListItemButton>
  );

  const itemTile = (file: FileItem, index: number) => (
    <Box
      className="file-card"
      role="gridcell"
      aria-selected={isSelected(file)}
      tabIndex={rovingTabIndex(file, index)}
      data-file-key={file.key}
      onPointerDown={markPointer}
      onClick={(event) => clickItem(file, event)}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter") clickItem(file);
      }}
      onContextMenu={(event) => openMenu(event, file)}
      draggable
      onDragStart={(event) => beginDrag(event, file)}
      {...folderDrop(file)}
      sx={{
        position: "relative",
        isolation: "isolate",
        overflow: "visible",
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        padding: 1,
        cursor: "pointer",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 1.5,
        backgroundColor: isSelected(file)
          ? "action.selected"
          : "background.paper",
        opacity: dimmedKeys?.has(file.key) ? 0.5 : 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        userSelect: "none",
        transition: `background-color ${MOTION.fast}ms ease, box-shadow ${MOTION.fast}ms ease, border-color ${MOTION.fast}ms ease`,
        ...(isSelected(file) ? { borderColor: "primary.main" } : {}),
        "&:hover": {
          borderColor: (t) => alpha(t.palette.primary.main, 0.35),
          boxShadow: (t) =>
            warmShadow(t.palette.mode === "dark", "0 6px 18px", 0.08),
        },
        "& .grid-check, & .tile-more": {
          opacity: 0,
          pointerEvents: "none",
          transition: `opacity ${MOTION.fast}ms ease`,
        },
        "&:hover .grid-check, &:focus-within .grid-check, &[aria-selected='true'] .grid-check, &:hover .tile-more, &:focus-within .tile-more, &[aria-selected='true'] .tile-more":
          {
            opacity: 1,
            pointerEvents: "auto",
          },
        "@media (hover: none)": {
          "& .grid-check, & .tile-more": {
            opacity: 1,
            pointerEvents: "auto",
          },
          "& .quick-actions-bar": {
            display: "none",
          },
        },
        "&:focus": {
          outline: "none",
        },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 2,
        },
        ...(focusedKey === file.key
          ? {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: 2,
            }
          : {}),
      }}
    >
      <Box
        className="tile-wrap"
        sx={{
          position: "relative",
          width: "100%",
          height: 96,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 1.25,
          backgroundColor: "action.hover",
          overflow: "hidden",
        }}
      >
        <Box
          className="tile-thumb"
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {thumbnail(file, 56)}
        </Box>
        {quickActions(file)}
        {checkbox(file, true)}
        {moreButton(file, "tile")}
      </Box>
      <Typography
        variant="body2"
        sx={{
          mt: 1,
          fontWeight: 600,
          width: "100%",
          textAlign: "left",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          lineHeight: 1.4,
        }}
        title={file.name}
      >
        {highlightName(file.name, highlight)}
      </Typography>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ mt: 0.25, textAlign: "left" }}
      >
        {isDirectory(file) ? folderMeta(file) : humanReadableSize(file.size)}
      </Typography>
    </Box>
  );

  if (files.length === 0) return <>{emptyMessage}</>;

  if (view === "list") {
    return (
      <Box sx={{ pb: { xs: "136px", sm: "72px" } }}>
        <Box
          sx={{
            display: { xs: "none", sm: "flex" },
            alignItems: "center",
            gap: 0.5,
            px: 2.75,
            py: 0.75,
            position: "sticky",
            top: 0,
            zIndex: Z_INDEX.listHeader,
            backgroundColor: "background.default",
            borderBottom: "1px solid",
            borderColor: "divider",
            color: "text.secondary",
          }}
        >
          <Box sx={{ width: 42 }} />
          <Box sx={{ width: 32 }} />
          <Typography variant="caption" sx={{ flex: 1, fontWeight: 700 }}>
            {strings.colName}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              width: 88,
              textAlign: "right",
              fontWeight: 700,
              display: { xs: "none", sm: "block" },
            }}
          >
            {strings.colSize}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              width: 168,
              textAlign: "right",
              fontWeight: 700,
              display: { xs: "none", md: "block" },
            }}
          >
            {strings.colDate}
          </Typography>
          <Box sx={{ width: 40 }} />
        </Box>
        <List disablePadding role="listbox" aria-label={strings.files} sx={{ pt: 1 }}>
          {files.map((file, index) => (
            <React.Fragment key={file.key}>{itemList(file, index)}</React.Fragment>
          ))}
        </List>
      </Box>
    );
  }

  return (
    <Grid
      container
      role="grid"
      aria-label={strings.files}
      spacing={1.5}
      sx={{
        padding: 2,
        paddingBottom: { xs: "136px", sm: "72px" },
        overflow: "visible",
      }}
    >
      {files.map((file, index) => (
        <Grid
          key={file.key}
          role="row"
          size={{ xs: 6, sm: 4, md: 3, lg: 2 }}
          sx={{ display: "flex", overflow: "visible" }}
        >
          {itemTile(file, index)}
        </Grid>
      ))}
    </Grid>
  );
}

function thumbnail(file: FileItem, size: number) {
  const kind = fileIconKind({
    name: file.name,
    contentType: file.contentType,
    isDir: file.isDir,
  });
  // 视频统一按类型显示播放图标，不使用缩略图覆盖：部分视频的首帧为空/透明，
  // 会露出透明棋盘格，导致类型图标被遮住。
  if (kind !== "video" && file.thumbnail) {
    return (
      <AuthThumbnail
        digest={file.thumbnail}
        name={file.name}
        contentType={file.contentType}
        size={size}
      />
    );
  }
  // WebDAV 等途径上传、没有预生成缩略图的小图：浏览器里懒生成（#149）
  if (canLazyThumbnail(file)) return <LazyThumbnail file={file} size={size} />;
  return <MimeIcon contentType={file.contentType} name={file.name} />;
}

// 浅比较 props：Main 侧回调均为 useCallback、emptyMessage 已 useMemo，
// 对话框/菜单等无关状态更新时跳过整表重渲染。
export default React.memo(FileGrid);
