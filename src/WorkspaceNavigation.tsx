import {
  Box,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import {
  FolderOutlined,
  ShareOutlined,
  DeleteOutline,
  SettingsOutlined,
} from "@mui/icons-material";
import { Route } from "./app/route";
import { strings } from "./app/strings";
import SidebarStorage from "./SidebarStorage";

export default function WorkspaceNavigation({
  route,
  navigate,
}: {
  route: Route;
  navigate: (route: Route) => void;
}) {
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
