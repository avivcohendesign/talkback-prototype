import {
  SITUATION_FAMILIES,
  SITUATIONS,
  type Situation,
} from "@shared/situations";
import { useId, useState } from "react";
import { Button, Checkbox } from "../../components";
import styles from "./Situations.module.css";

/**
 * Every situation that a person can choose: the regular ones by family, and the
 * sensitive ones in a closed box. It only reports a change.
 */
export function SituationPicker({
  chosen,
  onChange,
}: {
  chosen: string[];
  onChange: (id: string, isChosen: boolean) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const boxId = useId();

  const options = (situations: Situation[]) => (
    <div className={styles.options}>
      {situations.map(({ id, label_he }) => (
        <Checkbox
          variant="pill"
          key={id}
          checked={chosen.includes(id)}
          onCheckedChange={(checked) => onChange(id, checked)}
        >
          {label_he}
        </Checkbox>
      ))}
    </div>
  );

  return (
    <div className={styles.picker}>
      {SITUATION_FAMILIES.map(({ id, name_he }) => (
        <fieldset key={id}>
          <legend>{name_he}</legend>
          {options(SITUATIONS.filter(({ family }) => family === id))}
        </fieldset>
      ))}
      <section aria-labelledby={`${boxId}-title`} className={styles.box}>
        <p id={`${boxId}-title`} className={styles.boxTitle}>
          מצבים אישיים יותר
        </p>
        <p>כמו מחלה, מוגבלות או קצבה. גם זו רשות, והם לא מוצגים עד שפותחים.</p>
        <Button
          variant="secondary"
          aria-expanded={isOpen}
          aria-controls={boxId}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? "להסתיר את האפשרויות" : "להציג את האפשרויות"}
        </Button>
        <div id={boxId} hidden={!isOpen} className={styles.sensitive}>
          {options(SITUATIONS.filter(({ sensitive }) => sensitive))}
          <p>
            <strong>מה קורה עם הבחירה:</strong> היא נשמרת רק במכשיר הזה. היא לא
            נשלחת אלינו, לא מצורפת להצעות שלך ולא מופיעה בהתראות.
          </p>
          <p>
            <strong>כדאי לדעת:</strong> מי שמשתמש במכשיר הזה יכול לראות מה בחרת
            ואיזה הסבר מוצג לך.
          </p>
        </div>
      </section>
    </div>
  );
}
