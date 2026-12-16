import ArticleIcon from "@mui/icons-material/Article";
import FontDownloadIcon from "@mui/icons-material/FontDownload";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import SlideshowIcon from "@mui/icons-material/Slideshow";
import AudioFileIcon from "@mui/icons-material/AudioFile";
import CssIcon from "@mui/icons-material/Css";
import DataObjectIcon from "@mui/icons-material/DataObject";
import FolderIcon from "@mui/icons-material/Folder";
import FolderZipOutlinedIcon from "@mui/icons-material/FolderZipOutlined";
import HtmlIcon from "@mui/icons-material/Html";
import ImageIcon from "@mui/icons-material/Image";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import IntegrationInstructionsIcon from "@mui/icons-material/IntegrationInstructions";
import JavascriptIcon from "@mui/icons-material/Javascript";
import PdfIcon from "@mui/icons-material/PictureAsPdf";
import TableChartIcon from "@mui/icons-material/TableChart";
import TerminalIcon from "@mui/icons-material/Terminal";
import VideoFileIcon from "@mui/icons-material/VideoFile";

import { useTheme } from "@mui/material/styles";

import { fileIconKind } from "./app/preview";

const KIND_COLOR: Record<string, string> = {
  image: "#0EA5E9",
  video: "#6366F1",
  audio: "#8B5CF6",
  pdf: "#EF4444",
  zip: "#64748B",
  json: "#0284C7",
  html: "#0D9488",
  css: "#2563EB",
  js: "#D97706",
  code: "#475569",
  text: "#64748B",
  csv: "#059669",
  shell: "#475569",
  slides: "#EA580C",
  ebook: "#059669",
  font: "#9333EA",
  other: "#64748B",
};

// 暗色背景下过暗的几类图标换用提亮色（覆盖全部分类，避免暗底低对比）
const KIND_COLOR_DARK: Record<string, string> = {
  image: "#38BDF8",
  video: "#818CF8",
  audio: "#A78BFA",
  pdf: "#F87171",
  zip: "#94A3B8",
  json: "#38BDF8",
  html: "#2DD4BF",
  css: "#60A5FA",
  js: "#FBBF24",
  code: "#94A3B8",
  text: "#94A3B8",
  csv: "#34D399",
  shell: "#94A3B8",
  slides: "#FB923C",
  ebook: "#34D399",
  font: "#C084FC",
  other: "#94A3B8",
};

function MimeIcon({
  contentType,
  name,
  fontSize = "large",
}: {
  contentType: string;
  name?: string;
  fontSize?: "inherit" | "large" | "medium" | "small";
}) {
  const theme = useTheme();
  const kind = fileIconKind({ contentType, name });
  const color =
    kind === "folder"
      ? theme.palette.primary.main
      : (theme.palette.mode === "dark" ? KIND_COLOR_DARK[kind] : undefined) ||
        KIND_COLOR[kind] ||
        KIND_COLOR.other;
  const sx = { color };
  if (kind === "folder") return <FolderIcon fontSize={fontSize} sx={sx} />;
  if (kind === "image") return <ImageIcon fontSize={fontSize} sx={sx} />;
  if (kind === "audio") return <AudioFileIcon fontSize={fontSize} sx={sx} />;
  if (kind === "video") return <VideoFileIcon fontSize={fontSize} sx={sx} />;
  if (kind === "pdf") return <PdfIcon fontSize={fontSize} sx={sx} />;
  if (kind === "zip") return <FolderZipOutlinedIcon fontSize={fontSize} sx={sx} />;
  if (kind === "json") return <DataObjectIcon fontSize={fontSize} sx={sx} />;
  if (kind === "html") return <HtmlIcon fontSize={fontSize} sx={sx} />;
  if (kind === "css") return <CssIcon fontSize={fontSize} sx={sx} />;
  if (kind === "js") return <JavascriptIcon fontSize={fontSize} sx={sx} />;
  if (kind === "csv") return <TableChartIcon fontSize={fontSize} sx={sx} />;
  if (kind === "shell") return <TerminalIcon fontSize={fontSize} sx={sx} />;
  if (kind === "text") return <ArticleIcon fontSize={fontSize} sx={sx} />;
  if (kind === "slides") return <SlideshowIcon fontSize={fontSize} sx={sx} />;
  if (kind === "ebook") return <MenuBookIcon fontSize={fontSize} sx={sx} />;
  if (kind === "font") return <FontDownloadIcon fontSize={fontSize} sx={sx} />;
  if (kind === "code")
    return <IntegrationInstructionsIcon fontSize={fontSize} sx={sx} />;
  return <InsertDriveFileOutlinedIcon fontSize={fontSize} sx={sx} />;
}

export default MimeIcon;
