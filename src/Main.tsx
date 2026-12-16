import { isPreviewable } from "./app/preview";
import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Box, Button, CircularProgress, Stack, Typography } from "@mui/material";
import {
  FolderOpen as FolderOpenIcon,
  SearchOff as SearchOffIcon,
} from "@mui/icons-material";

import ConfirmDialog from "./ConfirmDialog";
import CreateFolderDialog from "./CreateFolderDialog";
import EmptyState from "./EmptyState";
import FileActionSheet, { FileAction } from "./FileActionSheet";
import FileGrid, { FileGridSkeleton } from "./FileGrid";
import FileInfoSidebar from "./FileInfoSidebar";
import MobileNav from "./MobileNav";
import MoveDialog from "./MoveDialog";
import MultiSelectToolbar from "./MultiSelectToolbar";
import PathBar, { SearchScope } from "./PathBar";
import RenameDialog from "./RenameDialog";
import ShareDialog from "./ShareDialog";
import SharesView from "./SharesView";
import SettingsView from "./SettingsView";
import TrashView from "./TrashView";
import { useClipboard } from "./app/clipboard";
import { NotifyFn } from "./app/notify";
import { Route } from "./app/route";
import { SortPref, ThemeModePreference, ViewMode } from "./app/prefs";
import { Z_INDEX, warmShadow } from "./app/theme";
import { strings, translate } from "./app/strings";
import {
  createFolder,
  downloadFolderArchive,
  downloadSelectionArchive,
  downloadFile,
  openFile,
  selectDirectoryFiles,
} from "./app/transfer";
import { useUploadInputs } from "./app/useUploadInputs";
import { invalidateFolderCounts } from "./app/folderCounts";
import { useDragDropUpload } from "./app/useDragDropUpload";
import { useFolderCounts } from "./app/useFolderCounts";
import { useFolderListing } from "./app/useFolderListing";
import { useKeyboardShortcuts } from "./app/useKeyboardShortcuts";
import { useMultiSelect } from "./app/useMultiSelect";
import { FileItem } from "./app/types";
import { errorMessage } from "./app/utils";
import { useFileOperations } from "./app/useFileOperations";
import { useListingStats, useVisibleFiles } from "./app/useVisibleFiles";

// 重组件按需加载：只有真正打开预览时才拉取对应 chunk
const PreviewDialog = lazy(() => import("./PreviewDialog"));

function Main({
  themeMode,
  onThemeModeChange,
  search,
  onSearchChange,
  onNotify,
  view,
  onViewChange,
  sort,
  onSortChange,
  route,
  navigate,
  onContentScroll,
}: {
  themeMode?: ThemeModePreference;
  onThemeModeChange?: (mode: ThemeModePreference) => void;
  search: string;
  onSearchChange: (search: string) => void;
  onNotify: NotifyFn;
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  sort: SortPref;
  onSortChange: (sort: SortPref) => void;
  route: Route;
  navigate: (route: Route) => void;
  onContentScroll?: (scrolled: boolean) => void;
}) {
  const {
    clipboard,
    copy: copyToClipboard,
    cut: cutToClipboard,
    clear: clearClipboard,
  } = useClipboard();

  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchScope, setSearchScope] = useState<SearchScope>("folder");
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    file: FileItem;
  } | null>(null);
  const [renameTarget, setRenameTarget] = useState<FileItem | null>(null);
  const [shareTarget, setShareTarget] = useState<FileItem | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const shareOpenRef = useRef(shareOpen);
  shareOpenRef.current = shareOpen;
  const [detailsFile, setDetailsFile] = useState<FileItem | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [moveTarget, setMoveTarget] = useState<string[] | null>(null);
  const lastFolderPath = useRef("");

  // 分享面板的 open 与 file 分开：关闭时只关面板、保留 file 直到退场动画结束，
  // 避免标题里的文件名先于面板消失。
  const openShareDialog = (file: FileItem) => {
    setShareTarget(file);
    setShareOpen(true);
  };

  // 跨 hook 的桥接：useFolderListing 在选择/计数 hook 之前声明，
  // 通过 ref 转发其回调到后声明的 setter。
  const folderCountsSetterRef = useRef<
    (update: (prev: Record<string, number>) => Record<string, number>) => void
  >(() => {});
  const clearSelectionRef = useRef<() => void>(() => {});
  const onListingLoaded = useCallback(
    (path: string, count: number) => {
      folderCountsSetterRef.current((prev) => ({ ...prev, [path]: count }));
    },
    []
  );
  const onListingChanged = useCallback(() => {
    clearSelectionRef.current();
  }, []);
  const clearSelection = useCallback(() => {
    clearSelectionRef.current();
  }, []);

  const cwd = route.kind === "folder" ? route.path : lastFolderPath.current;

  const {
    files,
    listingPending,
    isGlobalSearch,
    loadListing,
    searchHasMore,
    loadMoreSentinelRef,
  } = useFolderListing({
    route,
    cwd,
    debouncedSearch,
    searchScope,
    onNotify,
    onListingLoaded,
    onListingChanged,
  });

  const { transferQueue, takenForCwd, enqueueToDir } = useUploadInputs({
    cwd,
    files,
  });

  useEffect(() => {
    if (route.kind === "folder") lastFolderPath.current = route.path;
  }, [route]);

  const handleContentScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      onContentScroll?.(event.currentTarget.scrollTop > 8);
    },
    [onContentScroll]
  );

  useEffect(() => {
    setSearchScope(cwd ? "folder" : "global");
  }, [cwd]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (search.trim() && route.kind !== "folder") {
      navigate({ kind: "folder", path: lastFolderPath.current });
    }
  }, [navigate, route.kind, search]);

  const activeUploads = transferQueue.filter(
    (task) =>
      task.type === "upload" &&
      // 暂停的任务不会继续推进；若把它算在这里，其它上传完成后
      // activeUploads 永远回不到 0，目录列表和计数就不会刷新。
      ["pending", "in-progress"].includes(task.status)
  ).length;
  const previousActive = useRef(0);

  useEffect(() => {
    if (previousActive.current > 0 && activeUploads === 0) {
      // 上传（含新建目录）会让目标目录的直接子项数变化；清掉这些目录的计数缓存，
      // 并触发可见文件夹重新计数。任务全部结束后只做一次。
      const dirs = transferQueue
        .filter((task) => task.type === "upload")
        .map((task) => task.basedir);
      // 队列里还留着任务时只清目标目录；任务已被清掉（如完成后点了清除）
      // 时无从得知目标，整份失效更稳妥。
      if (dirs.length) invalidateFolderCounts(dirs);
      else invalidateFolderCounts();
      loadListing();
    }
    previousActive.current = activeUploads;
  }, [activeUploads, loadListing, transferQueue]);

  const { visibleFiles } = useVisibleFiles({
    files,
    sort,
    debouncedSearch,
    searchScope,
  });

  const listingStats = useListingStats(visibleFiles);

  const {
    selectedKeys,
    setSelectedKeys,
    focusedKey,
    setFocusedKey,
    toggleSelect,
    selectAll,
    jumpFocused,
    moveFocused,
  } = useMultiSelect(visibleFiles);

  useEffect(() => {
    setFocusedKey(null);
  }, [cwd, route.kind, setFocusedKey]);

  const { folderCounts, setFolderCounts } = useFolderCounts({
    active: route.kind === "folder" && !isGlobalSearch,
    visibleFiles,
  });
  folderCountsSetterRef.current = setFolderCounts;
  clearSelectionRef.current = () => setSelectedKeys([]);

  useEffect(() => {
    if (focusedKey && !visibleFiles.some((file) => file.key === focusedKey)) {
      setFocusedKey(null);
    }
  }, [focusedKey, setFocusedKey, visibleFiles]);

  // 换目录、换视图或搜索条件变化后立即清空多选，避免对一个已经不可见的
  // 列表继续执行删除/移动等批量操作。登出则由下面的可见性裁剪和列表清空处理。
  useEffect(() => {
    setSelectedKeys([]);
  }, [cwd, route.kind, debouncedSearch, searchScope, setSelectedKeys]);

  // 列表刷新后只保留仍在可见列表中的选择（例如外部删除、登出清空列表）。
  useEffect(() => {
    setSelectedKeys((prev) => {
      if (!prev.length) return prev;
      const visible = new Set(visibleFiles.map((file) => file.key));
      const next = prev.filter((key) => visible.has(key));
      return next.length === prev.length ? prev : next;
    });
  }, [visibleFiles, setSelectedKeys]);

  const navigateFolder = useCallback(
    (path: string) => {
      setDebouncedSearch("");
      const normalized = path && !path.endsWith("/") ? `${path}/` : path;
      navigate({ kind: "folder", path: normalized });
      if (search) onSearchChange("");
    },
    [navigate, onSearchChange, search]
  );

  const handleOpenMenu = useCallback(
    (position: { clientX: number; clientY: number }, file: FileItem) => {
      setContextMenu({
        x: position.clientX,
        y: position.clientY,
        file,
      });
    },
    []
  );

  const handleOpen = useCallback(
    (key: string) => {
      const file = files.find((item) => item.key === key);
      if (!file) return;
      if (isPreviewable(file)) {
        setPreviewFile(file);
      } else {
        openFile(key).catch((error) => onNotify(errorMessage(error), "error"));
      }
    },
    [files, onNotify]
  );

  const previewSiblings = useMemo(() => {
    if (!previewFile) return [];
    const parent = previewFile.key.includes("/")
      ? previewFile.key.slice(0, previewFile.key.lastIndexOf("/"))
      : "";
    return visibleFiles.filter(
      (item) =>
        !item.isDir &&
        isPreviewable(item) &&
        (item.key.includes("/")
          ? item.key.slice(0, item.key.lastIndexOf("/"))
          : "") === parent
    );
  }, [previewFile, visibleFiles]);

  // 重命名目标同目录下的其它名称：用于在对话框里先行拦截重名。
  // 全盘搜索时 files 可能只是部分结果，服务端还会用 Overwrite: F 兜底。
  const renameSiblingNames = useMemo(() => {
    if (!renameTarget) return [];
    const parent = renameTarget.key.slice(
      0,
      renameTarget.key.length - renameTarget.name.length
    );
    return files
      .filter((item) => {
        if (item.key === renameTarget.key) return false;
        const itemParent = item.key.slice(0, item.key.length - item.name.length);
        return itemParent === parent;
      })
      .map((item) => item.name);
  }, [files, renameTarget]);

  const enqueueToCwd = useCallback(
    (incoming: File[]) => enqueueToDir(incoming, cwd, takenForCwd),
    [cwd, enqueueToDir, takenForCwd]
  );

  useKeyboardShortcuts({
    route,
    visibleFiles,
    selectedKeys,
    focusedKey,
    setSelectedKeys: clearSelection,
    setFocusedKey,
    jumpFocused,
    moveFocused,
    toggleSelect,
    selectAll,
    navigateFolder,
    onOpen: handleOpen,
    onRename: setRenameTarget,
    onDetails: setDetailsFile,
    onDelete: setConfirmDelete,
  });

  const dropActive = useDragDropUpload({
    active: route.kind === "folder",
    enqueueToCwd,
  });

  const handleContextAction = useCallback(
    async (action: FileAction, file: FileItem) => {
      setContextMenu(null);
      try {
        if (action === "open") {
          if (file.isDir) navigateFolder(file.key);
          else handleOpen(file.key);
        } else if (action === "download") {
          if (file.isDir) await downloadFolderArchive(file.key);
          else await downloadFile(file.key);
        } else if (action === "details") {
          setDetailsFile(file);
        } else if (action === "rename") {
          window.setTimeout(() => setRenameTarget(file), 50);
        } else if (action === "move") {
          window.setTimeout(() => setMoveTarget([file.key]), 50);
        } else if (action === "delete") {
          window.setTimeout(() => setConfirmDelete([file.key]), 50);
        } else if (action === "share") {
          window.setTimeout(() => openShareDialog(file), 50);
        } else if (action === "copy") {
          copyToClipboard([file.key]);
          onNotify(translate("copiedToClipboard"), "success");
        } else if (action === "cut") {
          cutToClipboard([file.key]);
          onNotify(translate("cutToClipboard"), "success");
        }
      } catch (error) {
        onNotify(errorMessage(error), "error");
      }
    },
    [copyToClipboard, cutToClipboard, handleOpen, navigateFolder, onNotify]
  );

  const {
    handleRenameSubmit,
    handleConfirmDelete,
    handlePaste,
    handleMove,
    handleDropOnFolder,
  } = useFileOperations({
    folderActive: route.kind === "folder",
    cwd,
    clipboard,
    renameTarget,
    confirmDelete,
    moveTarget,
    onNotify,
    loadListing,
    clearClipboard,
    setSelectedKeys,
    setFocusedKey,
    setPreviewFile,
    setMoveTarget,
    setConfirmDelete,
    setRenameTarget,
    enqueueToDir,
  });

  const openFilePicker = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "*/*";
    input.multiple = true;
    input.value = "";
    input.style.display = "none";
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener("focus", onWindowFocus);
      input.remove();
    };
    input.onchange = () => {
      const picked = input.files ? Array.from(input.files) : [];
      input.value = "";
      cleanup();
      if (picked.length) enqueueToCwd(picked);
    };
    // 部分浏览器支持 cancel 事件；不支持时用户在文件选择器里点取消不会触发
    // change，隐藏 input 会一直挂在 body 上。回到窗口后用焦点兜底回收。
    input.oncancel = cleanup;
    input.addEventListener("cancel", cleanup);
    const onWindowFocus = () => {
      window.setTimeout(() => {
        if (cleaned) return;
        if (!input.files || input.files.length === 0) cleanup();
      }, 200);
    };
    window.addEventListener("focus", onWindowFocus);
    document.body.appendChild(input);
    input.click();
  }, [enqueueToCwd]);

  const openFolderPicker = useCallback(async () => {
    const picked = await selectDirectoryFiles();
    if (picked.length) enqueueToCwd(picked);
  }, [enqueueToCwd]);

  const handleDownload = useCallback(
    (file: FileItem) => {
      (file.isDir
        ? downloadFolderArchive(file.key)
        : downloadFile(file.key)
      ).catch((error) => onNotify(errorMessage(error), "error"));
    },
    [onNotify]
  );

  const emptyMessage = useMemo(
    () =>
      debouncedSearch ? (
        <EmptyState
          variant="search"
          icon={<SearchOffIcon />}
          title={strings.noSearchResult}
          description={strings.noSearchResultHint}
          actions={
            <Button variant="outlined" onClick={() => onSearchChange("")}>
              {strings.clearSearch}
            </Button>
          }
        />
      ) : (
        <EmptyState
          variant="folder"
          icon={<FolderOpenIcon />}
          title={strings.noFiles}
          description={strings.noFilesHint}
          actions={
            <>
              <Button variant="contained" onClick={openFilePicker}>
                {strings.upload}
              </Button>
              <Button variant="outlined" onClick={() => setShowCreateFolder(true)}>
                {strings.createFolder}
              </Button>
            </>
          }
        />
      ),
    [debouncedSearch, onSearchChange, openFilePicker]
  );

  const cutKeys =
    clipboard?.mode === "cut" ? new Set(clipboard.keys) : undefined;
  const canPaste = Boolean(
    clipboard && clipboard.keys.length > 0 && route.kind === "folder"
  );

  return (
    <Box
      sx={{
        flexGrow: 1,
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        overflow: "hidden",
      }}
    >
      {route.kind === "folder" && (
        <PathBar
          cwd={cwd}
          onNavigate={navigateFolder}
          stats={listingStats}
          searchScope={searchScope}
          onSearchScopeChange={setSearchScope}
          searchQuery={debouncedSearch}
          view={view}
          onViewChange={onViewChange}
          sort={sort}
          onSortChange={onSortChange}
          onUploadFile={openFilePicker}
          onUploadFolder={openFolderPicker}
          onCreateFolder={() => setShowCreateFolder(true)}
          onPaste={handlePaste}
          canPaste={canPaste}
          clipboardCount={clipboard?.keys.length ?? 0}
        />
      )}

      {route.kind === "trash" && (
        <Box
          onScroll={handleContentScroll}
          sx={{ flexGrow: 1, minHeight: 0, overflowY: "auto" }}
        >
          <TrashView
            onNotify={onNotify}
            onGoFiles={() =>
              navigate({ kind: "folder", path: lastFolderPath.current })
            }
          />
        </Box>
      )}
      {route.kind === "shares" && (
        <Box
          onScroll={handleContentScroll}
          sx={{ flexGrow: 1, minHeight: 0, overflowY: "auto" }}
        >
          <SharesView
            onNotify={onNotify}
            onGoFiles={() =>
              navigate({ kind: "folder", path: lastFolderPath.current })
            }
          />
        </Box>
      )}
      {route.kind === "settings" && (
        <Box
          onScroll={handleContentScroll}
          sx={{ flexGrow: 1, minHeight: 0, overflowY: "auto" }}
        >
          <SettingsView
            themeMode={themeMode}
            onThemeModeChange={onThemeModeChange}
            onNotify={onNotify}
          />
        </Box>
      )}

      {route.kind === "folder" && (
        <>
          {listingPending ? (
            <Box sx={{ flexGrow: 1, overflowY: "auto", minHeight: 220 }}>
              <FileGridSkeleton view={view} />
            </Box>
          ) : (
            <Box
              onScroll={handleContentScroll}
              sx={{
                flexGrow: 1,
                minHeight: 0,
                overflowY: "auto",
                backgroundColor: "background.default",
                pb: { xs: 8, sm: 0 },
              }}
            >
              <FileGrid
                files={visibleFiles}
                view={view}
                folderCounts={folderCounts}
                selectedKeys={selectedKeys}
                dimmedKeys={cutKeys}
                focusedKey={focusedKey}
                highlight={debouncedSearch}
                onToggleSelect={toggleSelect}
                onNavigate={navigateFolder}
                onOpen={handleOpen}
                onOpenMenu={handleOpenMenu}
                onDropOnFolder={handleDropOnFolder}
                onDownload={handleDownload}
                onShareFile={(file) => openShareDialog(file)}
                onDeleteFile={(file) => setConfirmDelete([file.key])}
                emptyMessage={emptyMessage}
              />
              {searchHasMore && (
                <Stack
                  alignItems="center"
                  ref={loadMoreSentinelRef}
                  sx={{ padding: 2, marginBottom: "48px" }}
                >
                  <CircularProgress size={22} />
                </Stack>
              )}
              {isGlobalSearch && !searchHasMore && files.length > 0 && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", textAlign: "center", pb: 2 }}
                >
                  {strings.allLoaded}
                </Typography>
              )}
            </Box>
          )}
        </>
      )}

      <CreateFolderDialog
        open={showCreateFolder}
        onClose={() => setShowCreateFolder(false)}
        onSubmit={async (name) => {
          try {
            await createFolder(cwd, name);
            invalidateFolderCounts([cwd, `${cwd}${name}`]);
            setShowCreateFolder(false);
            onNotify(translate("folderCreated"), "success");
            await loadListing();
          } catch (error) {
            onNotify(errorMessage(error), "error");
          }
        }}
      />

      <FileActionSheet
        file={contextMenu?.file ?? null}
        anchorPosition={
          contextMenu ? { top: contextMenu.y, left: contextMenu.x } : null
        }
        onClose={() => setContextMenu(null)}
        onAction={handleContextAction}
      />

      <RenameDialog
        open={Boolean(renameTarget)}
        currentName={renameTarget?.name ?? ""}
        existingNames={renameSiblingNames}
        isDirectory={Boolean(renameTarget?.isDir)}
        onClose={() => setRenameTarget(null)}
        onSubmit={handleRenameSubmit}
      />

      <FileInfoSidebar
        open={Boolean(detailsFile)}
        file={detailsFile}
        onClose={() => setDetailsFile(null)}
        onNotify={onNotify}
        onShare={(file) => {
          setDetailsFile(null);
          openShareDialog(file);
        }}
        onRename={(file) => {
          setDetailsFile(null);
          setRenameTarget(file);
        }}
        onMove={(file) => {
          setDetailsFile(null);
          setMoveTarget([file.key]);
        }}
        onDelete={(file) => {
          setDetailsFile(null);
          setConfirmDelete([file.key]);
        }}
      />

      <ShareDialog
        open={shareOpen}
        file={shareTarget}
        onClose={() => setShareOpen(false)}
        onExited={() => {
          if (!shareOpenRef.current) setShareTarget(null);
        }}
        onNotify={onNotify}
      />

      {dropActive && route.kind === "folder" && (
        <Box
          sx={{
            position: "fixed",
            inset: 0,
            zIndex: Z_INDEX.dragOverlay,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "surface.overlay",
            border: "3px dashed",
            borderColor: "primary.main",
            pointerEvents: "none",
          }}
        >
          <Box
            sx={{
              px: 3,
              py: 2,
              borderRadius: 2,
              backgroundColor: "background.paper",
              boxShadow: (theme) =>
                warmShadow(theme.palette.mode === "dark", "0 8px 24px", 0.12),
            }}
          >
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {strings.dropToUpload}
            </Typography>
          </Box>
        </Box>
      )}

      <Suspense fallback={null}>
        <PreviewDialog
          file={previewFile}
          siblings={previewSiblings}
          onSibling={(file) => setPreviewFile(file)}
          onClose={() => setPreviewFile(null)}
          onNotify={onNotify}
          onShare={() => {
            if (previewFile) openShareDialog(previewFile);
          }}
          onRename={() => {
            if (previewFile) {
              setRenameTarget(previewFile);
              setPreviewFile(null);
            }
          }}
          onDelete={() => {
            if (previewFile) {
              setConfirmDelete([previewFile.key]);
            }
          }}
          onSaved={loadListing}
        />
      </Suspense>

      <MoveDialog
        open={Boolean(moveTarget)}
        sourceKeys={moveTarget ?? []}
        onClose={() => setMoveTarget(null)}
        onMove={handleMove}
        onError={(error) => onNotify(error.message, "error")}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={translate("confirmDeleteTitle")}
        message={translate("confirmDeleteMsg", { count: confirmDelete?.length ?? 0 })}
        confirmText={translate("confirmAction")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={handleConfirmDelete}
      />

      <MobileNav
        visible={selectedKeys.length === 0 && route.kind === "folder"}
        filesActive={route.kind === "folder"}
        onGoFiles={() =>
          navigate({ kind: "folder", path: lastFolderPath.current })
        }
        onUploadFile={openFilePicker}
        onUploadFolder={openFolderPicker}
        onCreateFolder={() => setShowCreateFolder(true)}
      />

      <MultiSelectToolbar
        selectedKeys={selectedKeys}
        onClose={() => setSelectedKeys([])}
        onSelectAll={selectAll}
        onDownload={async () => {
          if (!selectedKeys.length) return;
          try {
            const single =
              selectedKeys.length === 1
                ? files.find((file) => file.key === selectedKeys[0])
                : undefined;
            if (single?.isDir === false) {
              await downloadFile(selectedKeys[0]);
            } else if (single?.isDir) {
              await downloadFolderArchive(single.key);
            } else {
              await downloadSelectionArchive(selectedKeys, cwd);
            }
          } catch (error) {
            onNotify(errorMessage(error), "error");
          }
        }}
        onRename={() => {
          if (selectedKeys.length !== 1) return;
          const file = files.find((item) => item.key === selectedKeys[0]);
          if (file) setRenameTarget(file);
        }}
        onDelete={() => setConfirmDelete(selectedKeys)}
        onShare={() => {
          if (selectedKeys.length !== 1) return;
          const file = files.find((item) => item.key === selectedKeys[0]);
          if (file) openShareDialog(file);
        }}
        onCopy={() => {
          copyToClipboard(selectedKeys);
          onNotify(translate("copiedToClipboard"), "success");
        }}
        onCut={() => {
          cutToClipboard(selectedKeys);
          onNotify(translate("cutToClipboard"), "success");
        }}
        onMove={() => setMoveTarget(selectedKeys)}
      />
    </Box>
  );
}

export default Main;
