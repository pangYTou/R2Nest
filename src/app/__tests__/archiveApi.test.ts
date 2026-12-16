/**
 * functions/api/archive.ts：会话 Basic 鉴权、GET ?path= 目录 zip、
 * POST multi-select、内部前缀拒绝、404。
 */
import { ReadableStream } from "stream/web";
(globalThis as any).ReadableStream =
  (globalThis as any).ReadableStream ?? ReadableStream;

import {
  onRequestGet,
  onRequestPost,
} from "../../../functions/api/archive";
import {
  InMemoryBucket,
  basicAuthHeader,
  makeContext,
} from "../testInMemoryBucket";

const HOST = "http://drive.example.com";
const AUTH = basicAuthHeader("user", "pass");

function makeEnv(bucket: InMemoryBucket) {
  return {
    BUCKET: bucket.asBucket(),
    WEBDAV_USERNAME: "user",
    WEBDAV_PASSWORD: "pass",
  };
}

function seedFolder(bucket: InMemoryBucket) {
  bucket.seed([
    {
      key: "docs",
      body: "",
      contentType: "application/x-directory",
    },
    { key: "docs/a.txt", body: "AAA", contentType: "text/plain" },
    { key: "docs/sub/b.txt", body: "BBB", contentType: "text/plain" },
  ]);
}

describe("archive auth", () => {
  test("anonymous GET/POST are 401", async () => {
    const bucket = new InMemoryBucket();
    seedFolder(bucket);
    const get = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive?path=docs`),
        makeEnv(bucket)
      )
    );
    expect(get.status).toBe(401);

    const post = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keys: ["docs"] }),
        }),
        makeEnv(bucket)
      )
    );
    expect(post.status).toBe(401);
  });

  test("Basic session POST still works (web UI)", async () => {
    const bucket = new InMemoryBucket();
    seedFolder(bucket);
    const response = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          method: "POST",
          headers: {
            Authorization: AUTH,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ keys: ["docs"] }),
        }),
        makeEnv(bucket)
      )
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(0);
  });

  test("GET ?path= streams zip", async () => {
    const bucket = new InMemoryBucket();
    seedFolder(bucket);
    const response = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive?path=docs`, {
          headers: { Authorization: AUTH },
        }),
        makeEnv(bucket)
      )
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
    expect(response.headers.get("Content-Disposition")).toContain("docs.zip");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(bytes.byteLength).toBeGreaterThan(0);
    // ZIP local file header magic
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });

  test("POST multi-select works", async () => {
    const bucket = new InMemoryBucket();
    seedFolder(bucket);
    const response = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          method: "POST",
          headers: {
            Authorization: AUTH,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ keys: ["docs/a.txt", "docs/sub/"] }),
        }),
        makeEnv(bucket)
      )
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
  });
});

describe("archive validation", () => {
  test("rejects internal _$flaredrive$/ keys", async () => {
    const bucket = new InMemoryBucket();
    const get = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive?path=_$flaredrive$/shares/x`, {
          headers: { Authorization: AUTH },
        }),
        makeEnv(bucket)
      )
    );
    expect(get.status).toBe(400);
    expect(await get.text()).toContain("内部");

    const post = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          method: "POST",
          headers: {
            Authorization: AUTH,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ keys: ["_$flaredrive$/trash/x"] }),
        }),
        makeEnv(bucket)
      )
    );
    expect(post.status).toBe(400);
  });

  // #95: normalizeDirKey strips trailing slash → bare "_$flaredrive$" must
  // still be rejected (was HTTP 200 empty ~22B zip before the harden).
  test("rejects internal root _$flaredrive$/ and bare _$flaredrive$ after normalize", async () => {
    const bucket = new InMemoryBucket();

    for (const path of ["_$flaredrive$/", "_$flaredrive$"]) {
      const get = await onRequestGet(
        makeContext(
          new Request(
            `${HOST}/api/archive?path=${encodeURIComponent(path)}`,
            { headers: { Authorization: AUTH } }
          ),
          makeEnv(bucket)
        )
      );
      expect(get.status).toBe(400);
      expect(await get.text()).toContain("内部");
      expect(get.headers.get("Content-Type")).not.toBe("application/zip");
    }

    for (const key of ["_$flaredrive$/", "_$flaredrive$"]) {
      const post = await onRequestPost(
        makeContext(
          new Request(`${HOST}/api/archive`, {
            method: "POST",
            headers: {
              Authorization: AUTH,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ keys: [key] }),
          }),
          makeEnv(bucket)
        )
      );
      expect(post.status).toBe(400);
      expect(await post.text()).toContain("内部");
    }
  });

  test("isInternalKey / normalizeDirKey reject bare internal root", async () => {
    const { isInternalKey, normalizeDirKey } = await import(
      "../../../functions/api/_api"
    );
    expect(isInternalKey("_$flaredrive$")).toBe(true);
    expect(isInternalKey("_$flaredrive$/")).toBe(true);
    expect(isInternalKey("_$flaredrive$/thumbnails/x")).toBe(true);
    expect(isInternalKey("wrap/_$flaredrive$")).toBe(true);
    // must not false-positive similarly named user folders
    expect(isInternalKey("_$flaredrive$backup")).toBe(false);
    expect(isInternalKey("docs")).toBe(false);

    for (const raw of ["_$flaredrive$/", "_$flaredrive$"]) {
      const result = normalizeDirKey(raw);
      expect(result).toBeInstanceOf(Response);
      expect((result as Response).status).toBe(400);
      expect(await (result as Response).text()).toContain("内部");
    }
  });

  test("missing path / empty keys / unknown path", async () => {
    const bucket = new InMemoryBucket();

    const missingPath = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          headers: { Authorization: AUTH },
        }),
        makeEnv(bucket)
      )
    );
    expect(missingPath.status).toBe(400);

    const emptyKeys = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/archive`, {
          method: "POST",
          headers: {
            Authorization: AUTH,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ keys: [] }),
        }),
        makeEnv(bucket)
      )
    );
    expect(emptyKeys.status).toBe(400);

    const missing = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive?path=no-such-folder`, {
          headers: { Authorization: AUTH },
        }),
        makeEnv(bucket)
      )
    );
    expect(missing.status).toBe(404);
  });

  test("single file path zips as application/zip", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([{ key: "solo.txt", body: "solo", contentType: "text/plain" }]);
    const response = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/archive?path=solo.txt`, {
          headers: { Authorization: AUTH },
        }),
        makeEnv(bucket)
      )
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/zip");
    expect(response.headers.get("Content-Disposition")).toContain("solo.txt.zip");
  });
});
