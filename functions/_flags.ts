// Internal prefix shared by shares / trash / config. Keep this file free of
// helper imports so low-level modules can load flags without cycles.
export const CONFIG_KEY = "_$flaredrive$/config.json";

export type FeatureFlagName = "webdav";

export interface FeatureFlags {
  webdav: boolean;
}

export const FEATURE_FLAG_NAMES: FeatureFlagName[] = ["webdav"];

/** Product default: WebDAV on until the owner persists otherwise. */
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = { webdav: true };

/** 历史协议头：保留旧名称，避免仍在用旧前端缓存的页面被拒。 */
export const UI_CLIENT_HEADER = "X-Davflare-UI";

export function normalizeFeatureFlags(raw: unknown): FeatureFlags {
  const src =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    webdav:
      typeof src.webdav === "boolean" ? src.webdav : DEFAULT_FEATURE_FLAGS.webdav,
  };
}

export function parseConfigPatch(
  body: unknown
): { ok: true; patch: Partial<FeatureFlags> } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "body must be an object" };
  }
  const src = body as Record<string, unknown>;
  const patch: Partial<FeatureFlags> = {};
  let any = false;
  for (const key of FEATURE_FLAG_NAMES) {
    if (src[key] === undefined) continue;
    if (typeof src[key] !== "boolean") {
      return { ok: false, error: `${key} must be a boolean` };
    }
    patch[key] = src[key];
    any = true;
  }
  if (!any) return { ok: false, error: "no flags to update" };
  return { ok: true, patch };
}

export async function loadFeatureFlags(bucket: R2Bucket): Promise<FeatureFlags> {
  const object = await bucket.get(CONFIG_KEY);
  if (object === null) return { ...DEFAULT_FEATURE_FLAGS };
  try {
    return normalizeFeatureFlags(await object.json());
  } catch {
    return { ...DEFAULT_FEATURE_FLAGS };
  }
}

export async function saveFeatureFlags(
  bucket: R2Bucket,
  flags: FeatureFlags
): Promise<void> {
  await bucket.put(CONFIG_KEY, JSON.stringify(flags), {
    httpMetadata: { contentType: "application/json" },
  });
}

export function featureDisabledResponse(): Response {
  return new Response("Not Found", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export function isInternalWebIo(request: Request): boolean {
  return (request.headers.get(UI_CLIENT_HEADER) || "").trim() === "1";
}

export function isDriveWebDavPath(pathname: string): boolean {
  return pathname === "/webdav" || pathname.startsWith("/webdav/");
}

/**
 * Drive-host product gate. External WebDAV clients get 404 when the switch is
 * off; the web file manager keeps using /webdav via X-Davflare-UI.
 */
export function gateDriveProductRoute(
  pathname: string,
  flags: FeatureFlags,
  request: Request
): Response | null {
  if (!isDriveWebDavPath(pathname)) return null;
  if (!flags.webdav && !isInternalWebIo(request)) {
    return featureDisabledResponse();
  }
  return null;
}
