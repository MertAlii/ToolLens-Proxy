import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8765",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter(
          (dep) =>
            !dep.includes("vendor-astryx-locale-") &&
            !dep.includes("AiAssistantDrawer") &&
            !dep.includes("SettingsModal") &&
            !dep.includes("DeveloperModal") &&
            !dep.includes("LegalDocsModal"),
        );
      },
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("vite/preload-helper")) return "vite-preload";
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("@astryxdesign/core/dist/i18n/generated-locales/tr-TR")) {
            return "vendor-astryx-locale-tr";
          }
          if (id.includes("@astryxdesign")) return undefined;
          if (id.includes("lucide-react")) return "vendor-icons";
          if (
            id.includes("/react/") ||
            id.includes("\\react\\") ||
            id.includes("/react-dom/") ||
            id.includes("\\react-dom\\") ||
            id.includes("react-router")
          ) {
            return "vendor-react";
          }
          return undefined;
        },
      },
    },
  },
});
