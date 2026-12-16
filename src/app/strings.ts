import dictionaryEntries from "./stringsDictionary";

export const APP_NAME = "R2Nest";

if (typeof document !== "undefined") {
  document.documentElement.lang = "zh-CN";
}

/** 暴露字典本体，便于调试与文案校验。 */
export const dictionary = dictionaryEntries;

/** 参数化文案：translate("listingStats", { folders: 2, files: 5, size: "1 KB" }) */
export function translate(
  key: string,
  params?: Record<string, string | number>
): string {
  const entry = dictionaryEntries[key];
  const text = entry ? entry.zh : key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (_match, name: string) =>
    params[name] !== undefined ? String(params[name]) : `{${name}}`
  );
}

// Proxy 让 strings.xxx 在使用处保持简洁；开发期 key 拼错会原样返回 key 名。
export const strings = new Proxy(
  {},
  {
    get(_target, key: string) {
      if (typeof key !== "string") return "";
      return translate(key);
    },
  }
) as { [key: string]: string };

export default strings;
