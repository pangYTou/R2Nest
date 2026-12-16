import React, { useState } from "react";
import { alpha } from "@mui/material/styles";
import { translate } from "./app/strings";
import {
  Badge,
  Box,
  IconButton,
  InputAdornment,
  InputBase,
  Menu,
  MenuItem,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Menu as MenuIcon,
  AccountCircle as AccountCircleIcon,
  Close as CloseIcon,
  CloudUpload as CloudUploadIcon,
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
  Logout as LogoutIcon,
  Search as SearchIcon,
  Settings as SettingsIcon,
  SettingsBrightness as SystemThemeIcon,
} from "@mui/icons-material";

import { APP_NAME, strings } from "./app/strings";
import { ThemeModePreference } from "./app/prefs";
import { Z_INDEX, warmShadow } from "./app/theme";
import { useTransferQueue } from "./app/transferQueue";

function Header({
  search,
  onSearchChange,
  searchInputRef,
  username,
  onLogout,
  onOpenTransfers,
  onOpenSettings,
  themeMode,
  onThemeModeChange,
  elevated = false,
  onOpenNavigation,
}: {
  search: string;
  onSearchChange: (search: string) => void;
  searchInputRef?: React.Ref<HTMLInputElement>;
  username: string | null;
  onLogout: () => void;
  onOpenTransfers: () => void;
  onOpenSettings: () => void;
  themeMode: ThemeModePreference;
  onThemeModeChange: (mode: ThemeModePreference) => void;
  elevated?: boolean;
  onOpenNavigation?: () => void;
}) {
  const [accountAnchor, setAccountAnchor] = useState<null | HTMLElement>(null);
  const [themeAnchor, setThemeAnchor] = useState<null | HTMLElement>(null);
  const transferQueue = useTransferQueue();

  const activeTasks = transferQueue.filter((task) =>
    ["pending", "in-progress", "paused"].includes(task.status)
  ).length;

  const ThemeModeIcon =
    themeMode === "dark"
      ? DarkModeIcon
      : themeMode === "light"
      ? LightModeIcon
      : SystemThemeIcon;

  return (
    <Toolbar
      component="header"
      disableGutters
      sx={{
        px: { xs: 1.25, sm: 2 },
        py: 0.75,
        gap: { xs: 0.5, sm: 1 },
        minHeight: 60,
        backgroundColor: "background.paper",
        borderBottom: "1px solid",
        borderColor: "divider",
        flexShrink: 0,
        transition:
          "box-shadow 0.2s ease, background-color 0.2s ease, backdrop-filter 0.2s ease",
        boxShadow: elevated
          ? (theme) =>
              warmShadow(theme.palette.mode === "dark", "0 2px 12px", 0.08)
          : "none",
        ...(elevated && {
          backgroundColor: (theme) =>
            alpha(theme.palette.background.paper, 0.88),
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          "@supports not (backdrop-filter: blur(1px))": {
            backgroundColor: "background.paper",
          },
        }),
        zIndex: Z_INDEX.listHeader,
      }}
    >
      {onOpenNavigation && (
        <IconButton
          aria-label={strings.navigation}
          onClick={onOpenNavigation}
          sx={{ "@media (min-width:1024px)": { display: "none" } }}
        >
          <MenuIcon />
        </IconButton>
      )}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          mr: 0.5,
          flexShrink: 0,
        }}
      >
        <Box
          component="span"
          aria-hidden
          sx={{ display: "grid", placeItems: "center", color: "primary.main" }}
        >
          <svg viewBox="0 0 64 64" width="27" height="27">
            <path
              d="M16 50C8.3 50 2 44.4 2 37.5C2 31 7 25.5 13.8 24.6C16.2 16 23.6 9.5 32.5 9.5C41.6 9.5 49.2 16.3 51.3 25.2C57.2 27 61.5 32.3 61.5 38.4C61.5 45.1 55.9 50 48.6 50Z"
              fill="currentColor"
            />
          </svg>
        </Box>
        <Typography
          variant="h6"
          sx={{
            display: { xs: "none", sm: "block" },
            fontWeight: 800,
            whiteSpace: "nowrap",
            color: "text.primary",
            letterSpacing: "-0.02em",
          }}
        >
          {APP_NAME}
        </Typography>
      </Box>

      <InputBase
        id="flaredrive-search"
        inputRef={searchInputRef}
        fullWidth
        size="small"
        placeholder={strings.searchPlaceholder}
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            if (search) onSearchChange("");
            (event.target as HTMLInputElement).blur();
          }
        }}
        startAdornment={
          <InputAdornment position="start">
            <SearchIcon fontSize="small" sx={{ color: "text.secondary" }} />
          </InputAdornment>
        }
        endAdornment={
          search ? (
            <InputAdornment position="end">
              <IconButton
                size="small"
                aria-label={strings.clearSearch}
                onClick={() => onSearchChange("")}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null
        }
        inputProps={{ "aria-label": strings.searchShortcutHint }}
        sx={{
          backgroundColor: "background.default",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: "10px",
          padding: "4px 12px",
          marginLeft: { xs: 0, sm: 0.5 },
          maxWidth: 620,
          flex: 1,
          minWidth: 0,
          transition: "border-color 0.15s ease, box-shadow 0.15s ease",
          "&:hover": {
            borderColor: "divider",
          },
          "&.Mui-focused": {
            borderColor: "primary.main",
            boxShadow: (theme) => `0 0 0 3px ${theme.palette.primary.main}24`,
            backgroundColor: "background.paper",
          },
        }}
      />

      <Tooltip title={strings.transfers}>
        <IconButton
          aria-label={strings.transfers}
          onClick={onOpenTransfers}
          sx={{ ml: "auto" }}
        >
          <Badge badgeContent={activeTasks} color="primary">
            <CloudUploadIcon />
          </Badge>
        </IconButton>
      </Tooltip>

      <Tooltip title={strings.theme}>
        <IconButton
          aria-label={strings.theme}
          sx={{ display: { xs: "none", sm: "inline-flex" } }}
          onClick={(event) => setThemeAnchor(event.currentTarget)}
        >
          <ThemeModeIcon />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={themeAnchor}
        open={Boolean(themeAnchor)}
        onClose={() => setThemeAnchor(null)}
      >
        {(
          [
            ["light", LightModeIcon, strings.themeLight],
            ["dark", DarkModeIcon, strings.themeDark],
            ["system", SystemThemeIcon, strings.themeSystem],
          ] as const
        ).map(([value, Icon, label]) => (
          <MenuItem
            key={value}
            selected={themeMode === value}
            onClick={() => {
              onThemeModeChange(value);
              setThemeAnchor(null);
            }}
          >
            <Icon sx={{ marginRight: 1 }} />
            {label}
          </MenuItem>
        ))}
      </Menu>

      <Tooltip
        title={
          username
            ? translate("loggedInAs", { name: username })
            : strings.login
        }
      >
        <IconButton
          aria-label={strings.account}
          onClick={(event) => setAccountAnchor(event.currentTarget)}
        >
          <AccountCircleIcon />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={accountAnchor}
        open={Boolean(accountAnchor)}
        onClose={() => setAccountAnchor(null)}
      >
        <MenuItem
          sx={{ display: { sm: "none" } }}
          onClick={() => {
            setThemeAnchor(accountAnchor);
            setAccountAnchor(null);
          }}
        >
          <ThemeModeIcon sx={{ mr: 1 }} />
          {strings.theme}
        </MenuItem>
        {username && (
          <MenuItem disabled>
            <AccountCircleIcon sx={{ marginRight: 1 }} />
            {translate("loggedInAs", { name: username })}
          </MenuItem>
        )}
        {username && (
          <MenuItem
            onClick={() => {
              setAccountAnchor(null);
              onOpenSettings();
            }}
          >
            <SettingsIcon sx={{ marginRight: 1 }} />
            {strings.settings}
          </MenuItem>
        )}
        {username && (
          <MenuItem
            onClick={() => {
              setAccountAnchor(null);
              onLogout();
            }}
          >
            <LogoutIcon sx={{ marginRight: 1 }} />
            {strings.logout}
          </MenuItem>
        )}
      </Menu>
    </Toolbar>
  );
}

export default Header;
