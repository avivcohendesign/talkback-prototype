import { DirectionProvider } from "@base-ui/react/direction-provider";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";
import checkbox from "./Checkbox/Checkbox.module.css";
import { Card } from "./Card";
import { Tabs } from "./Tabs";
import button from "./Button/Button.module.css";
import card from "./Card/Card.module.css";
import tabs from "./Tabs/Tabs.module.css";

it("keeps the current styles by default", () => {
  const html = renderToStaticMarkup(
    <Card>
      <Button>Save</Button>
      <Tabs>
        <Tabs.List>
          <Tabs.Tab value="all">All</Tabs.Tab>
        </Tabs.List>
      </Tabs>
    </Card>,
  );
  expect(html).toContain(card.outlined);
  expect(html).toContain(button.primary);
  expect(html).not.toContain(tabs.editorial);
});

it.each(["rtl", "ltr"] as const)(
  "preserves selection and loading semantics in editorial controls (%s)",
  (direction) => {
    const html = renderToStaticMarkup(
      <DirectionProvider direction={direction}>
        <Card variant="editorial">
          <Tabs variant="editorial" value="mine">
            <Tabs.List aria-label="תצוגת ישיבות">
              <Tabs.Tab value="all">הכול</Tabs.Tab>
              <Tabs.Tab value="mine">שלי</Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="mine">ישיבות</Tabs.Panel>
          </Tabs>
          <Button variant="editorial" loading>
            שמירה
          </Button>
        </Card>
      </DirectionProvider>,
    );
    for (const css of [button, card, tabs])
      expect(html).toContain(css.editorial);
    expect(html).not.toContain("variant=");
    expect(html).toMatch(/<button[^>]*aria-selected="false"[^>]*>הכול/);
    expect(html).toMatch(/<button[^>]*aria-selected="true"[^>]*>שלי/);
    expect(html).toMatch(/<button(?=[^>]*data-loading)[^>]*disabled/);
  },
);

it("keeps a selected interest tile labelled and keyboard accessible", () => {
  const html = renderToStaticMarkup(
    <Checkbox variant="tile" checked onCheckedChange={() => {}}>
      חינוך
    </Checkbox>,
  );
  expect(html).toContain(checkbox.tile);
  expect(html).toContain('role="checkbox"');
  expect(html).toContain('aria-checked="true"');
  expect(html).toContain('tabindex="0"');
  expect(html).toContain("חינוך");
});
