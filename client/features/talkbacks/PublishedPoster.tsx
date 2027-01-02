import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import styles from "./PublishedPoster.module.css";

/** Confetti in the design language: bubbles, quote marks, talkbacks, bars. */
const SHAPES = [
  "M0 0h40v26H18L8 36l2-10H0z",
  "M0 2 34 0l2 24H26l6 10-16-10H2z",
  "M4 0h10L8 20H0zm16 0h10l-6 20h-8z",
  "M2 4h20v12h-6l-3 5v-5H2z",
  "M0 0h26l-2 8H2z",
  "M0 0l20 4L6 20z",
];
const COLOURS = ["#fcd37b", "#fd5c57", "#f2f0e8", "#007c40", "#21164a", "#fcd37b", "#f2f0e8"];

type Piece = {
  d: string;
  fill: string;
  x: number;
  y: number;
  r: number;
  s: number;
  delay: number;
};

/** The same scatter every time: a small seeded random. */
function scatter(): Piece[] {
  let seed = 7;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const pieces: Piece[] = [];
  for (let i = 0; i < 40; i++) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = rnd() * 96;
      y = rnd() * 38;
      tries++;
    } while (tries < 20 && x > 10 && x < 90 && y > 15 && y < 36);
    pieces.push({
      d: SHAPES[Math.floor(rnd() * SHAPES.length)],
      fill: COLOURS[Math.floor(rnd() * COLOURS.length)],
      x,
      y,
      r: Math.round(rnd() * 360 - 180),
      s: 0.45 + rnd() * 0.7,
      delay: Math.round(rnd() * 450),
    });
  }
  return pieces;
}
const PIECES = scatter();

/**
 * Design (Jan 2, "הטוקבק שלך פורסם"): after posting, a blue poster. Confetti
 * falls into place, "הטוקבק שלך / פורסם!" pops in, the talkback in a cream
 * bubble, and at the bottom "חזרה לדיון" and sharing the session.
 */
export function PublishedPoster({
  committee,
  body,
  onClose,
}: {
  committee: string;
  body: string;
  onClose: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const [shared, setShared] = useState("");

  useEffect(() => {
    back.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    html.classList.add("tb-published-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      html.classList.remove("tb-published-open");
    };
  }, [onClose]);

  async function share() {
    const url = window.location.href;
    const data = { title: committee, text: "מוזמנים להצביע על הטוקבקים לפני הדיון", url };
    try {
      if (navigator.share) await navigator.share(data);
      else {
        await navigator.clipboard.writeText(url);
        setShared("הקישור לישיבה הועתק.");
      }
    } catch {
      // The person closed the share sheet.
    }
  }

  return createPortal(
    <div
      className={styles.poster}
      role="dialog"
      aria-modal="true"
      aria-labelledby="published-title"
    >
      <div className={styles.confetti} aria-hidden="true">
        {PIECES.map((piece, i) => (
          <svg
            key={i}
            viewBox="0 0 40 36"
            style={
              {
                insetInlineStart: `${piece.x}%`,
                insetBlockStart: `${piece.y}%`,
                "--r": `${piece.r}deg`,
                "--s": piece.s,
                "--delay": `${piece.delay}ms`,
              } as CSSProperties
            }
          >
            <path d={piece.d} fill={piece.fill} />
          </svg>
        ))}
      </div>
      <div className={styles.inner}>
        <h2 id="published-title" className={styles.title}>
          <span>הטוקבק שלך</span>
          <span className={styles.big}>פורסם!</span>
        </h2>
        <div className={styles.bubble}>
          <p className={styles.committee}>{committee}</p>
          <p className={styles.body}>{body}</p>
        </div>
        <div className={styles.actions}>
          <button ref={back} type="button" className={styles.primary} onClick={onClose}>
            חזרה לדיון
          </button>
          <button type="button" className={styles.link} onClick={() => void share()}>
            שיתוף הישיבה, כדי שעוד אנשים יצביעו
          </button>
          <p role="status" className={styles.note}>
            {shared}
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
