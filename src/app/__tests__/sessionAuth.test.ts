import {
  onRequestDelete,
  onRequestGet,
  onRequestPost,
} from "../../../functions/api/session";
import { onRequestGet as configOnGet } from "../../../functions/api/config";
import {
  clearSessionCookieHeader,
  createSessionToken,
  parseSessionTtlSeconds,
  sessionCookieHeader,
  verifySessionToken,
} from "../../../functions/api/_session";
import { onRequest as webdavOnRequest } from "../../../functions/webdav/protocol";
import {
  InMemoryBucket,
  basicAuthHeader,
  makeContext,
} from "../testInMemoryBucket";

const HOST = "https://drive.example.com";
const USER = "user";
const PASS = "pass";
const SECRET = "test-session-secret";

function makeEnv(bucket: InMemoryBucket, extra: Record<string, unknown> = {}) {
  return {
    BUCKET: bucket.asBucket(),
    WEBDAV_USERNAME: USER,
    WEBDAV_PASSWORD: PASS,
    SESSION_SECRET: SECRET,
    ...extra,
  };
}

function cookiePair(setCookie: string | null) {
  return (setCookie || "").split(";")[0];
}

describe("session token", () => {
  test("token can be verified and rejects tampering / wrong secret", async () => {
    const token = await createSessionToken(USER, PASS, SECRET, 3600);
    expect(token).toBeTruthy();
    expect(await verifySessionToken(token!, USER, PASS, SECRET)).toBe(true);
    expect(await verifySessionToken(token!, USER, PASS, "other-secret")).toBe(false);
    expect(await verifySessionToken(token!, "other", PASS, SECRET)).toBe(false);
    expect(await verifySessionToken(`${token}x`, USER, PASS, SECRET)).toBe(false);
    expect(await verifySessionToken("not-a-token", USER, PASS, SECRET)).toBe(false);
  });

  test("expired tokens are rejected", async () => {
    const issued = Date.UTC(2026, 0, 1, 0, 0, 0);
    const token = await createSessionToken(USER, PASS, SECRET, 300, issued);
    expect(
      await verifySessionToken(token!, USER, PASS, SECRET, issued + 300_000)
    ).toBe(false);
    expect(
      await verifySessionToken(token!, USER, PASS, SECRET, issued + 299_000)
    ).toBe(true);
  });

  test("TTL is clamped and invalid values use the default", () => {
    expect(parseSessionTtlSeconds(undefined)).toBe(7 * 24 * 60 * 60);
    expect(parseSessionTtlSeconds("nope")).toBe(7 * 24 * 60 * 60);
    expect(parseSessionTtlSeconds("1")).toBe(300);
    expect(parseSessionTtlSeconds("3600")).toBe(3600);
    expect(parseSessionTtlSeconds("99999999")).toBe(30 * 24 * 60 * 60);
  });
});

describe("session cookie", () => {
  test("is HttpOnly, SameSite=Strict and Secure on https", () => {
    const https = sessionCookieHeader(
      new Request(`${HOST}/api/session`),
      "token",
      3600
    );
    expect(https).toContain("r2nest_session=token");
    expect(https).toContain("Path=/");
    expect(https).toContain("Max-Age=3600");
    expect(https).toContain("HttpOnly");
    expect(https).toContain("SameSite=Strict");
    expect(https).toContain("Secure");

    const http = sessionCookieHeader(
      new Request("http://localhost:8788/api/session"),
      "token",
      3600
    );
    expect(http).not.toContain("Secure");
    expect(clearSessionCookieHeader(new Request(`${HOST}/api/session`))).toContain(
      "Max-Age=0"
    );
  });
});

describe("session API", () => {
  test("login requires Basic credentials and sets a cookie", async () => {
    const bucket = new InMemoryBucket();
    const env = makeEnv(bucket);

    const anonymous = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/session`, { method: "POST" }),
        env
      )
    );
    expect(anonymous.status).toBe(401);

    const wrong = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/session`, {
          method: "POST",
          headers: { Authorization: basicAuthHeader(USER, "wrong") },
        }),
        env
      )
    );
    expect(wrong.status).toBe(401);

    const response = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/session`, {
          method: "POST",
          headers: { Authorization: basicAuthHeader(USER, PASS) },
        }),
        env
      )
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ username: USER });
    const setCookie = response.headers.get("Set-Cookie") || "";
    expect(setCookie).toContain("r2nest_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("Secure");
    expect(setCookie).toContain("Max-Age=604800");
    expect(response.headers.get("Set-Cookie")).not.toContain("pass");
  });

  test("session GET and DELETE use the cookie", async () => {
    const bucket = new InMemoryBucket();
    const env = makeEnv(bucket, { SESSION_TTL_SECONDS: "600" });
    const login = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/session`, {
          method: "POST",
          headers: { Authorization: basicAuthHeader(USER, PASS) },
        }),
        env
      )
    );
    const cookie = cookiePair(login.headers.get("Set-Cookie"));
    expect(cookie).toMatch(/^r2nest_session=/);
    expect(login.headers.get("Set-Cookie")).toContain("Max-Age=600");

    const session = await onRequestGet(
      makeContext(
        new Request(`${HOST}/api/session`, { headers: { Cookie: cookie } }),
        env
      )
    );
    expect(session.status).toBe(200);
    expect(await session.json()).toEqual({ username: USER });

    const anonymous = await onRequestGet(
      makeContext(new Request(`${HOST}/api/session`), env)
    );
    expect(anonymous.status).toBe(401);

    const logout = await onRequestDelete(
      makeContext(
        new Request(`${HOST}/api/session`, {
          method: "DELETE",
          headers: { Cookie: cookie },
        }),
        env
      )
    );
    expect(logout.status).toBe(204);
    expect(logout.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  test("other API and WebDAV accept the session cookie without Basic", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "docs/hello.txt", body: "hello", contentType: "text/plain" },
    ]);
    const env = makeEnv(bucket);
    const login = await onRequestPost(
      makeContext(
        new Request(`${HOST}/api/session`, {
          method: "POST",
          headers: { Authorization: basicAuthHeader(USER, PASS) },
        }),
        env
      )
    );
    const cookie = cookiePair(login.headers.get("Set-Cookie"));

    const config = await configOnGet(
      makeContext(
        new Request(`${HOST}/api/config`, { headers: { Cookie: cookie } }),
        env
      )
    );
    expect(config.status).toBe(200);

    const webdav = await webdavOnRequest(
      makeContext(
        new Request(`${HOST}/webdav/docs/hello.txt`, {
          method: "GET",
          headers: { Cookie: cookie, "X-Davflare-UI": "1" },
        }),
        env
      )
    );
    expect(webdav.status).toBe(200);
    expect(await webdav.text()).toBe("hello");
  });
});
