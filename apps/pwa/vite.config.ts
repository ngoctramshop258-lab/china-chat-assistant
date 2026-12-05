import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

import pkg from "../../package.json" with { type: "json" };

export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icons/*.png"],
      manifest: {
        name: "China Chat Assistant",
        short_name: "ChinaChat",
        description: "Dịch và soạn tin nhắn Trung – Việt khi mua hàng Taobao, 1688, Pinduoduo, Alibaba",
        lang: "vi",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#0f766e",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        // Android: nhận văn bản/ảnh "Chia sẻ" từ ứng dụng khác (Taobao, 1688...). iOS chưa hỗ trợ share_target.
        share_target: {
          action: "./",
          method: "GET",
          params: { title: "share_title", text: "share_text", url: "share_url" },
        },
      },
      workbox: {
        // Dữ liệu OCR lớn: không precache, chỉ cache khi dùng lần đầu.
        globPatterns: ["**/*.{js,css,html,png,svg,webmanifest}"],
        globIgnores: ["ocr/**"],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes("/ocr/"),
            handler: "CacheFirst",
            options: { cacheName: "ocr-assets", expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
  ],
  build: { target: "es2022", chunkSizeWarningLimit: 800 },
});
