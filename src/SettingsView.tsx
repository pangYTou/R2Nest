import { useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";

import { ThemeModePreference } from "./app/prefs";
import { useFeatures } from "./app/features";
import { NotifyFn } from "./app/notify";
import { strings } from "./app/strings";
import { errorMessage } from "./app/utils";
import StorageCard from "./StorageCard";
import WebDavPanel from "./WebDavPanel";

const cardSx = {
  p: { xs: 2, sm: 2.5 },
  mb: 2,
  border: "1px solid",
  borderColor: "divider",
  borderRadius: 1.5,
  backgroundColor: "background.paper",
} as const;

function SettingsView({
  onNotify,
  themeMode,
  onThemeModeChange,
}: {
  onNotify: NotifyFn;
  themeMode?: ThemeModePreference;
  onThemeModeChange?: (mode: ThemeModePreference) => void;
}) {
  const { flags, updateFlags } = useFeatures();
  const [pending, setPending] = useState(false);
  const [showWebDav, setShowWebDav] = useState(false);

  const toggleWebdav = async (value: boolean) => {
    setPending(true);
    try {
      await updateFlags({ webdav: value });
      onNotify(strings.flagSaved, "success");
    } catch (error) {
      onNotify(errorMessage(error) || strings.flagSaveFailed, "error");
    } finally {
      setPending(false);
    }
  };

  return (
    <Box
      sx={{
        px: { xs: 2, sm: 3 },
        py: { xs: 2, sm: 2.5 },
        maxWidth: 920,
        mx: "auto",
        minHeight: 0,
      }}
    >
      <Typography
        component="h1"
        sx={{
          fontSize: { xs: "1.4rem", sm: "1.65rem" },
          fontWeight: 700,
          letterSpacing: "-0.02em",
        }}
      >
        {strings.settings}
      </Typography>
      <Typography color="text.secondary" sx={{ fontSize: 13, mt: 0.5, mb: 2.5 }}>
        {strings.settingsHint}
      </Typography>

      {onThemeModeChange && (
        <Box sx={cardSx}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            {strings.appearance}
          </Typography>
          <ToggleButtonGroup
            exclusive
            value={themeMode}
            onChange={(_, mode: ThemeModePreference | null) => {
              if (mode) onThemeModeChange(mode);
            }}
            size="small"
            aria-label={strings.theme}
            sx={{
              backgroundColor: "background.default",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.25,
              "& .MuiToggleButton-root": {
                border: 0,
                px: 2,
                py: 0.5,
                "&.Mui-selected": {
                  backgroundColor: "background.paper",
                  color: "primary.main",
                  fontWeight: 600,
                },
              },
            }}
          >
            <ToggleButton value="system">{strings.themeSystem}</ToggleButton>
            <ToggleButton value="light">{strings.themeLight}</ToggleButton>
            <ToggleButton value="dark">{strings.themeDark}</ToggleButton>
          </ToggleButtonGroup>
        </Box>
      )}

      <StorageCard />

      <Box
        sx={{
          ...cardSx,
          display: "flex",
          alignItems: { xs: "flex-start", sm: "center" },
          justifyContent: "space-between",
          flexDirection: { xs: "column", sm: "row" },
          gap: 2,
        }}
      >
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {strings.webdav}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {strings.flagWebdavHint}
          </Typography>
        </Box>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            flexShrink: 0,
          }}
        >
          {pending ? (
            <CircularProgress size={22} />
          ) : (
            <Switch
              checked={flags.webdav}
              onChange={(event) => void toggleWebdav(event.target.checked)}
              inputProps={{ "aria-label": strings.flagWebdav }}
            />
          )}
          <Button
            size="small"
            variant="outlined"
            onClick={() => setShowWebDav(true)}
          >
            {strings.webdavTitle}
          </Button>
        </Box>
      </Box>

      <WebDavPanel
        open={showWebDav}
        onClose={() => setShowWebDav(false)}
        onNotify={onNotify}
      />
    </Box>
  );
}

export default SettingsView;
