import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icone.svg", "icone-180.png"],
      manifest: {
        name: "Guarda (demonstração)",
        short_name: "Guarda",
        description: "Demonstração com dados fictícios. Não monitora, não protege, não aciona serviços reais.",
        lang: "pt-BR",
        display: "standalone",
        start_url: "/",
        background_color: "#f6f5f2",
        theme_color: "#1d232b",
        icons: [
          { src: "icone-192.png", sizes: "192x192", type: "image/png" },
          { src: "icone-512.png", sizes: "512x512", type: "image/png" },
          { src: "icone.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: {
        // Nada de API, websocket ou mapa em cache do service worker: dados sempre do servidor.
        navigateFallbackDenylist: [/^\/api/, /^\/ws/],
        globIgnores: ["**/mapa/**"],
        runtimeCaching: [],
      },
    }),
  ],
  server: {
    proxy: {
      "/api": { target: process.env.VITE_BACKEND ?? "http://localhost:8000", changeOrigin: false },
      "/ws": { target: process.env.VITE_BACKEND ?? "http://localhost:8000", ws: true },
    },
  },
  // O mapa (maplibre) fica só no pacote do painel; os celulares não baixam esse código.
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/testes/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
