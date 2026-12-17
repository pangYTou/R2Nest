const WEBDAV_PATH = "/webdav";
const WEBDAV_PATH_PREFIX = "/webdav/";

/**
 * 读取浏览器登录后要返回的 WebDAV 地址。
 *
 * 只接受同源的 `/webdav` 路径，避免登录流程被利用成开放重定向；返回相对地址
 * （pathname + search），可以直接交给 location.replace。
 */
export function readWebDavReturnTarget(
  search: string,
  origin: string
): string | null {
  const next = new URLSearchParams(search).get("next");
  if (!next) return null;

  try {
    const target = new URL(next, origin);
    if (target.origin !== origin) return null;
    if (
      target.pathname !== WEBDAV_PATH &&
      !target.pathname.startsWith(WEBDAV_PATH_PREFIX)
    ) {
      return null;
    }
    return `${target.pathname}${target.search}`;
  } catch {
    return null;
  }
}
