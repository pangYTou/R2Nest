import {
  onRequestGet as configOnGet,
  onRequestPatch as configOnPatch,
  onRequestPut as configOnPut,
} from "../../../functions/api/config";
import { CONFIG_KEY } from "../../../functions/_flags";
import {
  InMemoryBucket,
  basicAuthHeader,
  makeContext,
} from "../testInMemoryBucket";

const HOST = "http://drive.example.com";
const AUTH = basicAuthHeader("user", "pass");

function makeEnv(bucket: InMemoryBucket, extra: Record<string, unknown> = {}) {
  return {
    BUCKET: bucket.asBucket(),
    WEBDAV_USERNAME: "user",
    WEBDAV_PASSWORD: "pass",
    ...extra,
  };
}

function basicRequest(
  path: string,
  method: string,
  body?: string,
  headers: Record<string, string> = {}
) {
  return new Request(`${HOST}${path}`, {
    method,
    headers: { Authorization: AUTH, ...headers },
    body,
  });
}

describe("config", () => {
  test("GET 默认 flags + env 信息；未授权 401", async () => {
    const bucket = new InMemoryBucket();
    const noAuth = await configOnGet(
      makeContext(new Request(`${HOST}/api/config`), makeEnv(bucket))
    );
    expect(noAuth.status).toBe(401);

    const response = await configOnGet(
      makeContext(basicRequest("/api/config", "GET"), makeEnv(bucket))
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      username: "user",
      publicRead: false,
      webdav: true,
    });
  });

  test("GET 反映已持久化的 flags 与 WEBDAV_PUBLIC_READ", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      {
        key: CONFIG_KEY,
        body: JSON.stringify({ webdav: false, legacy: "ignored" }),
        contentType: "application/json",
      },
    ]);
    const response = await configOnGet(
      makeContext(
        basicRequest("/api/config", "GET"),
        makeEnv(bucket, { WEBDAV_PUBLIC_READ: "1" })
      )
    );
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.webdav).toBe(false);
    expect(body.publicRead).toBe(true);
    expect(body).not.toHaveProperty("legacy");
  });

  test("PATCH 鉴权：Basic 通过 / 匿名 401", async () => {
    const bucket = new InMemoryBucket();
    const ok = await configOnPatch(
      makeContext(
        basicRequest("/api/config", "PATCH", JSON.stringify({ webdav: false })),
        makeEnv(bucket)
      )
    );
    expect(ok.status).toBe(200);

    const anonymous = await configOnPatch(
      makeContext(
        new Request(`${HOST}/api/config`, {
          method: "PATCH",
          body: JSON.stringify({ webdav: false }),
        }),
        makeEnv(bucket)
      )
    );
    expect(anonymous.status).toBe(401);
  });

  test("PATCH 校验：坏 JSON / 非对象 / 非布尔 / 空补丁", async () => {
    const bucket = new InMemoryBucket();
    const badJson = await configOnPatch(
      makeContext(
        basicRequest("/api/config", "PATCH", "{nope"),
        makeEnv(bucket)
      )
    );
    expect(badJson.status).toBe(400);
    expect(await badJson.text()).toBe("Bad Request");

    for (const [payload, error] of [
      ["[]", "body must be an object"],
      [JSON.stringify({ webdav: "yes" }), "webdav must be a boolean"],
      [JSON.stringify({ unrelated: 1 }), "no flags to update"],
    ] as const) {
      const response = await configOnPatch(
        makeContext(
          basicRequest("/api/config", "PATCH", payload),
          makeEnv(bucket)
        )
      );
      expect(response.status).toBe(400);
      expect(await response.text()).toBe(error);
    }
  });

  test("PATCH 持久化到 CONFIG_KEY；PUT 等价 PATCH", async () => {
    const bucket = new InMemoryBucket();
    const patched = await configOnPatch(
      makeContext(
        basicRequest("/api/config", "PATCH", JSON.stringify({ webdav: false })),
        makeEnv(bucket)
      )
    );
    const body = (await patched.json()) as Record<string, unknown>;
    expect(body.webdav).toBe(false);
    expect(bucket.rawJson<Record<string, unknown>>(CONFIG_KEY)).toEqual({
      webdav: false,
    });

    const viaPut = await configOnPut(
      makeContext(
        basicRequest("/api/config", "PUT", JSON.stringify({ webdav: true })),
        makeEnv(bucket)
      )
    );
    expect(((await viaPut.json()) as Record<string, unknown>).webdav).toBe(true);
  });
});
