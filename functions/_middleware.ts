import { gateDriveProductRoute, loadFeatureFlags } from "./_flags";
import { StorageError } from "./_storage";

interface MiddlewareEnv {
  BUCKET: R2Bucket;
}

export const onRequest: PagesFunction<MiddlewareEnv> = async (context) => {
  const url = new URL(context.request.url);

  // Only hit R2 for the WebDAV product route; static assets and /api/* skip the extra read.
  if (url.pathname === "/webdav" || url.pathname.startsWith("/webdav/")) {
    const flags = await loadFeatureFlags(context.env.BUCKET);
    const blocked = gateDriveProductRoute(url.pathname, flags, context.request);
    if (blocked) return blocked;
  }

  const storage = { errors: [] as StorageError[] };
  context.data.storageQuota = storage;
  try {
    const response = await context.next();
    const error = storage.errors[0];
    if (error && !response.ok) throw error;
    return response;
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return new Response(error.message, {
      status: error.status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
};
