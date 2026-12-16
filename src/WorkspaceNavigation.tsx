import {
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import {
  Close,
  FolderOutlined,
  ShareOutlined,
  DeleteOutline,
  SettingsOutlined,
  PushPinOutlined,
} from "@mui/icons-material";
import { Route } from "./app/route";
import { FolderShortcut, useFolderShortcuts } from "./app/shortcuts";
import { strings } from "./app/strings";
import SidebarStorage from "./SidebarStorage";

export default function WorkspaceNavigation({
  route,
  navigate,
  onOpenShortcut,
}: {
  route: Route;
  navigate: (route: Route) => void;
  onOpenShortcut: (item: FolderShortcut) => void;
}) {
  const { items, remove } = useFolderShortcuts();
  const links: Array<{
    kind: "folder" | "shares" | "trash";
    label: string;
    icon: JSX.Element;
  }> = [
    { kind: "folder", label: strings.files, icon: <FolderOutlined /> },
    { kind: "shares", label: strings.shares, icon: <ShareOutlined /> },
    { kind: "trash", label: strings.trash, icon: <DeleteOutline /> },
  ];
  return (
    <Box
      component="nav"
      aria-label={strings.navigation}
      sx={{
        width: 226,
        height: "100%",
        display: "flex",
        flexDirection: "column",
        px: 1.5,
        py: 2,
        gap: 0.25,
        bgcolor: "background.paper",
        borderRight: "1px solid",
        borderColor: "divider",
        overflowY: "auto",
      }}
    >
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{
          px: 1.5,
          pt: 0.5,
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1.2,
        }}
      >
        {strings.workspace}
      </Typography>
      <List disablePadding sx={{ mb: 1 }}>
        {links.map((link) => (
          <ListItemButton
            key={link.kind}
            selected={route.kind === link.kind}
            onClick={() =>
              navigate(
                link.kind === "folder"
                  ? { kind: "folder", path: "" }
                  : { kind: link.kind }
              )
            }
            sx={{
              borderRadius: 2,
              mb: 0.5,
              minHeight: 40,
              px: 1.25,
              "&.Mui-selected": {
                color: "primary.main",
                backgroundColor: (theme) => theme.palette.action.selected,
                "& .MuiListItemIcon-root": { color: "primary.main" },
              },
            }}
          >
            <ListItemIcon sx={{ minWidth: 34, color: "text.secondary" }}>
              {link.icon}
            </ListItemIcon>
            <ListItemText
              primary={link.label}
              primaryTypographyProps={{
                fontSize: 14,
                fontWeight: route.kind === link.kind ? 700 : 500,
              }}
            />
          </ListItemButton>
        ))}
      </List>
      <Typography
        variant="overline"
        color="text.secondary"
        sx={{ px: 1.5, fontSize: 11, fontWeight: 700, letterSpacing: 1.2 }}
      >
        {strings.shortcuts}
      </Typography>
      {!items.length && (
        <Typography variant="caption" sx={{ px: 1.5, py: 0.5, lineHeight: 1.8 }}>
          {strings.shortcutsHint}
        </Typography>
      )}
      <List disablePadding sx={{ flexGrow: 1 }}>
        {items.map((item) => (
          <Box
            key={item.path}
            sx={{ display: "flex", alignItems: "center", minWidth: 0 }}
          >
            <ListItemButton
              onClick={() => onOpenShortcut(item)}
              title={item.path || "/"}
              sx={{ minWidth: 0, borderRadius: 2, py: 0.5 }}
            >
              <ListItemIcon sx={{ minWidth: 28, color: "text.secondary" }}>
                <PushPinOutlined sx={{ fontSize: 16 }} />
              </ListItemIcon>
              <ListItemText
                primary={item.name}
                primaryTypographyProps={{ noWrap: true, fontSize: 13 }}
              />
            </ListItemButton>
            <IconButton
              size="small"
              aria-label={`${strings.removeShortcut}: ${item.name}`}
              onClick={() => remove(item.path)}
              sx={{ ml: -0.5, mr: 0.5, p: 0.5, flexShrink: 0, color: "text.secondary" }}
            >
              <Close sx={{ fontSize: 16 }} />
            </IconButton>
          </Box>
        ))}
      </List>
      <Box sx={{ mt: "auto", pt: 1.5 }}>
        <SidebarStorage />
        <Divider sx={{ mb: 1 }} />
        <ListItemButton
          selected={route.kind === "settings"}
          onClick={() => navigate({ kind: "settings" })}
          sx={{
            borderRadius: 2,
            minHeight: 40,
            px: 1.25,
            "&.Mui-selected": {
              color: "primary.main",
              backgroundColor: (theme) => theme.palette.action.selected,
              "& .MuiListItemIcon-root": { color: "primary.main" },
            },
          }}
        >
          <ListItemIcon sx={{ minWidth: 34, color: "text.secondary" }}>
            <SettingsOutlined />
          </ListItemIcon>
          <ListItemText
            primary={strings.settings}
            primaryTypographyProps={{ fontSize: 14, fontWeight: 500 }}
          />
        </ListItemButton>
      </Box>
    </Box>
  );
}
