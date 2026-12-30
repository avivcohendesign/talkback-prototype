import styles from "./PosterBubbles.module.css";

/** Design: the bubble grid shown on the poster while a screen changes.
 *  Real elements (not a background image), so the pop plays on every mount. */
export function PosterBubbles() {
  return (
    <div className={styles.poster} aria-hidden="true">
      <svg viewBox="0 0 95 118" className={styles.svg}>
        <g transform="translate(0 0)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.00s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(25 0)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.06s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(50 0)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.12s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(75 0)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.18s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(0 31)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.24s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(25 31)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.30s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(50 31)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.36s" }}
            fill="#fcd37b"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(75 31)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.42s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(0 62)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.48s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(25 62)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.54s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(50 62)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.60s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(75 62)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.66s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(0 93)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.72s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(25 93)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.78s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(50 93)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.84s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
        <g transform="translate(75 93)">
          <path
            className={styles.b}
            style={{ animationDelay: "0.90s" }}
            fill="#f2f0e8"
            d="M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z"
          />
        </g>
      </svg>
    </div>
  );
}
