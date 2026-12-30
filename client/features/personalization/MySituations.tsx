import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { ChooseSituations } from "./ChooseSituations";
import styles from "./Situations.module.css";
import { ABOUT_ME_ID as ID, useSituations } from "./useSituations";

const TAKES_OVER = ["wheel", "pointerdown", "keydown"] as const;

/** "מה מתאר אותי" in the settings of the Personal Area, also for a guest. */
export function MySituations() {
  const { chosen, canChoose } = useSituations();
  // The router doesn't scroll to a hash. `key` repeats it for a second click.
  const block = useRef<HTMLElement>(null);
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash !== `#${ID}`) return;
    const show = () => block.current?.scrollIntoView({ block: "center" });
    show();
    block.current?.focus({ preventScroll: true });
    // What is above it loads later and pushes it down, so it is kept in view
    // until the page settles or the person does something.
    const observer = new ResizeObserver(show);
    observer.observe(document.body);
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const event of TAKES_OVER) removeEventListener(event, stop);
    };
    const timer = setTimeout(stop, 3000);
    for (const event of TAKES_OVER) addEventListener(event, stop);
    return stop;
  }, [hash, key]);
  return (
    <section
      ref={block}
      id={ID}
      tabIndex={-1}
      aria-labelledby={`${ID}-title`}
      className={styles.mine}
    >
      <h3 id={`${ID}-title`}>מה מתאר אותי</h3>
      {canChoose ? (
        <>
          <p>
            {chosen.length
              ? "יש בחירות ששמורות רק במכשיר הזה."
              : "אפשר לבחור מה מתאר אותך, ולראות בעמוד של ישיבה איך היא יכולה להשפיע עליך. הבחירה נשמרת רק במכשיר הזה."}
          </p>
          <ChooseSituations />
        </>
      ) : (
        <p>הדפדפן לא מאפשר לשמור בחירות במכשיר הזה.</p>
      )}
    </section>
  );
}
