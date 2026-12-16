import { useState } from "react";
import {
  Box,
  Breadcrumbs,
  Button,
  ButtonGroup,
  IconButton,
  Link,
  Menu,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  ArrowBack as ArrowBackIcon,
  ArrowDropDown as ArrowDropDownIcon,
  ContentPaste as ContentPasteIcon,
  CloudUpload as CloudUploadIcon,
  CreateNewFolder as CreateNewFolderIcon,
  GridView as GridViewIcon,
  PushPin,
  PushPinOutlined,
  Sort as SortIcon,
  ViewList as ViewListIcon,
} from "@mui/icons-material";

import { normalizeFolderPath, useFolderShortcuts } from "./app/shortcuts";
import { SortField, SortPref, ViewMode } from "./app/prefs";
import { strings, translate } from "./app/strings";

export type SearchScope = "folder" | "global";

function PathBar({
  cwd,
  onNavigate,
  stats,
  searchScope,
  onSearchScopeChange,
  searchQuery,
  view,
  onViewChange,
  sort,
  onSortChange,
  onUploadFile,
  onUploadFolder,
  onCreateFolder,
  onPaste,
  canPaste = false,
  clipboardCount = 0,
}: {
  cwd: string;
  onNavigate: (path: string) => void;
  stats: string;
  searchScope: SearchScope;
  onSearchScopeChange: (scope: SearchScope) => void;
  searchQuery: string;
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  sort: SortPref;
  onSortChange: (sort: SortPref) => void;
  onUploadFile: () => void;
  onUploadFolder: () => void;
  onCreateFolder: () => void;
  onPaste?: () => void;
  canPaste?: boolean;
  clipboardCount?: number;
}) {
  const shortcuts = useFolderShortcuts();
  const parts = cwd.replace(/\/$/, "").split("/").filter(Boolean);
  const atRoot = parts.length === 0;
  const pinned = shortcuts.items.some(
    (item) => item.path === normalizeFolderPath(cwd)
  );
  const title = atRoot ? strings.allFiles : parts[parts.length - 1];
  const [sortAnchor, setSortAnchor] = useState<null | HTMLElement>(null);
  const [uploadAnchor, setUploadAnchor] = useState<null | HTMLElement>(null);

  const changeSort = (field: SortField) => {
    onSortChange({
      field,
      order: sort.field === field && sort.order === "asc" ? "desc" : "asc",
    });
    setSortAnchor(null);
  };

  const sortLabel =
    sort.field === "name"
      ? translate("sortByName")
      : sort.field === "size"
        ? translate("sortBySize")
        : translate("sortByDate");

  const sortMenu = (
    <Menu
      anchorEl={sortAnchor}
      open={Boolean(sortAnchor)}
      onClose={() => setSortAnchor(null)}
    >
      <MenuItem onClick={() => changeSort("name")}>
        {translate("sortByName")}
        {sort.field === "name" ? (sort.order === "asc" ? " ↑" : " ↓") : ""}
      </MenuItem>
      <MenuItem onClick={() => changeSort("size")}>
        {translate("sortBySize")}
        {sort.field === "size" ? (sort.order === "asc" ? " ↑" : " ↓") : ""}
      </MenuItem>
      <MenuItem onClick={() => changeSort("date")}>
        {translate("sortByDate")}
        {sort.field === "date" ? (sort.order === "asc" ? " ↑" : " ↓") : ""}
      </MenuItem>
      <MenuItem
        onClick={() => {
          onSortChange({
            ...sort,
            order: sort.order === "asc" ? "desc" : "asc",
          });
          setSortAnchor(null);
        }}
      >
        {strings.toggleAscDesc}
      </MenuItem>
    </Menu>
  );

  return (
    <Box
      sx={{
        px: { xs: 2, sm: 3 },
        pt: { xs: 1.5, sm: 2 },
        pb: 1.25,
        flexShrink: 0,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <IconButton
          size="small"
          aria-label={strings.goUp}
          disabled={atRoot}
          onClick={() =>
            onNavigate(
              parts.slice(0, -1).join("/") + (parts.length > 1 ? "/" : "")
            )
          }
          sx={{
            visibility: atRoot ? "hidden" : "visible",
            opacity: atRoot ? 0 : 1,
            pointerEvents: atRoot ? "none" : "auto",
          }}
        >
          <ArrowBackIcon fontSize="small" />
        </IconButton>
        <Breadcrumbs
          separator="›"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            "& .MuiTypography-root": {
              fontWeight: 600,
              fontSize: { xs: "0.8rem", sm: "0.85rem" },
            },
            "& .MuiLink-root": {
              fontWeight: 500,
              fontSize: { xs: "0.8rem", sm: "0.85rem" },
            },
          }}
        >
          {parts.length === 0 ? (
            <Typography color="text.primary">{strings.allFiles}</Typography>
          ) : (
            <Link component="button" onClick={() => onNavigate("")}>
              {strings.allFiles}
            </Link>
          )}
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
                  onNavigate(parts.slice(0, index + 1).join("/") + "/")
                }
              >
                {part}
              </Link>
            )
          )}
        </Breadcrumbs>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 0.5,
            flexShrink: 0,
          }}
        >
          <Tooltip title={strings.sort}>
            <IconButton
              size="small"
              aria-label={strings.sort}
              onClick={(event) => setSortAnchor(event.currentTarget)}
              sx={{ display: { xs: "inline-flex", sm: "none" } }}
            >
              <SortIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button
            size="small"
            color="inherit"
            startIcon={<SortIcon fontSize="small" />}
            endIcon={<ArrowDropDownIcon fontSize="small" />}
            onClick={(event) => setSortAnchor(event.currentTarget)}
            sx={{
              display: { xs: "none", sm: "inline-flex" },
              color: "text.secondary",
              whiteSpace: "nowrap",
            }}
          >
            {sortLabel}
          </Button>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={view}
            onChange={(_, value: ViewMode | null) => {
              if (value) onViewChange(value);
            }}
            aria-label={strings.switchView}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.5,
              backgroundColor: "background.paper",
              "& .MuiToggleButton-root": {
                border: 0,
                px: 1,
                py: 0.25,
                minHeight: 28,
                color: "text.secondary",
                "&.Mui-selected": {
                  color: "primary.main",
                  backgroundColor: "action.selected",
                },
              },
            }}
          >
            <ToggleButton value="grid" aria-label={strings.gridView}>
              <GridViewIcon fontSize="small" />
            </ToggleButton>
            <ToggleButton value="list" aria-label={strings.listView}>
              <ViewListIcon fontSize="small" />
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>
      </Box>
      {sortMenu}

      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 2,
          mt: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            <Typography
              component="h1"
              sx={{
                fontSize: { xs: "1.4rem", sm: "1.65rem" },
                fontWeight: 700,
                letterSpacing: "-0.02em",
                lineHeight: 1.15,
                color: "text.primary",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {title}
            </Typography>
            <Tooltip
              title={pinned ? strings.removeShortcut : strings.addShortcut}
            >
              <IconButton
                size="small"
                aria-label={
                  pinned ? strings.removeShortcut : strings.addShortcut
                }
                onClick={() => shortcuts.toggle(cwd, title)}
                color={pinned ? "primary" : "default"}
              >
                {pinned ? (
                  <PushPin fontSize="small" />
                ) : (
                  <PushPinOutlined fontSize="small" />
                )}
              </IconButton>
            </Tooltip>
          </Box>
          <Typography
            color="text.secondary"
            sx={{ fontSize: 13, mt: 0.25, minHeight: 18 }}
          >
            {stats}
          </Typography>
        </Box>

        <Box
          sx={{
            display: { xs: "none", sm: "flex" },
            alignItems: "center",
            gap: 1,
            flexShrink: 0,
          }}
        >
          {canPaste && clipboardCount > 0 && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<ContentPasteIcon />}
              onClick={onPaste}
            >
              {strings.paste}
              {translate("itemsSuffix", { count: clipboardCount })}
            </Button>
          )}
          <Button
            size="small"
            variant="outlined"
            startIcon={<CreateNewFolderIcon />}
            onClick={onCreateFolder}
          >
            {strings.createFolder}
          </Button>
          <ButtonGroup variant="contained" size="small">
            <Button
              startIcon={<CloudUploadIcon />}
              onClick={onUploadFile}
              aria-label={strings.uploadFile}
            >
              {strings.upload}
            </Button>
            <Button
              aria-label={strings.moreUploadWays}
              onClick={(event) => setUploadAnchor(event.currentTarget)}
              sx={{ minWidth: 32, paddingX: 0.5 }}
            >
              <ArrowDropDownIcon />
            </Button>
          </ButtonGroup>
          <Menu
            anchorEl={uploadAnchor}
            open={Boolean(uploadAnchor)}
            onClose={() => setUploadAnchor(null)}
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
        </Box>

        {canPaste && clipboardCount > 0 && (
          <IconButton
            size="small"
            aria-label={`${strings.paste} ${translate("itemsSuffix", {
              count: clipboardCount,
            })}`}
            onClick={onPaste}
            sx={{
              display: { xs: "inline-flex", sm: "none" },
              border: "1px solid",
              borderColor: "divider",
              backgroundColor: "background.paper",
            }}
          >
            <ContentPasteIcon fontSize="small" />
          </IconButton>
        )}
      </Box>

      {searchQuery && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            flexWrap: "wrap",
            mt: 1.5,
          }}
        >
          <ToggleButtonGroup
            exclusive
            size="small"
            value={searchScope}
            onChange={(_, value: SearchScope | null) => {
              if (value) onSearchScopeChange(value);
            }}
            aria-label={strings.searchScope}
            sx={{
              backgroundColor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.25,
              "& .MuiToggleButton-root": {
                border: 0,
                px: 1.25,
                py: 0.25,
                fontSize: "0.75rem",
                "&.Mui-selected": {
                  backgroundColor: "action.selected",
                  color: "primary.main",
                },
              },
            }}
          >
            <ToggleButton value="folder">{strings.searchHere}</ToggleButton>
            <ToggleButton value="global">{strings.searchAll}</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="caption" color="text.secondary">
            {searchScope === "global" ? strings.searchAll : strings.searchHere}：
            {searchQuery}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

export default PathBar;
