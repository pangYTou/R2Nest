import { recountStorage, setStorageLimit, storageStatus } from "../_storage";
import { jsonResponse } from "./_api";
import { verifyRequestAuth } from "./_session";

interface StorageEnv {
  BUCKET: R2Bucket;
  WEBDAV_USERNAME: string;
  WEBDAV_PASSWORD: string;
  SESSION_SECRET?: string;
}

export const onRequest: PagesFunction<StorageEnv> = async ({ request, env }) => {
  if (
    !(await verifyRequestAuth(
      request,
      env.WEBDAV_USERNAME,
      env.WEBDAV_PASSWORD,
      env.SESSION_SECRET
    ))
  )
    return new Response("Unauthorized", { status: 401 });
  let result;
  if (request.method === "GET") result = await storageStatus(env.BUCKET);
  else if (request.method === "PATCH") {
    let body: { limitBytes?: number | null; action?: string };
    try { body = await request.json(); } catch { return new Response("Bad Request", { status: 400 }); }
    if (!body || typeof body !== "object") return new Response("Bad Request", { status: 400 });
    if (body.action === "recount" || body.action === "recover") result = await recountStorage(env.BUCKET, body.action === "recover");
    else if (Object.prototype.hasOwnProperty.call(body, "limitBytes")) result = await setStorageLimit(env.BUCKET, body.limitBytes!);
    else return new Response("Bad Request", { status: 400 });
  } else return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, PATCH" } });
  const response = jsonResponse(result);
  response.headers.set("Cache-Control", "no-store");
  return response;
};
