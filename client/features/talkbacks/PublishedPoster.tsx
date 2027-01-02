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

type Flake = {
  d: string;
  fill: string;
  x: number;
  size: number;
  fall: number;
  delay: number;
  sway: number;
  swayTime: number;
  spin: number;
  spinTime: number;
};

/** Pieces that fall from above the screen, like real confetti. */
function flakes(): Flake[] {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: 70 }, () => ({
    d: SHAPES[Math.floor(rnd() * SHAPES.length)],
    fill: COLOURS[Math.floor(rnd() * COLOURS.length)],
    x: rnd() * 100,
    size: 0.45 + rnd() * 0.6,
    fall: 2.6 + rnd() * 2,
    delay: rnd() * 1.6,
    sway: 12 + rnd() * 40,
    swayTime: 0.7 + rnd() * 0.9,
    spin: (rnd() > 0.5 ? 1 : -1) * (360 + rnd() * 720),
    spinTime: 0.9 + rnd() * 1.4,
  }));
}
const FLAKES = flakes();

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
  const bubble = useRef<HTMLDivElement>(null);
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
      <div className={styles.rain} aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className={styles.flake}
            style={
              {
                insetInlineStart: `${f.x}%`,
                "--fall": `${f.fall}s`,
                "--delay": `${f.delay}s`,
              } as CSSProperties
            }
          >
            <span
              className={styles.sway}
              style={
                { "--sway": `${f.sway}px`, "--sway-time": `${f.swayTime}s` } as CSSProperties
              }
            >
              <svg
                viewBox="0 0 40 36"
                style={
                  {
                    "--spin": `${f.spin}deg`,
                    "--spin-time": `${f.spinTime}s`,
                    "--size": f.size,
                  } as CSSProperties
                }
              >
                <path d={f.d} fill={f.fill} />
              </svg>
            </span>
          </span>
        ))}
      </div>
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
        <div ref={bubble} className={styles.bubble}>
          <p className={styles.committee}>{committee}</p>
          <p className={styles.body}>{body}</p>
        </div>
        <div className={styles.actions}>
          <button
            ref={back}
            type="button"
            className={styles.primary}
            onClick={() => {
              const from = bubble.current?.getBoundingClientRect();
              onClose();
              if (from) flyToList(from, committee, body);
            }}
          >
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

/**
 * Design (Jan 2): back in the discussion, the cream bubble flies from the
 * poster to its place in the list and turns into the blue "הטוקבק שלך".
 */
function flyToList(from: DOMRect, committee: string, body: string) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let tries = 0;
  const find = () =>
    [...document.querySelectorAll<HTMLElement>("[data-mine]")].find((card) =>
      card.textContent?.includes(body.slice(0, 40)),
    );
  const start = () => {
    const target = find();
    if (!target) {
      if (++tries < 30) window.setTimeout(start, 100);
      return;
    }
    target.scrollIntoView({ block: "center" });
    const to = target.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = styles.flyer;
    ghost.innerHTML = "";
    const title = document.createElement("p");
    title.textContent = committee;
    const text = document.createElement("p");
    text.textContent = body;
    ghost.append(title, text);
    Object.assign(ghost.style, {
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
    });
    document.body.appendChild(ghost);
    target.style.visibility = "hidden";
    const flight = ghost.animate(
      [
        {
          left: `${from.left}px`,
          top: `${from.top}px`,
          width: `${from.width}px`,
          height: `${from.height}px`,
          background: "#f2f0e8",
          color: "#21164a",
        },
        {
          left: `${(from.left + to.left) / 2}px`,
          top: `${Math.min(from.top, to.top) - 40}px`,
          width: `${(from.width + to.width) / 2}px`,
          height: `${(from.height + to.height) / 2}px`,
          background: "#f2f0e8",
          color: "#21164a",
          offset: 0.45,
        },
        {
          left: `${to.left}px`,
          top: `${to.top}px`,
          width: `${to.width}px`,
          height: `${to.height}px`,
          background: "#3766e6",
          color: "#ffffff",
        },
      ],
      { duration: 700, easing: "cubic-bezier(0.5, 0, 0.2, 1)", fill: "forwards" },
    );
    flight.finished.then(() => {
      target.style.visibility = "";
      ghost.remove();
      target.animate(
        [{ transform: "scale(1.035)" }, { transform: "scale(1)" }],
        { duration: 320, easing: "cubic-bezier(0.3, 1.6, 0.5, 1)" },
      );
    });
  };
  window.setTimeout(start, 60);
}
