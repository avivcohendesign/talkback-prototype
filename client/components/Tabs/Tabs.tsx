import { useDirection } from "@base-ui/react/direction-provider";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import type { ComponentProps, ReactNode } from "react";
import { cx, type PlainClassName } from "../../lib/cx";
import styles from "./Tabs.module.css";

export type TabsProps = PlainClassName<ComponentProps<typeof BaseTabs.Root>> & {
  children: ReactNode;
  variant?: "default" | "editorial";
};

/**
 * Switch between panels of content.
 *
 *     <Tabs defaultValue="details">
 *       <Tabs.List>
 *         <Tabs.Tab value="details">Details</Tabs.Tab>
 *         <Tabs.Tab value="people">People</Tabs.Tab>
 *       </Tabs.List>
 *       <Tabs.Panel value="details">...</Tabs.Panel>
 *       <Tabs.Panel value="people">...</Tabs.Panel>
 *     </Tabs>
 */
export function Tabs({ variant, className, ...props }: TabsProps) {
  return (
    <BaseTabs.Root
      className={cx(
        styles.root,
        variant === "editorial" && styles.editorial,
        className,
      )}
      {...props}
    />
  );
}

function List({
  className,
  children,
  ...props
}: PlainClassName<ComponentProps<typeof BaseTabs.List>>) {
  const direction = useDirection();
  return (
    // Mirroring can move tabs without a resize. Recreate the list's measurement
    // observer after the flip while keeping selection in the existing root.
    <BaseTabs.List
      key={direction}
      className={cx(styles.list, className)}
      {...props}
    >
      {children}
      <BaseTabs.Indicator className={styles.indicator} />
    </BaseTabs.List>
  );
}

function Tab({
  className,
  ...props
}: PlainClassName<ComponentProps<typeof BaseTabs.Tab>>) {
  return <BaseTabs.Tab className={cx(styles.tab, className)} {...props} />;
}

function Panel({
  className,
  ...props
}: PlainClassName<ComponentProps<typeof BaseTabs.Panel>>) {
  return <BaseTabs.Panel className={cx(styles.panel, className)} {...props} />;
}

Tabs.List = List;
Tabs.Tab = Tab;
Tabs.Panel = Panel;
