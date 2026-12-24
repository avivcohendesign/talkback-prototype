import { useId } from "react";
import { Button, Card, Field, Input } from "../../components";
import styles from "./Onboarding.module.css";

/*
 * DEVELOPMENT PREVIEW ONLY (specs/15-onboarding.md, "Verification").
 *
 * Phone verification by SMS isn't built: it gets its own spec. This is the
 * wireframe's screen (Figma 621:381) with its own texts, so that the step has
 * its place in the order. Every field is disabled. It makes no request and
 * keeps nothing.
 *
 * A production build must never show it: a screen that asks for a phone number
 * without checking it would mislead people. The page loads this file only in
 * development (`import.meta.env.DEV`), so it isn't in a production bundle, and
 * SHOW_VERIFY_PREVIEW keeps the step out of the list.
 *
 * Left out of the wireframe on purpose: the prototype's note about typing any
 * number, and the consent line, whose rules aren't written yet (NB-7).
 */

const NOTICE = "תצוגה מקדימה: האימות עדיין לא פעיל. שום דבר לא נשלח ולא נשמר.";
/** The wireframe shows the first three digits of six. */
const CODE = ["4", "8", "2", "", "", ""];

export default function VerifyPreviewStep({ onDone }: { onDone: () => void }) {
  const codeId = useId();
  return (
    <>
      <div className={styles.body}>
        <header className={styles.masthead}>
          <h1>רק לוודא שאת אמיתית</h1>
          <p className={styles.text}>
            כל «גם אני» שווה לאדם אחד. המספר שלך לא יוצג לאף אחד.
          </p>
        </header>
        <div className={styles.form}>
          <p role="note" className={styles.notice}>
            {NOTICE}
          </p>
          <Field label="מספר טלפון">
            <Input type="tel" disabled placeholder="0501234567" />
          </Field>
          <p id={codeId} className={styles.codeLabel}>
            קוד שנשלח ב־SMS
          </p>
          <div role="group" aria-labelledby={codeId} className={styles.code}>
            {CODE.map((digit, index) => (
              <input
                key={index}
                disabled
                inputMode="numeric"
                maxLength={1}
                placeholder={digit}
                aria-label={`${index + 1}/${CODE.length}`}
              />
            ))}
          </div>
          <p className={styles.resend}>
            <span>
              שלחנו קוד ל־<bdi dir="ltr">050-•••••67</bdi>
            </span>
            <Button variant="ghost" size="sm" disabled>
              לשלוח שוב
            </Button>
            <Button variant="ghost" size="sm" disabled>
              לשנות מספר
            </Button>
          </p>
          <Card className={styles.why}>
            <h2>למה צריך אימות?</h2>
            <p>כדי שאי אפשר יהיה לנפח תמיכה. כך הדו״ח שמגיע לוועדה אמין.</p>
          </Card>
        </div>
      </div>
      <div className={styles.actions}>
        <Button variant="editorial" onClick={onDone}>
          המשך
        </Button>
      </div>
    </>
  );
}
