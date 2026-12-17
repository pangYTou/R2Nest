import { describe, expect, test } from "vitest";
import { readWebDavReturnTarget } from "../loginReturn";

const ORIGIN = "https://preview.r2nest.pages.dev";

function searchWithNext(next: string) {
  return `?next=${encodeURIComponent(next)}`;
}

describe("readWebDavReturnTarget", () => {
  test("returns the WebDAV path and query for the post-login redirect", () => {
    expect(
      readWebDavReturnTarget(
        searchWithNext("/webdav/docs/note.txt?rev=1"),
        ORIGIN
      )
    ).toBe("/webdav/docs/note.txt?rev=1");
  });

  test("keeps encoded path segments intact", () => {
    expect(
      readWebDavReturnTarget(
        searchWithNext("/webdav/docs%20a/%E4%B8%AD%E6%96%87.txt"),
        ORIGIN
      )
    ).toBe("/webdav/docs%20a/%E4%B8%AD%E6%96%87.txt");
  });

  test("accepts the root /webdav path", () => {
    expect(readWebDavReturnTarget(searchWithNext("/webdav"), ORIGIN)).toBe(
      "/webdav"
    );
  });

  test("ignores missing or non-WebDAV targets", () => {
    expect(readWebDavReturnTarget("", ORIGIN)).toBeNull();
    expect(readWebDavReturnTarget("?next=", ORIGIN)).toBeNull();
    expect(readWebDavReturnTarget(searchWithNext("/other"), ORIGIN)).toBeNull();
    expect(
      readWebDavReturnTarget(searchWithNext("/webdavish/x"), ORIGIN)
    ).toBeNull();
  });

  test("rejects off-origin and protocol-relative targets", () => {
    for (const next of [
      "//evil.example/webdav/",
      "https://evil.example/webdav/",
      "javascript:alert(1)",
    ]) {
      expect(readWebDavReturnTarget(searchWithNext(next), ORIGIN)).toBeNull();
    }
  });

  test("rejects backslash-based origin escapes", () => {
    expect(
      readWebDavReturnTarget(
        searchWithNext("/\\evil.example/webdav/"),
        ORIGIN
      )
    ).toBeNull();
  });
});
