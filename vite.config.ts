import { defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const offlineRouteModules = [
  "features/account/AccountPage.tsx",
  "features/anime/AnimeDetailPanel.tsx",
  "features/dashboard/DashboardPage.tsx",
  "features/dashboard/ProfilePage.tsx",
  "features/discover/DiscoverPage.tsx",
  "features/library/LibraryPage.tsx",
  "features/library/WatchCalendarPage.tsx",
  "features/notifications/NotificationsPage.tsx"
];
const offlineScripts = new Set<string>();

const collectOfflineScripts: Plugin = {
  name: "banime:collect-offline-scripts",
  apply: "build",
  generateBundle(_, bundle) {
    offlineScripts.clear();
    const include = (file: string) => {
      if (offlineScripts.has(file)) return;
      const output = bundle[file];
      if (output?.type !== "chunk") return;
      offlineScripts.add(file);
      output.imports.forEach(include);
    };
    for (const output of Object.values(bundle)) {
      if (output.type !== "chunk") continue;
      const offlineEntry = Object.keys(output.modules).some((id) => {
        const path = normalizePath(id);
        return offlineRouteModules.some((module) => path.endsWith(`/src/${module}`)) ||
          path.includes("/workbox-window/");
      });
      if (output.isEntry || offlineEntry) include(output.fileName);
    }
  }
};

export default defineConfig({
  build: {
    assetsInlineLimit: (filePath) => filePath.endsWith(".woff2") ? false : undefined
  },
  plugins: [
    react(),
    collectOfflineScripts,
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,webp,woff2}"],
        globIgnores: ["**/node_modules/**/*", "avatars/**", "banners/**", "themes/**"],
        manifestTransforms: [(manifest) => ({
          manifest: manifest.filter(({ url }) =>
            !url.startsWith("assets/") || !url.endsWith(".js") || offlineScripts.has(url)
          )
        })]
      },
      manifest: {
        name: "Banime",
        short_name: "Banime",
        description:
          "A private, mobile-ready anime tracker and news hub powered by Tenrai.",
        theme_color: "#11101a",
        background_color: "#11101a",
        display: "standalone",
        start_url: "/",
        scope: "/",
        orientation: "portrait-primary",
        categories: ["entertainment", "lifestyle"],
        icons: [
          {
            src: "icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any maskable"
          }
        ]
      }
    })
  ]
});
