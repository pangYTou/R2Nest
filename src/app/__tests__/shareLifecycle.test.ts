import { describe, expect, test } from "vitest";

import {
  moveSharesForPath,
  purgeExpiredShares,
  removeSharesForDeletedKeys,
} from "../../../functions/_shareLifecycle";
import { softDeleteKeys } from "../../../functions/api/trash";
import { InMemoryBucket } from "../testInMemoryBucket";

const SHARES_PREFIX = "_$flaredrive$/shares/";

function share(key: string, meta: Record<string, unknown>) {
  return {
    key: `${SHARES_PREFIX}${key}.json`,
    body: JSON.stringify(meta),
    contentType: "application/json",
  };
}

describe("share lifecycle", () => {
  test("移动目录时，目录本身及其后代的分享 key 跟着迁移", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      share("root", { key: "docs", name: "docs", isDir: true, extra: "keep" }),
      share("child", {
        key: "docs/sub/report.txt",
        name: "report.txt",
        isDir: false,
      }),
      share("unrelated", { key: "docs2/other.txt", name: "other.txt", isDir: false }),
    ]);

    await moveSharesForPath(bucket.asBucket(), "docs", "archive/docs");

    expect(bucket.rawJson(`${SHARES_PREFIX}root.json`)).toMatchObject({
      key: "archive/docs",
      name: "docs",
      isDir: true,
      extra: "keep",
    });
    expect(bucket.rawJson(`${SHARES_PREFIX}child.json`)).toMatchObject({
      key: "archive/docs/sub/report.txt",
      name: "report.txt",
    });
    expect(bucket.rawJson(`${SHARES_PREFIX}unrelated.json`)).toMatchObject({
      key: "docs2/other.txt",
    });
  });

  test("删除目录或文件时撤销自身与后代的分享，不误删相似前缀", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      share("folder", { key: "docs", isDir: true }),
      share("child", { key: "docs/sub/a.txt", isDir: false }),
      share("sibling", { key: "docs2/a.txt", isDir: false }),
    ]);

    await removeSharesForDeletedKeys(bucket.asBucket(), ["docs"]);

    expect(bucket.has(`${SHARES_PREFIX}folder.json`)).toBe(false);
    expect(bucket.has(`${SHARES_PREFIX}child.json`)).toBe(false);
    expect(bucket.has(`${SHARES_PREFIX}sibling.json`)).toBe(true);
  });

  test("软删除文件会同步撤销分享", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "secret.txt", body: "secret", contentType: "text/plain" },
      share("secret", {
        key: "secret.txt",
        name: "secret.txt",
        isDir: false,
      }),
    ]);

    const results = await softDeleteKeys(bucket.asBucket(), ["secret.txt"]);

    expect(results).toHaveLength(1);
    expect(bucket.has("secret.txt")).toBe(false);
    expect(bucket.has(`${SHARES_PREFIX}secret.json`)).toBe(false);
  });

  test("清理过期分享只删元数据，保留未过期/无期限/损坏记录和源文件", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "a.txt", body: "A", contentType: "text/plain" },
      share("expired", {
        key: "a.txt",
        expiresAt: "2000-01-01T00:00:00.000Z",
      }),
      share("boundary", {
        key: "a.txt",
        expiresAt: "2026-01-01T00:00:00.000Z",
      }),
      share("future", {
        key: "a.txt",
        expiresAt: "2999-01-01T00:00:00.000Z",
      }),
      share("never", { key: "a.txt" }),
      share("invalid", { key: "a.txt", expiresAt: "not-a-date" }),
      { key: `${SHARES_PREFIX}broken.json`, body: "{oops" },
    ]);

    const removed = await purgeExpiredShares(
      bucket.asBucket(),
      Date.parse("2026-01-01T00:00:00.000Z")
    );

    expect(removed).toBe(2);
    expect(bucket.has(`${SHARES_PREFIX}expired.json`)).toBe(false);
    expect(bucket.has(`${SHARES_PREFIX}boundary.json`)).toBe(false);
    expect(bucket.has(`${SHARES_PREFIX}future.json`)).toBe(true);
    expect(bucket.has(`${SHARES_PREFIX}never.json`)).toBe(true);
    expect(bucket.has(`${SHARES_PREFIX}invalid.json`)).toBe(true);
    expect(bucket.has(`${SHARES_PREFIX}broken.json`)).toBe(true);
    expect(bucket.has("a.txt")).toBe(true);
  });
});
