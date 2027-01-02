// Prototype build: the real app's screens with sample data, as a static site
// for GitHub Pages. It does not change any of the app's files. Everything it
// adds (sample data, the /api stand-in, the site's address) happens only in
// this build:  npm run prototype
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const base = process.env.PROTOTYPE_BASE ?? "/talkback-prototype/";

function prototype(): Plugin {
  return {
    name: "talkback-prototype",
    enforce: "pre",
    // A demo user is always signed in (see prototype/fake-supabase.ts).
    resolveId(source, importer) {
      if (source === "./supabase" && importer?.includes("/client/lib/"))
        return here("./fake-supabase.ts");
      // Push without a push server (see prototype/fake-push.ts).
      if (
        source === "./push" &&
        importer?.endsWith("/notifications/pushHooks.ts")
      )
        return here("./fake-push.ts");
    },
    // The site lives under /talkback-prototype/, not at the domain's root.
    transform(code, id) {
      if (!/\/client\/.*\.tsx$/.test(id)) return;
      let out = code
        .replace(/src="\/art\//g, 'src={import.meta.env.BASE_URL + "art/')
        .replace(/(src=\{import\.meta\.env\.BASE_URL \+ "art\/[^"]*")/g, "$1}")
        .replace(/src=\{`\/art\//g, "src={`${import.meta.env.BASE_URL}art/")
        // CSS urls written in a style prop, such as a topic's glyph.
        .replace(/`url\(\/art\//g, "`url(${import.meta.env.BASE_URL}art/");
      // Sign-in and sign-up go through with empty boxes.
      if (id.endsWith("/client/pages/signin/SignInPage.tsx"))
        out = out
          .replace(/\n\s*required\n/g, "\n")
          .replace(/\n\s*minLength=\{signup \? 6 : undefined\}\n/g, "\n");
      if (id.endsWith("/client/App.tsx"))
        out = out.replace(
          "<BrowserRouter>",
          '<BrowserRouter basename={import.meta.env.BASE_URL.replace(/\\/$/, "")}>',
        );
      return out === code ? undefined : out;
    },
    // Sample data and the /api stand-in, before the app starts.
    transformIndexHtml(html) {
      const data = readFileSync(here("./data.json"), "utf8");
      const mock = readFileSync(here("./mock.js"), "utf8");
      const tree = readFileSync(here("./tree.js"), "utf8");
      // The app's own motion layer (client/public/motion), inlined here.
      const motion = readFileSync(
        here("../client/public/motion/motion.js"),
        "utf8",
      );
      const motionCss = readFileSync(
        here("../client/public/motion/motion.css"),
        "utf8",
      );
      return html
        .replace(
          /\s*<link rel="stylesheet" href="\/motion\/motion.css" \/>/,
          "",
        )
        .replace(/\s*<script src="\/motion\/motion.js"><\/script>/, "")
        .replace("<title>טוקבק</title>", "<title>טוקבק עיצוב</title>")
        .replace(
          "</head>",
          `  <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="טוקבק עיצוב" />
    <style>
      /* Prototype: ship Levit with the site, so phones without the font
         installed show it too. Overrides the local()-only face in tokens.css. */
      @font-face {
        font-family: "Talkback Levit";
        src: local("Levit_1950 Black Extended"), local("Levit_1950-BlackExtended"),
          url("${base}fonts/levit-1950-black-extended.woff2") format("woff2");
        font-weight: 900;
        font-style: normal;
        font-display: swap;
      }
      /* Design: Narkis Block for all text except Levit titles. */
      @font-face {
        font-family: "Narkis Block";
        src: url("${base}fonts/NarkisBlock-Regular.otf") format("opentype");
        font-weight: 400;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: "Narkis Block";
        src: url("${base}fonts/NarkisBlock-Medium.otf") format("opentype");
        font-weight: 500;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: "Narkis Block";
        src: url("${base}fonts/NarkisBlock-Bold.otf") format("opentype");
        font-weight: 700;
        font-style: normal;
        font-display: swap;
      }
      @font-face {
        font-family: "Narkis Block";
        src: url("${base}fonts/NarkisBlock-Black.otf") format("opentype");
        font-weight: 900;
        font-style: normal;
        font-display: swap;
      }
    </style>
    <script>window.__TALKBACK_DATA__=${data};</script>
    <script>window.__TB=${JSON.stringify(base)};window.__TB_TREE=${process.env.PROTOTYPE_TREE === "1"};</script>
    <script>${mock}</script>
    <script>${tree}</script>
    <style>${motionCss}</style>
  </head>`,
        )
        .replace("</body>", `  <script>${motion}</script>\n  </body>`);
    },
    // GitHub Pages: any address (e.g. /sessions/8) opens the app.
    closeBundle() {
      const out = here("../dist-prototype/");
      copyFileSync(out + "index.html", out + "404.html");
      // Phone home screen: opens like an app, at this site's address.
      const manifest = JSON.parse(readFileSync(out + "manifest.json", "utf8"));
      manifest.name = "טוקבק עיצוב";
      manifest.short_name = "טוקבק עיצוב";
      manifest.theme_color = "#3766e6";
      // The prototype's own icon, so it is not mixed up with the real app.
      mkdirSync(out + "fonts", { recursive: true });
      copyFileSync(
        here("./fonts/levit-1950-black-extended.woff2"),
        out + "fonts/levit-1950-black-extended.woff2",
      );
      for (const f of [
        "NarkisBlock-Regular.otf",
        "NarkisBlock-Medium.otf",
        "NarkisBlock-Bold.otf",
        "NarkisBlock-Black.otf",
      ])
        copyFileSync(here(`./fonts/${f}`), out + `fonts/${f}`);
      for (const icon of ["favicon", "icon-180", "icon-192", "icon-512"])
        copyFileSync(here(`./icons/${icon}.png`), out + `icons/${icon}.png`);
      manifest.id = base;
      manifest.start_url = base;
      manifest.scope = base;
      for (const icon of manifest.icons ?? [])
        icon.src = base + String(icon.src).replace(/^\.?\//, "");
      writeFileSync(out + "manifest.json", JSON.stringify(manifest, null, 2));
    },
  };
}

export default defineConfig({
  base,
  root: here("../client"),
  envDir: here("."),
  define: {
    __LOCAL_DEV__: false,
    // No real sign-in in the prototype.
    "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(
      "https://example.supabase.co",
    ),
    "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify(
      "sb_publishable_prototype",
    ),
  },
  plugins: [prototype(), react()],
  build: { outDir: here("../dist-prototype"), emptyOutDir: true },
  resolve: {
    alias: {
      "@": here("../client"),
      "@shared": here("../shared"),
    },
  },
});
