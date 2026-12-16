import { createTheme, Theme } from "@mui/material/styles";

// 全局层叠顺序（替代散落的魔法数字）：文件卡片内浮层 < 底部导航 < 多选工具栏 < 全屏拖拽遮罩
export const Z_INDEX = {
  cardOverlay: 3,
  listHeader: 1,
  mobileNav: 90,
  multiSelectToolbar: 100,
  dragOverlay: 1400,
  previewPager: 2,
} as const;

// 动效 token：时长 ms / 缓动曲线统一管理，替代散落各组件的字面量。
export const MOTION = {
  fast: 150,
  base: 180,
  enter: 220,
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

export type ThemeMode = "light" | "dark";

/** 低对比度中性阴影：亮色用墨蓝，暗色用纯黑并加深补偿。 */
export function warmShadow(
  dark: boolean,
  geometry: string,
  alpha: number
): string {
  const color = dark
    ? `rgba(0, 0, 0, ${Math.min(0.6, alpha * 3)})`
    : `rgba(15, 23, 42, ${alpha})`;
  return `${geometry} ${color}`;
}

declare module "@mui/material/styles" {
  interface Palette {
    surface: {
      /** 代码/文本预览内嵌面板背景 */
      code: string;
      /** 代码面板行号栏背景 */
      codeGutter: string;
      /** 代码面板文字颜色 */
      codeText: string;
      /** 全屏遮罩的半透明底色 */
      overlay: string;
    };
  }
  interface PaletteOptions {
    surface?: {
      code?: string;
      codeGutter?: string;
      codeText?: string;
      overlay?: string;
    };
  }
}

const palettes: Record<
  ThemeMode,
  {
    backgroundDefault: string;
    backgroundPaper: string;
    divider: string;
    textPrimary: string;
    textSecondary: string;
    textCaption: string;
    hover: string;
    selected: string;
    focusRing: string;
    secondary: string;
    linkColor: string;
    primary: string;
    primaryDark: string;
    primaryLight: string;
    primaryContrast: string;
    success: string;
    error: string;
    warning: string;
    info: string;
    code: string;
    codeGutter: string;
    codeText: string;
    overlay: string;
    scrollThumb: string;
    scrollThumbHover: string;
  }
> = {
  light: {
    backgroundDefault: "#F4F6F9",
    backgroundPaper: "#FFFFFF",
    divider: "#E2E8F0",
    textPrimary: "#0F172A",
    textSecondary: "#64748B",
    textCaption: "#64748B",
    hover: "#F1F5F9",
    selected: "#EAF2FF",
    focusRing: "rgba(37, 99, 235, 0.16)",
    secondary: "#64748B",
    linkColor: "#1D4ED8",
    primary: "#2563EB",
    primaryDark: "#1D4ED8",
    primaryLight: "#60A5FA",
    primaryContrast: "#FFFFFF",
    success: "#15803D",
    error: "#DC2626",
    warning: "#D97706",
    info: "#2563EB",
    code: "#F8FAFC",
    codeGutter: "#EEF2F6",
    codeText: "#0F172A",
    overlay: "rgba(244, 246, 249, 0.88)",
    scrollThumb: "rgba(15, 23, 42, 0.18)",
    scrollThumbHover: "rgba(15, 23, 42, 0.28)",
  },
  dark: {
    backgroundDefault: "#0B0F14",
    backgroundPaper: "#121821",
    divider: "#1E2A38",
    textPrimary: "#E7EEF7",
    textSecondary: "#94A3B8",
    textCaption: "#8A9AAF",
    hover: "rgba(148, 163, 184, 0.08)",
    selected: "rgba(96, 165, 250, 0.16)",
    focusRing: "rgba(96, 165, 250, 0.28)",
    secondary: "#94A3B8",
    linkColor: "#93C5FD",
    primary: "#60A5FA",
    primaryDark: "#3B82F6",
    primaryLight: "#93C5FD",
    primaryContrast: "#08111F",
    success: "#4ADE80",
    error: "#F87171",
    warning: "#FBBF24",
    info: "#60A5FA",
    code: "#0F1620",
    codeGutter: "#0B1119",
    codeText: "#E2E8F0",
    overlay: "rgba(11, 15, 20, 0.82)",
    scrollThumb: "rgba(255, 255, 255, 0.16)",
    scrollThumbHover: "rgba(255, 255, 255, 0.26)",
  },
};

export function createAppTheme(mode: ThemeMode = "light"): Theme {
  const p = palettes[mode];
  const dark = mode === "dark";
  return createTheme({
    palette: {
      mode,
      primary: {
        main: p.primary,
        dark: p.primaryDark,
        light: p.primaryLight,
        contrastText: p.primaryContrast,
      },
      secondary: { main: p.secondary },
      success: { main: p.success },
      error: { main: p.error },
      warning: { main: p.warning },
      info: { main: p.info },
      background: {
        default: p.backgroundDefault,
        paper: p.backgroundPaper,
      },
      divider: p.divider,
      text: {
        primary: p.textPrimary,
        secondary: p.textSecondary,
      },
      action: {
        hover: p.hover,
        selected: p.selected,
        focus: p.focusRing,
      },
      surface: {
        code: p.code,
        codeGutter: p.codeGutter,
        codeText: p.codeText,
        overlay: p.overlay,
      },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: [
        '"Inter"',
        '"Noto Sans SC"',
        '"PingFang SC"',
        '"Hiragino Sans GB"',
        '"Microsoft YaHei"',
        "system-ui",
        "-apple-system",
        "Segoe UI",
        "sans-serif",
      ].join(","),
      h6: {
        fontWeight: 700,
        letterSpacing: "-0.02em",
        fontSize: "1.125rem",
      },
      subtitle1: { fontWeight: 600, fontSize: "1rem" },
      subtitle2: { fontWeight: 600, fontSize: "0.875rem" },
      body2: { lineHeight: 1.5 },
      caption: {
        fontSize: "0.75rem",
        lineHeight: 1.4,
        color: p.textCaption,
      },
      button: { textTransform: "none", fontWeight: 600 },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          ":root": { colorScheme: mode },
          "html, body, #root": { height: "100%" },
          body: {
            backgroundColor: p.backgroundDefault,
            color: p.textPrimary,
            WebkitFontSmoothing: "antialiased",
            MozOsxFontSmoothing: "grayscale",
          },
          ":focus-visible": {
            outline: `2px solid ${p.primary}`,
            outlineOffset: 2,
          },
          "::selection": {
            backgroundColor: dark
              ? "rgba(96, 165, 250, 0.30)"
              : "rgba(37, 99, 235, 0.20)",
          },
          "*": {
            scrollbarWidth: "thin",
            scrollbarColor: `${p.scrollThumb} transparent`,
          },
          "::-webkit-scrollbar": { width: 8, height: 8 },
          "::-webkit-scrollbar-track": { background: "transparent" },
          "::-webkit-scrollbar-thumb": {
            borderRadius: 8,
            backgroundColor: p.scrollThumb,
          },
          "::-webkit-scrollbar-thumb:hover": {
            backgroundColor: p.scrollThumbHover,
          },
          "@media (prefers-reduced-motion: reduce)": {
            "*, *::before, *::after": {
              animationDuration: "0.01ms !important",
              animationIterationCount: "1 !important",
              transitionDuration: "0.01ms !important",
              scrollBehavior: "auto !important",
            },
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 9,
            minHeight: 36,
            fontWeight: 600,
            boxShadow: "none",
            "&:hover": { boxShadow: "none" },
          },
          containedPrimary: {
            boxShadow: dark
              ? "none"
              : `0 1px 2px rgba(37, 99, 235, 0.18)`,
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: { borderRadius: 9 },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
            padding: "5px 12px",
            borderRadius: 8,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: { backgroundImage: "none" },
          rounded: { borderRadius: 12 },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: { borderRadius: 12, backgroundImage: "none" },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 16,
            border: `1px solid ${p.divider}`,
            boxShadow: warmShadow(dark, "0 24px 80px", 0.16),
            backgroundColor: p.backgroundPaper,
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { padding: "24px 24px 16px", fontWeight: 700 } },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: "16px 24px",
            gap: 8,
            flexWrap: "wrap",
            borderTop: `1px solid ${p.divider}`,
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            padding: 4,
            border: `1px solid ${p.divider}`,
            boxShadow: warmShadow(dark, "0 12px 40px", 0.12),
          },
        },
      },
      MuiMenuItem: {
        styleOverrides: { root: { borderRadius: 8, minHeight: 36 } },
      },
      MuiTooltip: { defaultProps: { arrow: true } },
      MuiChip: {
        styleOverrides: {
          root: { fontWeight: 600 },
        },
      },
      MuiLink: {
        styleOverrides: {
          root: {
            color: p.linkColor,
            textUnderlineOffset: 3,
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { borderRadius: 999, backgroundColor: p.divider },
          bar: { borderRadius: 999 },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 9,
            backgroundColor: p.backgroundPaper,
          },
        },
      },
    },
  });
}

export const appTheme = createAppTheme();
