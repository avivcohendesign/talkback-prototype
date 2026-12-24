import { useState } from "react";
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
  const slide = INTRO_SLIDES[index];
  const isLast = index === INTRO_SLIDES.length - 1;
  return (
    <>
      <div
        className={styles.story}
        data-slide={index}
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
          onClick={() => (isLast ? onDone() : setIndex(index + 1))}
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
