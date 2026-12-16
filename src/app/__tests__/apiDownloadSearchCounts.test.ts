/**
 * functions/api/download + search + counts 分支级直测：
 * 下载（Content-* 头、Range/断点续传 206、非法 Range 回退、目录/缺参分支、
 * 中文文件名 filename*）、搜索（大小写、内部前缀过滤、limit 截断翻页）、
 * 批量子项计数（对象 + 分隔前缀、内部键排除、paths 截断）。
 */
import { onRequestGet as searchOnGet } from "../../../functions/api/search";
import { onRequestPost as countsOnPost } from "../../../functions/api/counts";
import { InMemoryBucket, basicAuthHeader, makeContext } from "../testInMemoryBucket";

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


async function search(bucket: InMemoryBucket, query: string) {
  const request = new Request(`${HOST}${query}`, {
    headers: { Authorization: AUTH },
  });
  return searchOnGet(makeContext(request, makeEnv(bucket)));
}


describe("search", () => {
  test("无凭据是 401", async () => {
    const request = new Request(`${HOST}/api/search?q=x`);
    const response = await searchOnGet(makeContext(request, makeEnv(new InMemoryBucket())));
    expect(response.status).toBe(401);
  });

  test("空 q 返回空集", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([{ key: "a.txt", body: "A" }]);
    const response = await search(bucket, "/api/search?q=");
    expect(await response.json()).toEqual({ items: [], hasMore: false, nextCursor: undefined });
  });

  test("大小写不敏感匹配并带元数据；内部前缀排除", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "photos/Cat.txt", body: "C", contentType: "text/plain", customMetadata: { thumbnail: "t1" } },
      { key: "photos/dog.txt", body: "D" },
      { key: "_$flaredrive$/trash/cat.json", body: "{}" },
    ]);
    const response = await search(bucket, "/api/search?q=cat");
    const body = (await response.json()) as {
      items: Array<Record<string, unknown>>;
      hasMore: boolean;
    };
    expect(body.hasMore).toBe(false);
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({
      key: "photos/Cat.txt",
      size: 1,
      contentType: "text/plain",
      thumbnail: "t1",
    });
    expect(Number.isFinite(Date.parse(body.items[0].uploaded as string))).toBe(true);
  });

  test("limit 语义：凑满后扫完当前页（同页命中可略多于 limit）；非法值回退 100", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "m1.txt", body: "1" },
      { key: "m2.txt", body: "2" },
      { key: "m3.txt", body: "3" },
      { key: "other.bin", body: "x" },
    ]);
    // 同一 R2 页内的 3 条命中全部返回（limit=2 只影响跨页停止）
    const limited = await search(bucket, "/api/search?q=m&limit=2");
    const limitedBody = (await limited.json()) as { items: unknown[]; hasMore: boolean };
    expect(limitedBody.items).toHaveLength(3);
    expect(limitedBody.hasMore).toBe(false);

    // limit 非数字 → 回退默认 100，同页 3 条命中全部返回
    const nan = await search(bucket, "/api/search?q=m&limit=abc");
    expect(((await nan.json()) as { items: unknown[] }).items).toHaveLength(3);
  });

  test("R2 分页触底时 hasMore=true 并给 cursor，跟随 cursor 扫完剩余", async () => {
    const bucket = new InMemoryBucket();
    // 105 个对象 > SCAN_PAGE(100)，命中的 1 条在前 100 内；
    // limit=0 验证下限钳制为 1
    const entries = Array.from({ length: 104 }, (_, i) => ({
      key: `pad-${String(i).padStart(3, "0")}.bin`,
      body: "x",
    }));
    entries.push({ key: "needle.txt", body: "N" });
    bucket.seed(entries);

    const first = await search(bucket, "/api/search?q=needle&limit=0");
    const firstBody = (await first.json()) as {
      items: Array<{ key: string }>;
      hasMore: boolean;
      nextCursor?: string;
    };
    expect(firstBody.items.map((item) => item.key)).toEqual(["needle.txt"]);
    expect(firstBody.hasMore).toBe(true);
    expect(typeof firstBody.nextCursor).toBe("string");

    const second = await search(
      bucket,
      `/api/search?q=needle&limit=1&cursor=${encodeURIComponent(firstBody.nextCursor!)}`
    );
    const secondBody = (await second.json()) as { items: unknown[]; hasMore: boolean };
    expect(secondBody.items).toEqual([]);
    expect(secondBody.hasMore).toBe(false);
  });

  test("无命中返回空集", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([{ key: "a.txt", body: "A" }]);
    const response = await search(bucket, "/api/search?q=zzz");
    expect(await response.json()).toEqual({ items: [], hasMore: false, nextCursor: undefined });
  });
});

describe("counts", () => {
  async function postCounts(bucket: InMemoryBucket, body: unknown) {
    const request = new Request(`${HOST}/api/counts`, {
      method: "POST",
      headers: { Authorization: AUTH, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return countsOnPost(makeContext(request, makeEnv(bucket)));
  }

  test("无凭据是 401；坏 JSON 是 400", async () => {
    const bucket = new InMemoryBucket();
    const noAuth = await countsOnPost(
      makeContext(new Request(`${HOST}/api/counts`, { method: "POST" }), makeEnv(bucket))
    );
    expect(noAuth.status).toBe(401);

    const bad = new Request(`${HOST}/api/counts`, {
      method: "POST",
      headers: { Authorization: AUTH },
      body: "{nope",
    });
    expect((await countsOnPost(makeContext(bad, makeEnv(bucket)))).status).toBe(400);
  });

  test("统计直接子项：对象（含目录标记）+ 分隔前缀，内部键排除", async () => {
    const bucket = new InMemoryBucket();
    bucket.seedDir("docs");
    bucket.seed([
      { key: "docs/a.txt", body: "A" },
      { key: "docs/b.txt", body: "B" },
      { key: "docs/sub/inner.txt", body: "I" },
      { key: "docs/_$flaredrive$/hidden", body: "H" },
    ]);
    const response = await postCounts(bucket, { paths: ["docs", "ghost"] });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { counts: Record<string, number> };
    // a.txt + b.txt + docs/sub/ 分隔前缀（sub 无 marker，虚拟目录）= 3；
    // 内部前缀对象与前缀都排除；ghost 目录不存在计 0
    expect(body.counts).toEqual({ docs: 3, ghost: 0 });
  });

  test("同一子目录同时以目录 marker 对象和分隔前缀出现时只计一次", async () => {
    const list = vi.fn().mockResolvedValue({
      objects: [
        // 目录自身的 marker 不算子项
        { key: "docs/" },
        { key: "docs/sub/" },
        { key: "docs/a.txt" },
        { key: "docs/b.txt" },
      ],
      delimitedPrefixes: ["docs/sub/"],
      truncated: false,
    });
    const request = new Request(`${HOST}/api/counts`, {
      method: "POST",
      headers: { Authorization: AUTH, "Content-Type": "application/json" },
      body: JSON.stringify({ paths: ["docs"] }),
    });
    const response = await countsOnPost(
      makeContext(request, makeEnv({ asBucket: () => ({ list }) } as unknown as InMemoryBucket))
    );
    expect(response.status).toBe(200);
    // a.txt + b.txt + sub（marker 与 prefix 指向同一子项）= 3
    expect(await response.json()).toEqual({ counts: { docs: 3 } });
    expect(list).toHaveBeenCalledWith({ prefix: "docs/", delimiter: "/", cursor: undefined });
  });

  test("非数组 paths 返回空 counts；非法路径跳过；上限 100 条", async () => {
    const bucket = new InMemoryBucket();
    const notArray = await postCounts(bucket, { paths: "docs" });
    expect(await notArray.json()).toEqual({ counts: {} });

    const withInvalid = await postCounts(bucket, { paths: ["a/../b", ""] });
    expect(await withInvalid.json()).toEqual({ counts: {} });

    const many = Array.from({ length: 150 }, (_, i) => `d${i}`);
    const truncated = await postCounts(bucket, { paths: many });
    const body = (await truncated.json()) as { counts: Record<string, number> };
    expect(Object.keys(body.counts)).toHaveLength(100);
  });
});

describe("search prefix (#153)", () => {
  test("prefix confines the scan to that subtree; internal prefixes are ignored", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "vault/a/x.png", body: "1" },
      { key: "vault/b/x.png", body: "2" },
      { key: "other/x.png", body: "3" },
    ]);
    const scoped = await search(bucket, `/api/search?q=x.png&prefix=${encodeURIComponent("vault/a/")}`);
    const keys = ((await scoped.json()) as { items: Array<{ key: string }> }).items.map((item) => item.key);
    expect(keys).toEqual(["vault/a/x.png"]);
    // 内部前缀：直接返回空，不再退回全盘扫描（#158）
    for (const prefix of ["_$flaredrive$/", "_$flaredrive$", "/_$flaredrive$/x"]) {
      const internal = await search(bucket, `/api/search?q=x.png&prefix=${encodeURIComponent(prefix)}`);
      expect(internal.status).toBe(200);
      expect(((await internal.json()) as { items: unknown[] }).items).toEqual([]);
    }
  });

  test("match=name only returns exact file-name matches (case-insensitive)", async () => {
    const bucket = new InMemoryBucket();
    bucket.seed([
      { key: "v/x.png", body: "1" },
      { key: "v/sub/X.PNG", body: "2" },
      { key: "v/ax.png", body: "3" },
      { key: "v/x.png.bak", body: "4" },
      { key: "v/x.png/inner.txt", body: "5" },
    ]);
    const exact = await search(bucket, `/api/search?q=x.png&prefix=v%2F&match=name`);
    const keys = ((await exact.json()) as { items: Array<{ key: string }> }).items.map((item) => item.key).sort();
    expect(keys).toEqual(["v/sub/X.PNG", "v/x.png"]);
    const loose = await search(bucket, `/api/search?q=x.png&prefix=v%2F`);
    expect(((await loose.json()) as { items: unknown[] }).items).toHaveLength(5);
  });
});
