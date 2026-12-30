import { useState, type CSSProperties, type ReactNode } from "react";
import { PosterBubbles } from "./PosterBubbles";
import styles from "./LoadingPoster.module.css";

/** Design: the poster shown while a screen changes is picked at random, so
 *  every arrival is a little different. Six in all: the bubble grid and five
 *  posters with their own motion. Decorative only (aria-hidden). */

const CREAM = "#f3f0e9";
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

/** 1. Blue, "let's make change": lines rise, the yellow bubble pops in. */
function ChangeBlue() {
  return (
    <Poster color={BLUE}>
      <text
        x={390}
        y={470}
        textAnchor="middle"
        className={`${styles.levit} ${styles.small} ${styles.fade}`}
        style={delay(0.05)}
      >
        טוקבק
      </text>
      <Lines
        lines={ChangeLines}
        ys={ChangeYs}
        anim="rise"
        start={0.15}
        step={0.14}
      />
      <path
        className={styles.popTail}
        style={{ ...delay(0.7), transformOrigin: "133px 1498px" }}
        fill={YELLOW}
        d="M79 1262 355 1194 358 1476 202 1472 207 1545 133 1498z"
      />
    </Poster>
  );
}

/** 5. Green, same poster, different motion: the words drop in, the bubble
 *  slides in from the side. */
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
      <text
        x={390}
        y={470}
        textAnchor="middle"
        className={`${styles.levit} ${styles.small} ${styles.fade}`}
        style={delay(1)}
      >
        טוקבק
      </text>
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
  ChangeBlue,
  QuoteRed,
  Signs,
  QuoteBlue,
  ChangeGreen,
];

/** Mounted with a fresh `key` on every arrival, so the pick is new each time. */
export function LoadingPoster() {
  const [pick] = useState(() => Math.floor(Math.random() * POSTERS.length));
  const Pick = POSTERS[pick];
  return <Pick />;
}
