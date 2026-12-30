import { existsSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { illustrations, illustrationFor, topicArt } from "./artwork";
import { ILLUSTRATION_COLOR } from "./colors";
import { TopicDisc, TopicIcon } from "./TopicIcon";

it("resolves the catalog and gallery to local artwork", () => {
  expect(Object.keys(topicArt)).toHaveLength(20);
  const files = new Set(illustrations.map((name) => `/art/${name}.svg`));
  for (const id of Object.keys(topicArt)) {
    const rendered = renderToStaticMarkup(<TopicIcon compact id={id} />);
    expect(rendered).toContain('alt=""');
    for (const [, path] of rendered.matchAll(/src="([^"]+)"/g)) files.add(path);
  }
  for (const path of files) {
    expect(existsSync(`client/public${path}`), path).toBe(true);
  }
});

it("has a drawing without a circle, and the circle's colour, for every active topic", () => {
  for (const id of Object.keys(topicArt)) {
    if (id === "foreign-affairs") continue;
    const html = renderToStaticMarkup(<TopicDisc id={id} />);
    const art = /\/art\/glyph\/([a-z-]+)\.svg/.exec(html)?.[1] ?? "";
    expect(existsSync(`client/public/art/glyph/${art}.svg`), id).toBe(true);
    // The same colour as in the picture itself.
    expect(readFileSync(`client/public/art/${art}.svg`, "utf8")).toMatch(
      new RegExp(`<circle[^>]*fill="${ILLUSTRATION_COLOR[art]}"`, "i"),
    );
  }
});

it("uses a labelled fallback for unmapped IDs without building URLs from input", () => {
  expect(illustrationFor("constructor")).toBe("other");
  const html = renderToStaticMarkup(
    <TopicIcon id="../unknown" label="נושא חדש" />,
  );
  expect(html).toContain('src="/art/other.svg"');
  expect(html).toContain('alt="נושא חדש"');
});
