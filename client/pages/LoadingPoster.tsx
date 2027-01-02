import { useState, type CSSProperties, type ReactNode } from "react";
import { useLocation } from "react-router";
import { PosterBubbles } from "./PosterBubbles";
import styles from "./LoadingPoster.module.css";

/** Design: the poster shown while a screen changes is picked at random, so
 *  every arrival is a little different. Six in all: the bubble grid and five
 *  posters with their own motion. Decorative only (aria-hidden). */

const CREAM = "#f2f0e8";
const YELLOW = "#fcd37b";
const BLUE = "#3766e6";
const RED = "#fd5c57";
const GREEN = "#007c40";

const delay = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

function Poster({ color, children }: { color: string; children: ReactNode }) {
  return (
    <div
      className={styles.poster}
      style={{ background: color }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 780 1688" className={styles.svg}>
        {children}
      </svg>
    </div>
  );
}

/** Moves a word. iOS Safari draws an animated SVG text inside a box the size
 *  of its letters' advance, so a letter that reaches past it (the right side
 *  of ש in Levit) was cut off. A near-invisible rect the size of the poster
 *  gives the moving group a box large enough for every letter. */
function Anim({
  className,
  style,
  children,
}: {
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <g className={className} style={style}>
      <rect width={780} height={1688} fill="#000" fillOpacity={0.002} />
      {children}
    </g>
  );
}

/** Large Levit lines, centred on the poster. */
function Lines({
  lines,
  ys,
  anim,
  start,
  step,
}: {
  lines: string[];
  ys: number[];
  anim: string;
  start: number;
  step: number;
}) {
  return (
    <>
      {lines.map((t, i) => (
        <Anim key={t} className={styles[anim]} style={delay(start + i * step)}>
          <text x={390} y={ys[i]} textAnchor="middle" className={styles.levit}>
            {t}
          </text>
        </Anim>
      ))}
    </>
  );
}

const ChangeLines = ["בואו", "נייצר", "שינוי"];
const ChangeYs = [705, 910, 1115];

/** 1. Figma (Dec 30): yellow, with a big blue bubble that unfurls from its
 *  tail; "טוקבק" fades in, the lines rise, the megaphone pops. */
function ChangeYellow() {
  return (
    <Poster color={YELLOW}>
      <g
        className={styles.unfurl}
        style={{ ...delay(0.05), transformOrigin: "666px 1684px" }}
      >
        <path
          fill={BLUE}
          transform="translate(38 66) scale(2)"
          d="M70.3926 0L0 23.5085V518.21L16.6469 752.784L114.15 767.093H250.179L313.913 809L293.937 742.052H361L345.78 37.8181L325.804 0H70.3926Z"
        />
      </g>
      <text
        x={391}
        y={412}
        textAnchor="middle"
        className={`${styles.levit} ${styles.small} ${styles.fade}`}
        style={delay(0.35)}
      >
        טוקבק
      </text>
      <Lines
        lines={ChangeLines}
        ys={ChangeYs}
        anim="rise"
        start={0.45}
        step={0.14}
      />
      <g
        className={styles.popTail}
        style={{ ...delay(1), transformOrigin: "390px 1300px" }}
      >
        <g transform="translate(282 1204) scale(2)" fill={YELLOW}>
          <path d="M13.856 24.5046H0V49.9996H13.856V24.5046Z" />
          <path d="M98.6545 12.1865L115.737 0L119.397 6.09325L102.315 18.2797L98.6545 12.1865Z" />
          <path d="M126.16 28.0291H106.637V35.341H126.16V28.0291Z" />
          <path d="M102.315 45.0901L119.397 57.2766L115.737 63.3698L98.6545 51.1833L102.315 45.0901Z" />
          <path d="M50.4292 63.1066L22.7237 57.2766L22.7237 101H39.8469L50.4292 63.1066Z" />
          <path d="M89.7867 0.672366L18.8441 23.853V49.7932L89.7867 66.6268V0.672366Z" />
        </g>
      </g>
    </Poster>
  );
}

/** 5. Green: the words drop in, the yellow bubble slides in from the side.
 *  Figma (Dec 30): no "טוקבק" on this one. */
function ChangeGreen() {
  return (
    <Poster color={GREEN}>
      <Lines
        lines={ChangeLines}
        ys={ChangeYs}
        anim="drop"
        start={0.1}
        step={0.18}
      />
      <path
        className={styles.slideIn}
        style={delay(0.6)}
        fill={YELLOW}
        d="M133 1263 410 1195 413 1477 256 1473 261 1545 187 1499z"
      />
    </Poster>
  );
}

/** Seven pillars of the committee icon. */
function Pillars({
  color,
  x0,
  step,
  y0,
  y1,
  w,
  base,
}: {
  color: string;
  x0: number;
  step: number;
  y0: number;
  y1: number;
  w: number;
  base: number;
}) {
  return (
    <>
      {Array.from({ length: 7 }, (_, i) => (
        <rect
          key={i}
          className={styles.grow}
          style={{
            ...delay(base + i * 0.05),
            transformOrigin: `${x0 + i * step + w / 2}px ${y1}px`,
          }}
          x={x0 + i * step}
          y={y0}
          width={w}
          height={y1 - y0}
          fill={color}
        />
      ))}
    </>
  );
}

const QuoteLines = ["מה", "שחשוב", "לכם", "מגיע", "ישירות", "לועדות", "הכנסת"];

/** 2. Red, the quote in a cream bubble: it pops from its tail, lines slam in. */
function QuoteRed() {
  const ys = [288, 413, 540, 665, 790, 915, 1040];
  return (
    <Poster color={RED}>
      <path
        className={styles.popTail}
        style={{ ...delay(0.05), transformOrigin: "353px 1415px" }}
        fill={CREAM}
        d="M203 167 780 124 780 1118 353 1415 581 1079 238 1078z"
      />
      {QuoteLines.map((t, i) => (
        <Anim
          key={t}
          className={styles.fromRight}
          style={delay(0.45 + i * 0.07)}
        >
          <text
            x={i === 0 ? 598 : 738}
            y={ys[i]}
            className={`${styles.levit} ${styles.quote}`}
          >
            {t}
          </text>
        </Anim>
      ))}
      <path
        className={`${styles.fromRight}`}
        style={delay(0.45)}
        fill="#21164a"
        d="M627 150h58l-45 105h-47zM696 150h56l-50 105h-47z"
      />
      <rect
        x={103}
        y={1472}
        width={138}
        height={13}
        fill="#21164a"
        className={styles.fade}
        style={delay(0.95)}
      />
      <rect
        x={103}
        y={1556}
        width={138}
        height={13}
        fill="#21164a"
        className={styles.fade}
        style={delay(0.95)}
      />
      <Pillars
        color="#21164a"
        x0={118}
        step={19}
        y0={1492}
        y1={1548}
        w={11}
        base={1}
      />
    </Poster>
  );
}

const QuoteBlueLines = ["מה", "שחשוב", "לכם", "מגיע", "ישירות", "לכנסת"];

/** 4. Blue, black bubble with serif type: the bubble unfurls from its tail,
 *  the words fade up one at a time. */
function QuoteBlue() {
  const ys = [335, 440, 540, 640, 740, 845];
  return (
    <Poster color={BLUE}>
      <path
        className={styles.unfurl}
        style={{ ...delay(0.05), transformOrigin: "404px 1418px" }}
        fill="#21164a"
        d="M336 252 780 226 780 1072 404 1418 668 953 379 969z"
      />
      {QuoteBlueLines.map((t, i) => (
        <Anim key={t} className={styles.fadeUp} style={delay(0.55 + i * 0.13)}>
          <text x={738} y={ys[i]} className={styles.serif}>
            {t}
          </text>
        </Anim>
      ))}
      <rect
        x={121}
        y={1445}
        width={197}
        height={20}
        fill={CREAM}
        className={styles.fade}
        style={delay(1.05)}
      />
      <rect
        x={121}
        y={1562}
        width={197}
        height={20}
        fill={CREAM}
        className={styles.fade}
        style={delay(1.05)}
      />
      <Pillars
        color={CREAM}
        x0={138}
        step={27}
        y0={1475}
        y1={1552}
        w={12}
        base={1.1}
      />
    </Poster>
  );
}

/** 3. Red, "turning protest into...": three signs are raised from below. */
function Signs() {
  const sign = (
    x: number,
    y: number,
    w: number,
    h: number,
    stick: number,
    d: number,
    rot: number,
  ) => (
    <g
      className={styles.raise}
      style={{
        ...delay(d),
        transformOrigin: `${stick}px 1688px`,
        ["--tilt" as string]: `${rot}deg`,
      }}
    >
      <rect
        x={stick - 18}
        y={y + h - 10}
        width={36}
        height={1688 - y - h + 40}
        fill="#21164a"
        stroke={RED}
        strokeWidth={8}
      />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        fill="#21164a"
        stroke={RED}
        strokeWidth={10}
      />
    </g>
  );
  return (
    <Poster color={RED}>
      {sign(20, 640, 320, 300, 170, 0.05, -4)}
      {sign(470, 700, 290, 280, 620, 0.2, 4)}
      {sign(115, 520, 550, 480, 390, 0.4, 0)}
      <Anim
        className={styles.pop}
        style={{ ...delay(1), transformOrigin: "390px 700px" }}
      >
        <text
          x={390}
          y={640}
          textAnchor="middle"
          className={`${styles.levit} ${styles.sign}`}
          fill="#fff"
        >
          הופכים
        </text>
      </Anim>
      <Anim
        className={styles.pop}
        style={{ ...delay(1.12), transformOrigin: "390px 750px" }}
      >
        <text
          x={390}
          y={790}
          textAnchor="middle"
          className={`${styles.levit} ${styles.sign}`}
          fill="#fff"
        >
          מחאה
        </text>
      </Anim>
      <Anim
        className={styles.pop}
        style={{ ...delay(1.24), transformOrigin: "390px 900px" }}
      >
        <text
          x={390}
          y={940}
          textAnchor="middle"
          className={`${styles.levit} ${styles.sign}`}
          fill="#fff"
        >
          לטוקבק
        </text>
      </Anim>
    </Poster>
  );
}

const POSTERS = [
  PosterBubbles,
  ChangeYellow,
  QuoteRed,
  Signs,
  QuoteBlue,
  ChangeGreen,
];

/** Mounted with a fresh `key` on every arrival, so the pick is new each time. */
/** The part of the app a path belongs to, for showing the poster once. */
function sectionOf(pathname: string) {
  const first = pathname.split("/").filter(Boolean)[0] ?? "";
  return first || "home";
}

/**
 * Design (Jan 2): the big poster only the first time each part of the app
 * (home, sessions, committees, personal area…) opens in this tab. After that
 * screens change without it.
 */
export function LoadingPoster() {
  const { pathname } = useLocation();
  const [pick] = useState(() => {
    const key = `tb-poster:${sectionOf(pathname)}`;
    try {
      if (sessionStorage.getItem(key)) return -1;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage blocked: show it.
    }
    return Math.floor(Math.random() * POSTERS.length);
  });
  if (pick < 0) return null;
  const Pick = POSTERS[pick];
  return <Pick />;
}
