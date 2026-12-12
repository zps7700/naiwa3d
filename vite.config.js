import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    // 发布到线上时由反向代理转发，需放开 Host 校验。
    allowedHosts: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4173,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // three 是本地 vendor 副本（不在 node_modules），单拆出来做长期缓存；
          // 业务代码独立成 chunk，首屏可与引擎并行下载。
          if (id.includes("vendor/three")) return "three";
          if (id.includes("node_modules")) return "vendor";
          return undefined;
        },
      },
    },
    assetsDir: "fps-assets",
    sourcemap: false,
  },
});
