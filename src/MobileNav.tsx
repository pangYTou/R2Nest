import React, { useState } from "react";
import { Box, CircularProgress, Menu, MenuItem, Paper, Typography } from "@mui/material";
import {
  CloudUpload as CloudUploadIcon,
  CreateNewFolder as CreateNewFolderIcon,
  Folder as FolderIcon,
} from "@mui/icons-material";

import { useTransferQueue } from "./app/transferQueue";
import { strings } from "./app/strings";
import { MOTION, Z_INDEX } from "./app/theme";

function NavButton({
  icon,
  label,
  onClick,
  active = false,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  active?: boolean;
  badge?: React.ReactNode;
}) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      sx={{
        flex: 1,
        border: "none",
        background: "transparent",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.25,
        py: 0.75,
        minHeight: 56,
        cursor: "pointer",
        color: active ? "primary.main" : "text.secondary",
        "&:active .nav-icon": {
          transform: "scale(1.08)",
        },
        "& .nav-icon": {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 40,
          height: 28,
          borderRadius: 999,
          transition: `transform ${MOTION.base}ms ${MOTION.spring}`,
          ...(active ? { backgroundColor: "action.selected" } : {}),
        },
        "@media (prefers-reduced-motion: reduce)": {
          "&:active .nav-icon": { transform: "none" },
          "& .nav-icon": { transition: "none" },
        },
      }}
    >
      <Box className="nav-icon">{badge ?? icon}</Box>
      <Typography variant="caption" sx={{ fontWeight: 600, lineHeight: 1.2 }}>
        {label}
      </Typography>
    </Box>
  );
}

function MobileNav({
  visible,
  filesActive = false,
  onGoFiles,
  onUploadFile,
  onUploadFolder,
  onCreateFolder,
}: {
  visible: boolean;
  filesActive?: boolean;
  onGoFiles: () => void;
  onUploadFile: () => void;
  onUploadFolder: () => void;
  onCreateFolder: () => void;
}) {
  const [uploadAnchor, setUploadAnchor] = useState<null | HTMLElement>(null);
  const transferQueue = useTransferQueue();

  if (!visible) return null;

  const uploads = transferQueue.filter((task) => task.type === "upload");
  // 进度环只反映进行中（含等待/暂停）的上传；已完成的旧任务不能计入分子/分母，
  // 否则此前的历史任务会把新上传的百分比算歪。
  const activeUploadTasks = uploads.filter((task) =>
    ["pending", "in-progress", "paused"].includes(task.status)
  );
  const activeUploads = activeUploadTasks.length;
  const total = activeUploadTasks.reduce((sum, task) => sum + task.total, 0);
  const loaded = activeUploadTasks.reduce((sum, task) => sum + task.loaded, 0);
  const overallPercent =
    activeUploads > 0 && total > 0 ? Math.round((loaded / total) * 100) : 0;

  // 有任务进行中时，上传 tab 图标换成分进度环
  const uploadIcon =
    activeUploads > 0 ? (
      <Box sx={{ position: "relative", width: 24, height: 24 }}>
        <CircularProgress
          variant="determinate"
          value={overallPercent}
          size={30}
          thickness={3.5}
          sx={{ position: "absolute", left: -3, top: -3 }}
        />
        <CloudUploadIcon sx={{ fontSize: 20, position: "absolute", left: 2, top: 2 }} />
      </Box>
    ) : (
      <CloudUploadIcon />
    );

  return (
    <>
      <Paper
        elevation={0}
        sx={{
          display: { xs: "block", sm: "none" },
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: Z_INDEX.mobileNav,
          borderTop: "1px solid",
          borderColor: "divider",
          backgroundColor: "background.paper",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "stretch" }}>
          <NavButton
            icon={<FolderIcon />}
            label={strings.files}
            active={filesActive}
            onClick={onGoFiles}
          />
          <NavButton
            icon={<CloudUploadIcon />}
            label={strings.upload}
            badge={uploadIcon}
            onClick={(event) => setUploadAnchor(event.currentTarget)}
          />
          <NavButton
            icon={<CreateNewFolderIcon />}
            label={strings.createFolder}
            onClick={onCreateFolder}
          />
        </Box>
      </Paper>
      <Menu
        anchorEl={uploadAnchor}
        open={Boolean(uploadAnchor)}
        onClose={() => setUploadAnchor(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        transformOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <MenuItem
          onClick={() => {
            setUploadAnchor(null);
            onUploadFile();
          }}
        >
          {strings.uploadFile}
        </MenuItem>
        <MenuItem
          onClick={() => {
            setUploadAnchor(null);
            onUploadFolder();
          }}
        >
          {strings.uploadFolder}
        </MenuItem>
      </Menu>
    </>
  );
}

export default MobileNav;
