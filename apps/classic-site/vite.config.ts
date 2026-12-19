// The classic site (old.sekai.best): the original viewer's look over the code of the three Reborn
// apps. `#content/*`, `#tools/*` and `#media-lab/*` are those apps' `src` folders; a Reborn file
// keeps resolving its own `#lib/*` through its app's package.json. See docs/classic-skin/README.md.
import adapter from "@sveltejs/adapter-node";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import {
  ignoreClassicBuildOutput,
  readClassicBasePath,
  rebornStaticPlugin,
  routeKeyPlugin
} from "../../packages/ui-classic/src/vite/classic-build.ts";
import { rebornRootPathPlugin } from "./src/lib/vite/reborn-root-paths.ts";

const appRoot = fileURLToPath(new URL(".", import.meta.url));
const appsRoot = fileURLToPath(new URL("..", import.meta.url));
const packagesRoot = fileURLToPath(new URL("../../packages", import.meta.url));
const rebornApp = (app: string, path = ""): string =>
  fileURLToPath(new URL(`../${app}-site/${path}`, import.meta.url));

/** The Reborn apps the classic pages draw on, in the order their static files are served. */
export const rebornApps = ["content", "tools", "media-lab"] as const;

export const rebornAliases = rebornApps.map((app) => ({
  find: new RegExp(`^#${app}/`),
  replacement: rebornApp(app, "src/")
}));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, appRoot, "");
  const proxyPath = env.VITE_REMOTE_ASSET_PROXY_PATH;
  const proxyTarget = env.VITE_REMOTE_ASSET_PROXY_TARGET;
  const enableProxy = mode === "development" && env.VITE_REMOTE_ASSET_PROXY_ENABLED === "true";
  const devHost = env.VITE_DEV_HOST || "127.0.0.1";
  const devAllowedHosts = (env.VITE_DEV_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);

  if (enableProxy && (!proxyPath || !proxyTarget)) {
    throw new Error(
      "VITE_REMOTE_ASSET_PROXY_PATH and VITE_REMOTE_ASSET_PROXY_TARGET are required when VITE_REMOTE_ASSET_PROXY_ENABLED=true."
    );
  }

  const basePath = readClassicBasePath(env.CLASSIC_BASE_PATH);

  return {
    resolve: { alias: rebornAliases },
    // vite-plugin-svelte lists `@platform/image-composer`, a plain dependency of the Svelte
    // package `@platform/ui-shell`, as SSR-external, so `vite dev` would have Node load its
    // TypeScript source, whose extensionless imports Node cannot resolve. Vite compiles it.
    ssr: { noExternal: ["@platform/image-composer"] },
    // SvelteKit 3's `$app/paths` has no `base`; `#classic/paths` reads it from here.
    define: { __CLASSIC_BASE_PATH__: JSON.stringify(basePath) },
    plugins: [
      routeKeyPlugin(),
      ...rebornApps.map((app) =>
        rebornStaticPlugin({
          rebornStaticDir: rebornApp(app, "static"),
          classicStaticDir: fileURLToPath(new URL("./static", import.meta.url)),
          basePath
        })
      ),
      // Reborn's libraries address their pages, endpoints and static files from the root; under
      // a base path they must carry it (see src/lib/vite/reborn-root-paths.ts).
      ...rebornApps.map((app) =>
        rebornRootPathPlugin({ rebornLibDir: rebornApp(app, "src/lib"), basePath })
      ),
      sveltekit({
        adapter: adapter({ out: "build" }),
        paths: { base: basePath as "" | `/${string}` },
        // A new deployment is noticed within ten minutes, as in Reborn.
        version: { pollInterval: 600_000 }
      }),
      tailwindcss()
    ],
    server: {
      host: devHost,
      strictPort: true,
      ...(devAllowedHosts.length > 0 ? { allowedHosts: devAllowedHosts } : {}),
      watch: { ignored: [ignoreClassicBuildOutput(appRoot)] },
      // The classic pages import the Reborn apps' sources and the workspace packages.
      fs: { allow: [appsRoot, packagesRoot] },
      ...(enableProxy
        ? {
            proxy: {
              [proxyPath as string]: {
                target: proxyTarget,
                changeOrigin: true,
                secure: true,
                rewrite: (path: string) =>
                  path.startsWith(proxyPath as string) ? path.slice(proxyPath!.length) : path,
                configure: (proxy: import("vite").HttpProxy.ProxyServer) => {
                  proxy.on("proxyReq", (proxyReq) => {
                    proxyReq.removeHeader("origin");
                    proxyReq.removeHeader("referer");
                  });
                }
              }
            }
          }
        : {})
    }
  };
});
