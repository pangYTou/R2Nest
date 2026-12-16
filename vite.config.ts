import { coverageConfigDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Cloudflare Pages 部署约定：产物目录必须是 build/（见 wrangler.toml 的
// pages_build_output_dir），因此构建 outDir 保持为 "build"。
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "build",
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["src/setupTests.ts"],
    // 与历史 jsdom 默认 URL 保持一致（直链拼接断言依赖 origin）。
    environmentOptions: {
      jsdom: { url: "http://localhost/" },
    },
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/**/*.{js,jsx,ts,tsx}", "functions/**/*.ts"],
      exclude: [
        ...coverageConfigDefaults.exclude,
        "src/app/testUtils.ts",
        "src/app/testInMemoryBucket.ts",
        // 纯类型文件（无可执行语句），v8 无法产生覆盖数据
        "src/app/types.ts",
        "src/app/notify.ts",
        "functions/webdav/davTypes.ts",
      ],
      // 阈值以当前实测覆盖率为基线并留少量余量。
      thresholds: {
        statements: 92,
        branches: 87.5,
        functions: 86,
        lines: 92,
        "src/**": {
          statements: 94,
          branches: 87.5,
          functions: 83.5,
          lines: 94,
        },
        "functions/**": {
          statements: 87.5,
          branches: 82,
          functions: 92.5,
          lines: 87.5,
        },
      },
    },
  },
});
