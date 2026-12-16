import { isTextPreviewable } from "./preview";
import { translate } from "./strings";
import { FileItem } from "./types";

export function humanReadableSize(size: number) {
  if (!Number.isFinite(size) || size < 0) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (size >= 1024) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(1)} ${units[i]}`;
}

export function humanReadableSpeed(bytesPerSecond: number) {
  if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "";
  return `${humanReadableSize(bytesPerSecond)}/s`;
}

// 剩余时间：秒 →「45 秒」「2 分 10 秒」，无限/无效返回空串
export function formatEta(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return translate("etaSeconds", { n: Math.ceil(seconds) });
  const minutes = Math.floor(seconds / 60);
  const rest = Math.ceil(seconds % 60);
  if (minutes < 60) return translate("etaMinSec", { m: minutes, s: rest });
  const hours = Math.floor(minutes / 60);
  return translate("etaHourMin", { h: hours, m: minutes % 60 });
}

export function formatDateTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

// 24 小时内显示相对时间（N 分钟前），更早显示日期；「刚刚」门槛 60 秒
export function formatRelativeDateTime(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0 || diffMs > 24 * 60 * 60 * 1000) {
    return date.toLocaleDateString();
  }
  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return translate("justNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return translate("minutesAgo", { m: minutes });
  const hours = Math.floor(minutes / 60);
  return translate("hoursAgo", { h: hours });
}

export function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

export function basename(key: string) {
  return key.replace(/\/$/, "").split("/").pop() ?? "";
}

/**
 * 文件名的扩展名（含点），没有扩展名返回空串。
 * 「.env」这类隐藏文件与「name.」这种尾点写法都视为没有扩展名。
 */
export function fileExtension(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot);
}

/** 只比较扩展名（大小写不敏感），用于判断重命名是否改动了后缀。 */
export function extensionChanged(currentName: string, nextName: string): boolean {
  return (
    fileExtension(currentName).toLowerCase() !== fileExtension(nextName).toLowerCase()
  );
}

export function isDirectory(file: Pick<FileItem, "isDir">) {
  return file.isDir;
}

const OFFICE_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/rtf",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
]);

const DOC_NAME =
  /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|md|markdown|csv|tsv|rtf|json|jsonc|xml|html|htm|yaml|yml)$/;

export function fileTypeCategory(
  file: FileItem
): "folder" | "image" | "video" | "doc" | "other" {
  if (file.isDir) return "folder";
  const type = (file.contentType || "").toLowerCase().split(";")[0].trim();
  const name = file.name.toLowerCase();
  if (type.startsWith("video/")) return "video";
  // svg+xml is text-previewable and should count as a document, not an image.
  if (type.startsWith("image/") && type !== "image/svg+xml") return "image";
  const office =
    type.includes("wordprocessing") ||
    type.includes("spreadsheet") ||
    type.includes("presentation") ||
    type.includes("opendocument") ||
    OFFICE_TYPES.has(type);
  const docName = DOC_NAME.test(name);
  if (
    type.startsWith("text/") ||
    office ||
    docName ||
    isTextPreviewable(file)
  ) {
    return "doc";
  }
  return "other";
}

const JUNK_EXACT = new Set([".ds_store", "thumbs.db", "desktop.ini"]);

/** macOS/Windows junk names; hide from the grid, never delete. */
export function isJunkFileName(name: string) {
  const lower = name.toLowerCase();
  if (JUNK_EXACT.has(lower)) return true;
  if (name.startsWith("._")) return true;
  return false;
}

export function formatListingSize(size: number) {
  if (!Number.isFinite(size) || size <= 0) return "0 B";
  if (size < 1024) return `${Math.round(size)} B`;
  return humanReadableSize(size);
}

export function uniqueName(name: string, taken: Set<string>) {
  if (!taken.has(name)) return name;
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let index = 2;
  while (taken.has(`${stem} (${index})${ext}`)) index++;
  return `${stem} (${index})${ext}`;
}

type UploadDirectoryFile = File & { isUploadDirectory?: boolean };

/**
 * 目录在浏览器里没有对应的 File 对象。上传链路用一个 0 字节的占位 File
 * 表示目录：webkitRelativePath 以 "/" 结尾，并带 isUploadDirectory 标记。
 * 这样文件夹选择器、拖拽和上传队列可以共用同一套 File[] 数据。
 */
export function isUploadDirectory(file: File) {
  return (
    Boolean((file as UploadDirectoryFile).isUploadDirectory) ||
    (file.webkitRelativePath || "").endsWith("/")
  );
}

export function makeUploadDirectory(relativePath: string) {
  const normalized = relativePath.replace(/^\/+|\/+$/g, "");
  const name = normalized.split("/").filter(Boolean).pop() || "folder";
  const file = new File([], name);
  if (normalized) {
    Object.defineProperty(file, "webkitRelativePath", {
      value: `${normalized}/`,
      configurable: true,
    });
  }
  Object.defineProperty(file, "isUploadDirectory", {
    value: true,
    configurable: true,
  });
  return file;
}

function recreateUploadFile(
  file: File,
  name: string,
  relativePath: string,
  directory: boolean
) {
  const next = directory
    ? new File([], name)
    : new File([file], name, {
        type: file.type,
        lastModified: file.lastModified,
      });
  if (relativePath) {
    try {
      Object.defineProperty(next, "webkitRelativePath", {
        value: relativePath,
        configurable: true,
      });
    } catch {
      // ignore
    }
  }
  if (directory) {
    Object.defineProperty(next, "isUploadDirectory", {
      value: true,
      configurable: true,
    });
  }
  return next;
}

/** Rename dropped/picked files so they do not overwrite existing names. */
export function uniquifyUploadFiles(files: File[], taken: Iterable<string>): File[] {
  const used = new Set(taken);
  const topMap = new Map<string, string>();
  return files.map((file) => {
    const directory = isUploadDirectory(file);
    const rel = file.webkitRelativePath || (directory ? `${file.name}/` : "");
    const parts = rel.split("/").filter(Boolean);

    // 目录以及目录内的文件：顶层目录名统一映射，保留整棵目录树。
    if (directory || parts.length > 1) {
      if (parts.length === 0) return file;
      const top = parts[0];
      let mapped = topMap.get(top);
      if (!mapped) {
        mapped = uniqueName(top, used);
        topMap.set(top, mapped);
        used.add(mapped);
      }
      const newParts = [mapped, ...parts.slice(1)];
      const newRel = `${newParts.join("/")}${directory ? "/" : ""}`;
      if (newRel === rel) return file;
      return recreateUploadFile(
        file,
        newParts[newParts.length - 1],
        newRel,
        directory
      );
    }

    const unique = uniqueName(file.name, used);
    used.add(unique);
    if (unique === file.name) return file;
    return new File([file], unique, {
      type: file.type,
      lastModified: file.lastModified,
    });
  });
}

// 统一从 catch 的 unknown 里提取可展示的文案：Error 取 message，
// Response-like 取状态码，其余兜底固定提示。
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof (error as { status: unknown }).status === "number"
  ) {
    return translate("requestFailedStatus", {
      status: String((error as { status: number }).status),
    });
  }
  return translate("requestFailed");
}
