import { describe, expect, test } from "vitest";

import {
  moveSharesForPath,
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
});
