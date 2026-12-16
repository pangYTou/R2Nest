/**
 * functions 覆盖率收集专用套件。
 *
 * 显式把 functions/ 下保留的模块 import 一遍（只触发模块初始化，不执行
 * handler）：v8 覆盖率对「从未被加载的模块」只能给 0% 占位报告。
 */

import * as shareRoute from "../../../functions/share/[[token]]";
import * as webdavRoute from "../../../functions/webdav/[[path]]";

// 通用 helper / 常量模块
import "../../../functions/_contentType";
import "../../../functions/_flags";
import "../../../functions/_middleware";
import "../../../functions/_storage";
import "../../../functions/api/_api";
import "../../../functions/api/_disposition";
import "../../../functions/api/_zip";
import "../../../functions/webdav/protocol";

// Pages Functions 入口（api/*）
import "../../../functions/api/archive";
import "../../../functions/api/config";
import "../../../functions/api/counts";
import "../../../functions/api/search";
import "../../../functions/api/shares";
import "../../../functions/api/storage";
import "../../../functions/api/trash";

function isHandler(value: unknown): boolean {
  return typeof value === "function";
}

describe("functions modules load", () => {
  test("route entrypoints export PagesFunction handlers", () => {
    const handlers = [
      [shareRoute, "share/[[token]].ts"],
      [webdavRoute, "webdav/[[path]].ts"],
    ] as Array<[Record<string, unknown>, string]>;

    for (const [mod, name] of handlers) {
      const hasHandler = Object.keys(mod).some(
        (key) => key.startsWith("onRequest") && isHandler(mod[key])
      );
      expect({ name, hasHandler }).toEqual({ name, hasHandler: true });
    }
  });

  test("webdav protocol re-exports a single onRequest entry", () => {
    expect(
      typeof (webdavRoute as unknown as Record<string, unknown>).onRequest
    ).toBe("function");
  });
});
