import { useRef, useState } from "react";
import { Button } from "../../components";
import { IllustrationIcon } from "../topics/TopicIcon";
import { INTRO_SLIDES } from "./text";
import styles from "./Onboarding.module.css";

/**
 * How Talkback works, in three slides inside the one step. Static: it makes no
 * request, and the slide isn't in the address.
 */
export function IntroStep({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  // Demo: swipe between the slides too, not only "הבא". Hebrew reads right to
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
        <header className={styles.masthead}>
          <h1>{slide.title}</h1>
          <div className={styles.art} aria-hidden="true">
            {index === 0 && (
              <>
                <IllustrationIcon name="education" />
                <IllustrationIcon name="justice" />
                <IllustrationIcon name="transport" />
              </>
            )}
            {index === 1 && (
              <>
                <span className={styles.reply}>...</span>
                <span className={styles.reply}>!</span>
              </>
            )}
            {index === 2 &&
              [1, 2, 3, 4, 5].map((rank) => (
                <span key={rank} className={styles.rank}>
                  {rank}
                </span>
              ))}
          </div>
        </header>
        <div className={styles.reading}>
          <div className={styles.progress}>
            <p dir="ltr" className={styles.position}>
              {index + 1}/{INTRO_SLIDES.length}
            </p>
            {INTRO_SLIDES.map((item, i) => (
              <span
                key={item.title}
                data-active={i <= index}
                aria-hidden="true"
              />
            ))}
          </div>
          <p className={styles.text}>{slide.text}</p>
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
