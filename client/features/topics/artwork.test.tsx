import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { illustrations, illustrationFor, topicArt } from "./artwork";
import { TopicIcon } from "./TopicIcon";

it("resolves the catalog and gallery to local artwork", () => {
  expect(Object.keys(topicArt)).toHaveLength(14);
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

it("uses a labelled fallback for unmapped IDs without building URLs from input", () => {
  expect(illustrationFor("constructor")).toBe("other");
  const html = renderToStaticMarkup(
    <TopicIcon id="../unknown" label="נושא חדש" />,
  );
  expect(html).toContain('src="/art/other.svg"');
  expect(html).toContain('alt="נושא חדש"');
});
