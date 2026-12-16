import { storageContext } from "../_storage";
import { jsonResponse, textResponse, verifyBasicAuth } from "./_api";
import {
  loadFeatureFlags,
  normalizeFeatureFlags,
  parseConfigPatch,
  saveFeatureFlags,
} from "../_flags";

interface ConfigEnv {
  BUCKET: R2Bucket;
  WEBDAV_USERNAME: string;
  WEBDAV_PASSWORD: string;
  WEBDAV_PUBLIC_READ?: string;
}

/** PATCH /api/config is Basic session only. */
export function authorizeConfigWrite(
  request: Request,
  username: string,
  password: string
): boolean {
  return verifyBasicAuth(request, username, password);
}

function configBody(
  env: ConfigEnv,
  flags: ReturnType<typeof normalizeFeatureFlags>
) {
  return {
    username: env.WEBDAV_USERNAME || "",
    publicRead: env.WEBDAV_PUBLIC_READ === "1",
    ...flags,
  };
}

export const onRequestGet: PagesFunction<ConfigEnv> = async (context) => {
  context = storageContext(context);
  const { request, env } = context;
  if (!verifyBasicAuth(request, env.WEBDAV_USERNAME, env.WEBDAV_PASSWORD)) {
    return textResponse("Unauthorized", 401);
  }

  const flags = await loadFeatureFlags(env.BUCKET);
  return jsonResponse(configBody(env, flags));
};

export const onRequestPatch: PagesFunction<ConfigEnv> = async (context) => {
  context = storageContext(context);
  const { request, env } = context;
  if (!authorizeConfigWrite(request, env.WEBDAV_USERNAME, env.WEBDAV_PASSWORD)) {
    return textResponse("Unauthorized", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  const parsed = parseConfigPatch(body);
  if (!parsed.ok) {
    return new Response(parsed.error, { status: 400 });
  }

  const current = await loadFeatureFlags(env.BUCKET);
  const next = normalizeFeatureFlags({ ...current, ...parsed.patch });
  await saveFeatureFlags(env.BUCKET, next);
  return jsonResponse(configBody(env, next));
};

export const onRequestPut = onRequestPatch;
