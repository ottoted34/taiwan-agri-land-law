import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // 機關電腦可能使用較舊的瀏覽器，不隨 Vite 升版提高門檻。
  build: { target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"], outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 800 },
  test: { environment: "node" },
});
