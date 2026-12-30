import type { ReactNode } from "react";
import { Button } from "../../components";
import styles from "./ChoiceStep.module.css";

/**
 * The screen of a step in which people choose: a banner, the choices, which
 * scroll with it, and the buttons, which stay in view.
 */
export function ChoiceStep({
  titleId,
  title,
  text,
  colour,
  children,
  error,
  next,
  onSkip,
  skipDisabled = false,
}: {
  /** Names the group of choices, for screen readers. */
  titleId: string;
  title: string;
  text: string;
  colour: "blue" | "red";
  children: ReactNode;
  /** With the buttons, so it is seen wherever the person is in the list. */
  error?: string;
  next: {
    label: string;
    disabled: boolean;
    loading?: boolean;
    onClick: () => void;
  };
  onSkip: () => void;
  skipDisabled?: boolean;
}) {
  return (
    <>
      <div className={styles.scroll}>
        <header className={styles.banner} data-colour={colour}>
          <h1 id={titleId}>{title}</h1>
        </header>
        <div className={styles.content}>
          <p className={styles.text}>{text}</p>
          {children}
        </div>
      </div>
      <div className={styles.bar}>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <Button
          variant="choice"
          loading={next.loading}
          disabled={next.disabled}
          onClick={next.onClick}
        >
          {next.label}
        </Button>
        <Button
          variant="ghost"
          className={styles.skip}
          disabled={skipDisabled}
          onClick={onSkip}
        >
          דילוג
        </Button>
      </div>
    </>
  );
}
