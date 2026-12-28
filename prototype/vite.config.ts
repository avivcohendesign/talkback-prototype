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
    },
    // The site lives under /talkback-prototype/, not at the domain's root.
    transform(code, id) {
      if (!/\/client\/.*\.tsx$/.test(id)) return;
      let out = code
        .replace(/src="\/art\//g, 'src={import.meta.env.BASE_URL + "art/')
        .replace(/(src=\{import\.meta\.env\.BASE_URL \+ "art\/[^"]*")/g, "$1}")
        .replace(/src=\{`\/art\//g, "src={`${import.meta.env.BASE_URL}art/");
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
      return html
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
      /* Design: Google Sans for reading text (OFL, from Fontsource). */
      @font-face {
        font-family: "Google Sans";
        src: url("${base}fonts/google-sans-hebrew-wght-normal.woff2") format("woff2");
        font-weight: 400 700;
        font-style: normal;
        font-display: swap;
        unicode-range: U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F;
      }
      @font-face {
        font-family: "Google Sans";
        src: url("${base}fonts/google-sans-latin-wght-normal.woff2") format("woff2");
        font-weight: 400 700;
        font-style: normal;
        font-display: swap;
        unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
      }
      /* Design: Frank Ruhl Libre for card titles and committee names (OFL, Fontsource). */
      @font-face {
        font-family: "Frank Ruhl Libre";
        src: url("${base}fonts/frank-ruhl-libre-hebrew-wght-normal.woff2") format("woff2");
        font-weight: 300 900;
        font-style: normal;
        font-display: swap;
        unicode-range: U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F;
      }
      @font-face {
        font-family: "Frank Ruhl Libre";
        src: url("${base}fonts/frank-ruhl-libre-latin-wght-normal.woff2") format("woff2");
        font-weight: 300 900;
        font-style: normal;
        font-display: swap;
        unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD;
      }
    </style>
    <script>window.__TALKBACK_DATA__=${data};</script>
    <script>window.__TB=${JSON.stringify(base)};window.__TB_TREE=${process.env.PROTOTYPE_TREE === "1"};</script>
    <script>${mock}</script>
    <script>${tree}</script>
  </head>`,
        );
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
        "google-sans-hebrew-wght-normal.woff2",
        "google-sans-latin-wght-normal.woff2",
        "frank-ruhl-libre-hebrew-wght-normal.woff2",
        "frank-ruhl-libre-latin-wght-normal.woff2",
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
