import { authorizeConfigWrite } from "../../../functions/api/config";
import {
  DEFAULT_FEATURE_FLAGS,
  gateDriveProductRoute,
  loadFeatureFlags,
  normalizeFeatureFlags,
  parseConfigPatch,
} from "../../../functions/_flags";

function mockBucket(objects: Record<string, unknown> = {}): R2Bucket {
  return {
    get: async (key: string) => {
      if (!(key in objects)) return null;
      return { json: async () => objects[key] };
    },
  } as unknown as R2Bucket;
}

function requestWith(headers: Record<string, string>) {
  return new Request("https://drive.example/api/config", { headers });
}

describe("feature flag defaults", () => {
  test("WebDAV defaults on", () => {
    expect(DEFAULT_FEATURE_FLAGS).toEqual({ webdav: true });
  });

  test("missing or corrupt payload falls back to defaults", () => {
    expect(normalizeFeatureFlags(null)).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(normalizeFeatureFlags("nope")).toEqual(DEFAULT_FEATURE_FLAGS);
    expect(normalizeFeatureFlags({ webdav: false })).toEqual({
      ...DEFAULT_FEATURE_FLAGS,
      webdav: false,
    });
    expect(normalizeFeatureFlags({ webdav: "off" })).toEqual(
      DEFAULT_FEATURE_FLAGS
    );
  });

  test("parseConfigPatch accepts partial booleans only", () => {
    expect(parseConfigPatch({ webdav: false })).toEqual({
      ok: true,
      patch: { webdav: false },
    });
    expect(parseConfigPatch({ webdav: "false" }).ok).toBe(false);
    expect(parseConfigPatch({}).ok).toBe(false);
    expect(parseConfigPatch(null).ok).toBe(false);
  });
});

describe("PATCH /api/config auth", () => {
  const user = "owner";
  const pass = "secret";
  const basic = `Basic ${btoa(`${user}:${pass}`)}`;

  test("valid Basic session is allowed", async () => {
    expect(
      await authorizeConfigWrite(
        requestWith({ Authorization: basic }),
        user,
        pass
      )
    ).toBe(true);
  });

  test("Bearer and X-Api-Key are not accepted", async () => {
    expect(
      await authorizeConfigWrite(
        requestWith({ Authorization: "Bearer fd_abc" }),
        user,
        pass
      )
    ).toBe(false);
    expect(
      await authorizeConfigWrite(
        requestWith({ "X-Api-Key": "fd_abc" }),
        user,
        pass
      )
    ).toBe(false);
  });

  test("missing credentials is unauthorized", async () => {
    expect(await authorizeConfigWrite(requestWith({}), user, pass)).toBe(false);
  });
});

describe("WebDAV route gate", () => {
  const off = { ...DEFAULT_FEATURE_FLAGS, webdav: false };

  test("webdav mount is 404 when the switch is off", () => {
    const blocked = gateDriveProductRoute("/webdav", off, requestWith({}));
    expect(blocked?.status).toBe(404);
    expect(
      gateDriveProductRoute("/webdav/docs", off, requestWith({}))?.status
    ).toBe(404);
  });

  test("web file manager header still reaches /webdav when the switch is off", () => {
    expect(
      gateDriveProductRoute(
        "/webdav/",
        off,
        requestWith({ "X-Davflare-UI": "1" })
      )
    ).toBeNull();
  });

  test("loadFeatureFlags uses defaults when the object is missing", async () => {
    await expect(loadFeatureFlags(mockBucket())).resolves.toEqual(
      DEFAULT_FEATURE_FLAGS
    );
  });

  test("enabled route is not gated and unrelated paths pass through", () => {
    expect(
      gateDriveProductRoute("/webdav", DEFAULT_FEATURE_FLAGS, requestWith({}))
    ).toBeNull();
    expect(
      gateDriveProductRoute("/api/config", off, requestWith({}))
    ).toBeNull();
  });
});
