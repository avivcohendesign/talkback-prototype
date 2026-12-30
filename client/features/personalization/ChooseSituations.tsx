import { Button, Dialog } from "../../components";
import { SituationPicker } from "./SituationPicker";
import { forgetChoices } from "./situationStore";
import styles from "./Situations.module.css";
import { useSituations } from "./useSituations";

/**
 * The button in the settings that opens "מה מתאר אותך?". The choices are named
 * only inside the window, because other people may see the screen.
 */
export function ChooseSituations() {
  const { chosen, choose } = useSituations();
  return (
    <Dialog
      trigger={
        <Button variant="secondary">
          {chosen.length ? "לשנות מה מתאר אותי" : "לבחור מה מתאר אותי"}
        </Button>
      }
      className={styles.window}
      title="מה מתאר אותך?"
      description="לא חובה. אפשר לבחור כמה תשובות, ובישיבות שקשורות אליהן יוצג איך זה יכול להשפיע עליך."
      footer={
        <>
          <Button
            variant="ghost"
            disabled={!chosen.length}
            onClick={forgetChoices}
          >
            למחוק את כל הבחירות
          </Button>
          <Dialog.Close render={<Button>סיום</Button>} />
        </>
      }
    >
      <div className={styles.choices}>
        <p>
          כל בחירה נשמרת מיד, ורק במכשיר הזה. היא לא נשלחת אלינו. גם בלי לבחור
          רואים את כל הדיונים.
        </p>
        <SituationPicker chosen={chosen} onChange={choose} />
      </div>
    </Dialog>
  );
}
