import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

/**
 * Sets the Worker bindings that depend on the build environment.
 *
 * The Cloudflare plugin writes dist/server/wrangler.json during the build;
 * `npm run deploy` then hands that file to Wrangler. The Supabase URL is copied
 * from VITE_SUPABASE_URL. Only Cloudflare Workers Builds on main enables sync writes.
 *
 * Only the VITE_ half of .env is read here, so SUPABASE_SECRET_KEY cannot
 * end up in this file by accident. Secrets are never build-time values.
 */
function workerVarsFromBuild(supabaseUrl: string): Plugin {
  return {
    name: "worker-vars-from-build",
    apply: "build",
    closeBundle() {
      // `vite build` runs twice - once for the browser, once for the server.
      // Only the server half has a wrangler.json to add anything to.
      if (this.environment.name !== "server") return;

      const configPath = fileURLToPath(
        new URL("./dist/server/wrangler.json", import.meta.url),
      );
      if (!existsSync(configPath)) return;

      // Without this guard, building on a machine with no .env would hand
      // wrangler an empty value and wipe the URL off the deployed Worker.
      if (!supabaseUrl) {
        console.warn(
          "\nVITE_SUPABASE_URL is empty, so the built server has no " +
            "SUPABASE_URL.\nFill it in .env before deploying - see " +
            "docs/04-deploy.md.\n",
        );
      }

      const config = JSON.parse(readFileSync(configPath, "utf8"));
      const productionBuild =
        process.env.WORKERS_CI === "1" &&
        process.env.WORKERS_CI_BRANCH === "main";
      config.vars = {
        ...config.vars,
        ...(supabaseUrl ? { SUPABASE_URL: supabaseUrl } : {}),
        KNESSET_SYNC_WRITE: productionBuild ? "true" : "false",
      };
      writeFileSync(configPath, JSON.stringify(config, null, 2));
    },
  };
}

export default defineConfig(({ mode, command, isPreview }) => {
  // Wrangler normally emits a copy of local bindings for `vite preview`.
  // Keep dotenv secrets in the local development Worker and out of builds.
  if (command === "build") {
    process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "false";
    process.env.CLOUDFLARE_INCLUDE_PROCESS_ENV = "false";
  }
  // "VITE_" means only the public half of .env is read. The secret key is not
  // loaded into the build at all.
  const env = loadEnv(
    mode,
    fileURLToPath(new URL(".", import.meta.url)),
    "VITE_",
  );

  return {
    define: { __LOCAL_DEV__: command === "serve" && !isPreview },
    plugins: [
      react(),
      // Runs server/index.ts inside the real Cloudflare runtime during `vite dev`,
      // so local development behaves the same as production.
      //
      // configPath is needed because the browser app lives in client/ (see `root`
      // below), and the plugin otherwise looks for wrangler.jsonc there instead of
      // here. Without it you get a silent fallback: no server at all.
      cloudflare({
        configPath: fileURLToPath(new URL("./wrangler.jsonc", import.meta.url)),
        // Builds the server into dist/server/ instead of a folder named after
        // your app, so `npm run deploy` can find it without knowing the name.
        viteEnvironment: { name: "server" },
      }),
      {
        name: "omit-local-worker-secrets",
        apply: "build",
        generateBundle: {
          order: "post",
          handler(_options, bundle) {
            delete bundle[".dev.vars"];
          },
        },
      },
      workerVarsFromBuild(env.VITE_SUPABASE_URL ?? ""),
    ],

    // The browser app lives in client/. That folder is the Vite "root", so
    // client/index.html is the page that gets served.
    root: "client",

    // ...but .env lives at the top of the repo, next to package.json.
    envDir: "..",

    build: {
      // The plugin adds its own subfolder per environment, so this produces
      // dist/client/ (the browser files) and dist/server/ (the server).
      outDir: "../dist",
      emptyOutDir: true,
    },

    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./client", import.meta.url)),
        "@shared": fileURLToPath(new URL("./shared", import.meta.url)),
      },
    },

    server: {
      port: 3000,
      strictPort: true,
    },
  };
});
