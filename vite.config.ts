import { defineConfig, type Plugin, type PreviewServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Serves the same functions that run on Vercel, for `npm run dev` and `npm run preview`.
const localApi = (): Plugin => {
  const use = (s: ViteDevServer | PreviewServer) => void s.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!url.pathname.startsWith("/api/")) return next();
    const f = await import("./api/_feeds.ts");
    const r = url.pathname === "/api/gospel" ? await f.gospelResponse() : url.pathname === "/api/search" ? await f.searchResponse(url.searchParams.get("q"), url.searchParams.get("full") === "1", url.searchParams.get("words") !== "0") : await f.videoResponse(url.searchParams.get("id"));
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(await r.text());
  });
  return { name: "local-api", configureServer: use, configurePreviewServer: use };
};

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    localApi(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        id: "/", name: "Undertone", short_name: "Undertone", start_url: "./", scope: "./", display: "standalone",
        description: "Stream independent music, play your own files and build playlists.",
        background_color: "#1b1026", theme_color: "#1b1026", categories: ["music", "entertainment"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Search", url: "./#/search" }, { name: "Liked songs", url: "./#/liked" }, { name: "Saved offline", url: "./#/offline" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          { // Apple limits how often a device may ask, so answers are kept for a day.
            urlPattern: ({ url }) => url.hostname === "itunes.apple.com",
            handler: "CacheFirst",
            options: { cacheName: "catalog", cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 300, maxAgeSeconds: 86400 } },
          },
          {
            urlPattern: ({ url }) => url.pathname === "/api/gospel",
            handler: "StaleWhileRevalidate",
            options: { cacheName: "gospel", cacheableResponse: { statuses: [200] } },
          },
          { // Lists stay readable offline. Audio streams are deliberately never cached here.
            urlPattern: ({ url }) => url.hostname === "api.audius.co" && !url.pathname.endsWith("/stream"),
            handler: "NetworkFirst",
            options: { cacheName: "api", networkTimeoutSeconds: 6, expiration: { maxEntries: 150, maxAgeSeconds: 86400 } },
          },
          {
            urlPattern: ({ request, url }) => request.destination === "image" && url.origin !== self.location.origin,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "covers", expiration: { maxEntries: 300, maxAgeSeconds: 1209600, purgeOnQuotaError: true } },
          },
        ],
      },
    }),
  ],
});
