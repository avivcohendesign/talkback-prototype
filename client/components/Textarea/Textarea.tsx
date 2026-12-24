import { Field as BaseField } from "@base-ui/react/field";
import type { ComponentProps } from "react";
import { cx } from "../../lib/cx";
import styles from "./Textarea.module.css";

export type TextareaProps = ComponentProps<"textarea">;

/**
 * A multi-line text box. Base UI has no textarea, so this draws a plain one
 * through its Field control, styled to match <Input>. Put it inside a <Field>
 * so it gets a label, a hint and an error message.
 */
export function Textarea({
  className,
  rows = 4,
  id,
  name,
  disabled,
  value,
  defaultValue,
  ...props
}: TextareaProps) {
  return (
    <BaseField.Control
      id={id}
      name={name}
      disabled={disabled}
      value={value}
      defaultValue={defaultValue}
      render={
        <textarea
          className={cx(styles.textarea, className)}
          rows={rows}
          {...props}
        />
      }
    />
  );
}
