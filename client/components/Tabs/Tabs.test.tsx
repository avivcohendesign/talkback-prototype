/// <reference types="node" />
import { readFileSync } from "node:fs";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Tabs } from "./Tabs";

// SSR has no geometry. Guard the remeasurement trigger here and check the
// resulting position in the gallery by switching directions without resizing.
it("resets list measurements on direction changes without resetting selection", () => {
  const source = readFileSync(new URL("./Tabs.tsx", import.meta.url), "utf8");
  expect(source).toContain("const direction = useDirection()");
  expect(source).toMatch(/<BaseTabs\.List\s+key=\{direction\}/);
  expect(source).not.toMatch(/<BaseTabs\.Root\s+key=/);
});

it("highlights the selected Mine tab in RTL using Base UI's physical left offset", () => {
  const html = renderToStaticMarkup(
    <DirectionProvider direction="rtl">
      <Tabs value="mine">
        <Tabs.List aria-label="תצוגת ישיבות">
          <Tabs.Tab value="all">הכול</Tabs.Tab>
          <Tabs.Tab value="mine">שלי</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="all">All</Tabs.Panel>
        <Tabs.Panel value="mine">Mine</Tabs.Panel>
      </Tabs>
    </DirectionProvider>,
  );
  expect(html).toMatch(/<button[^>]*aria-selected="false"[^>]*>הכול/);
  expect(html).toMatch(/<button[^>]*aria-selected="true"[^>]*>שלי/);
  const css = readFileSync(
    new URL("./Tabs.module.css", import.meta.url),
    "utf8",
  );
  expect(css).toContain('.tab[aria-selected="true"]');
  const indicator = css.match(/\.indicator\s*\{([^}]+)\}/)?.[1];
  expect(indicator).toContain("left: 0");
  expect(indicator).toContain("translate: var(--active-tab-left) 0");
});
