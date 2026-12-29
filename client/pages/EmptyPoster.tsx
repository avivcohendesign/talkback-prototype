import type { ReactNode } from "react";
import styles from "./EmptyPoster.module.css";

const BUBBLE = "M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z";

/** Design: an empty list is a small poster in the loading screens' style,
 *  with a line in Levit that invites the first step. */
export function EmptyPoster({
  title,
  children,
  tone = "blue",
}: {
  title: string;
  children?: ReactNode;
  tone?: "blue" | "red" | "pink" | "yellow" | "green";
}) {
  return (
    <div className={styles.poster} data-tone={tone}>
      <svg viewBox="0 0 70 56" className={styles.art} aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            className={styles.b}
            style={{ animationDelay: `${0.15 + i * 0.07}s` }}
            transform={`translate(${(i % 3) * 25} ${Math.floor(i / 3) * 31})`}
            d={BUBBLE}
          />
        ))}
      </svg>
      <p className={styles.title}>{title}</p>
      {children ? <p className={styles.text}>{children}</p> : null}
    </div>
  );
}
