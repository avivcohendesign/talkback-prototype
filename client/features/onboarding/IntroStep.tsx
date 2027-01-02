import { useRef, useState } from "react";
import { Button } from "../../components";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { INTRO_SLIDES } from "./text";
import styles from "./Onboarding.module.css";

/**
 * How Talkback works, in three slides inside the one step. Static: it makes no
 * request, and the slide isn't in the address.
 */
export function IntroStep({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  // Design: swipe between the slides too, not only "הבא". Hebrew reads right to
  // left, so the next slide comes in from the left: a swipe to the right.
  const [dir, setDir] = useState<"next" | "back" | undefined>();
  const start = useRef<{ x: number; y: number } | null>(null);
  const go = (next: number) => {
    if (next < 0 || next >= INTRO_SLIDES.length) return;
    setDir(next > index ? "next" : "back");
    setIndex(next);
  };
  const slide = INTRO_SLIDES[index];
  const isLast = index === INTRO_SLIDES.length - 1;
  return (
    <>
      <div
        key={index}
        className={styles.story}
        data-slide={index}
        data-dir={dir}
        onTouchStart={(event) => {
          const t = event.touches[0];
          start.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(event) => {
          const from = start.current;
          start.current = null;
          if (!from) return;
          const t = event.changedTouches[0];
          const dx = t.clientX - from.x;
          const dy = t.clientY - from.y;
          if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
          go(dx > 0 ? index + 1 : index - 1);
        }}
        aria-live="polite"
        aria-atomic="true"
      >
        {/* Design (Jan 2): a back arrow in the top corner, opposite "דילוג".
            It goes to the previous slide, or back from the first one. */}
        <button
          type="button"
          className={styles.slideBack}
          aria-label="חזרה"
          onClick={() => (index > 0 ? go(index - 1) : history.back())}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
            <path
              d="M4 12h16M13 5l7 7-7 7"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="square"
            />
          </svg>
        </button>
        {/* Design (Figma, Dec 29): each slide is a poster with one speech
            bubble. The Knesset mark sits by the tail on slides 1 and 3. */}
        {index === 2 && (
          <span className={styles.knesset} aria-hidden="true">
            <InterfaceIcon name="house" />
          </span>
        )}
        <div className={styles.speech}>
          <div className={styles.bubble}>
            <h1>{slide.title}</h1>
            <p className={styles.text}>{slide.text}</p>
          </div>
          <span className={styles.tail} aria-hidden="true" />
        </div>
        {index === 0 && (
          <span className={styles.knesset} aria-hidden="true">
            <InterfaceIcon name="house" />
          </span>
        )}
        <div className={styles.dots}>
          <p dir="ltr" className={styles.position}>
            {index + 1}/{INTRO_SLIDES.length}
          </p>
          {INTRO_SLIDES.map((item, i) => (
            <span key={item.title} data-active={i === index} aria-hidden="true">
              <InterfaceIcon name="talkbacks" />
            </span>
          ))}
        </div>
      </div>
      <div className={styles.actions}>
        <Button
          variant="editorial"
          onClick={() => (isLast ? onDone() : go(index + 1))}
        >
          {isLast ? "בואו נתחיל" : "הבא"}
        </Button>
        {/* From any slide, straight to the next step. */}
        <Button variant="ghost" onClick={onDone}>
          דילוג
        </Button>
      </div>
    </>
  );
}
