import type {
  ExplanationContent,
  SessionExplanation,
} from "@shared/schemas/explanations";
import { useMemo } from "react";
import { Link } from "react-router";
import { Button, Card } from "../../components";
import { ABOUT_ME_ID, useSituations } from "../personalization/useSituations";
import { canSuggest, useSuggestion } from "../talkbacks/suggestion";
import { arrange, shuffled, withFullStop } from "./arrange";
import styles from "./ExplanationPanel.module.css";
import { parseExplanation } from "./previousText";

const FROM_TITLE =
  "נכתב בעזרת בינה מלאכותית, לפי סדר היום וידע כללי. ייתכנו טעויות.";
const FROM_TEAM = "הסבר כללי שכתב צוות האתר.";

/** The link to the session on the Knesset's site. Demo sessions have none. */
export function KnessetLink({ url }: { url: string | null | undefined }) {
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      לעמוד הישיבה באתר הכנסת
    </a>
  ) : null;
}

/**
 * The explanation of a session. Everything is visible, and the order is the one
 * in specs/16-personalization.md, "The session page". The official titles are
 * above it, in SessionHeader.
 */
export function ExplanationView({
  explanation: { content, summary_he },
  sourceUrl,
  visit,
  part = "all",
}: {
  explanation: SessionExplanation;
  sourceUrl: string | null | undefined;
  /** See shuffled(). */
  visit: number;
  /**
   * Design (Dec 30): the session page has two tabs. "about" is everything but
   * the general points, which "points" shows at the top of the talkbacks tab.
   */
  part?: "all" | "about" | "points";
}) {
  if (part === "points")
    return content?.on_the_table && content.prompt !== "previous" ? (
      <GeneralPoints content={content} visit={visit} />
    ) : null;
  // A text that the team wrote, also when a title doesn't say what the session
  // is about. Then there are no points and no groups.
  const isPrevious = content?.prompt === "previous";
  const isOurText = !isPrevious && !content?.on_the_table;
  return (
    <>
      {isPrevious ? (
        <PreviousText text={summary_he} />
      ) : !content?.on_the_table ? (
        <Card className={styles.ours}>
          <p>{summary_he}</p>
        </Card>
      ) : (
        <FromTitle
          content={content}
          visit={visit}
          withPoints={part !== "about"}
        />
      )}
      <p className={styles.source}>
        {isOurText ? FROM_TEAM : FROM_TITLE} <KnessetLink url={sourceUrl} />
      </p>
    </>
  );
}

/** A text of the previous prompt, with the headings that it wrote itself. */
function PreviousText({ text }: { text: string }) {
  // Its first heading is already the title of the panel.
  const blocks = parseExplanation(text).filter(
    (block) => block.kind !== "heading" || block.text !== "מה על השולחן?",
  );
  return (
    <div className={styles.previous}>
      {blocks.map((block, index) =>
        block.kind === "heading" ? (
          <h3 key={index}>{block.text}</h3>
        ) : block.kind === "list" ? (
          <ul key={index} className={styles.ideas}>
            {block.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>{block.text}</p>
        ),
      )}
    </div>
  );
}

function FromTitle({
  content,
  visit,
  withPoints,
}: {
  content: ExplanationContent;
  visit: number;
  withPoints: boolean;
}) {
  const { chosen, canChoose } = useSituations();
  const { personal, general } = useMemo(
    () => arrange(content, chosen),
    [content, chosen],
  );
  return (
    <>
      <p className={styles.main}>{withFullStop(content.on_the_table)}</p>

      {personal.length ? (
        <>
          {personal.map(({ situation, connection, points }, index) => (
            <Card key={situation.id} className={styles.card}>
              {/* A sensitive one isn't named: others may see the screen. */}
              <p className={styles.mark}>
                {situation.sensitive
                  ? "נוגע לך"
                  : `נוגע לך: בחרת "${situation.label_he}"`}
              </p>
              <h3>איך זה יכול להשפיע עליך?</h3>
              <p>{withFullStop(connection)}</p>
              <Ideas points={shuffled(points, visit)} isFirst={index === 0} />
            </Card>
          ))}
          <General impact={content.impact} points={shuffled(general, visit)} />
        </>
      ) : (
        <>
          {content.impact ? (
            <div className={styles.impact}>
              <h3>איך זה יכול להשפיע?</h3>
              <p>{withFullStop(content.impact)}</p>
            </div>
          ) : null}
          {withPoints ? <IdeasCard points={shuffled(general, visit)} /> : null}
        </>
      )}

      {/* The same for everyone who chose nothing, and it never says which groups
          the session has. Choosing itself is in the settings. */}
      {canChoose && !chosen.length && content.situations.length ? (
        <p>
          הדיון הזה יכול להשפיע במיוחד על קבוצות מסוימות. כדי לראות אם הוא נוגע
          לך, אפשר לבחור{" "}
          <Link to={`/mine#${ABOUT_ME_ID}`}>מה מתאר אותך בהגדרות</Link>.
        </p>
      ) : null}
    </>
  );
}

/**
 * Design (Dec 30): "נקודות לחשיבה", the general points at the top of the
 * talkbacks tab. While a suggestion can be sent, a point still starts one.
 * Only for a person without a card of their own: theirs has its points.
 */
function GeneralPoints({
  content,
  visit,
}: {
  content: ExplanationContent;
  visit: number;
}) {
  const { chosen } = useSituations();
  const { personal, general } = useMemo(
    () => arrange(content, chosen),
    [content, chosen],
  );
  const isCancelled = useSuggestion().writing.state === "cancelled";
  if (personal.length || isCancelled || !general.length) return null;
  return (
    <section className={styles.thinking} aria-labelledby="thinking-heading">
      <h2 id="thinking-heading">נקודות לחשיבה</h2>
      <Points points={shuffled(general, visit)} />
    </section>
  );
}

/** The general text for a person who has a card, in one closed row. */
function General({ impact, points }: { impact: string; points: string[] }) {
  const isCancelled = useSuggestion().writing.state === "cancelled";
  const ideas = isCancelled ? [] : points;
  if (!impact && !ideas.length) return null;
  return (
    <details className={styles.general}>
      <summary>ההסבר הכללי</summary>
      {impact ? (
        <>
          <h3>איך זה יכול להשפיע?</h3>
          <p>{withFullStop(impact)}</p>
        </>
      ) : null}
      {ideas.length ? (
        <>
          <h3>נקודות כלליות</h3>
          <Points points={ideas} />
        </>
      ) : null}
    </details>
  );
}

function IdeasCard({ points }: { points: string[] }) {
  const isCancelled = useSuggestion().writing.state === "cancelled";
  // A tour has no points.
  if (isCancelled || !points.length) return null;
  return (
    <Card className={styles.card}>
      <Ideas points={points} isFirst />
    </Card>
  );
}

/** The question and its points. Only the first on the page explains them. */
function Ideas({ points, isFirst }: { points: string[]; isFirst: boolean }) {
  const { writing } = useSuggestion();
  if (writing.state === "cancelled" || !points.length) return null;
  return (
    <>
      {canSuggest(writing) ? (
        <>
          <h3>מה חשוב לך שהוועדה תדון בו?</h3>
          {isFirst ? (
            <p>
              אלה רעיונות להצעה שלך. אפשר לבחור אחד ולערוך, או לכתוב משהו אחר.
            </p>
          ) : null}
        </>
      ) : (
        <h3>נקודות לחשיבה</h3>
      )}
      <Points points={points} withOther={isFirst} />
    </>
  );
}

/**
 * Ideas for a suggestion: buttons that lead to the form, or plain text when no
 * suggestion can be sent. `withOther` adds "משהו אחר" as the last button.
 */
function Points({
  points,
  withOther = false,
}: {
  points: string[];
  withOther?: boolean;
}) {
  const { writing, suggest } = useSuggestion();
  if (!canSuggest(writing))
    return (
      <ul className={styles.ideas}>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    );
  return (
    <ul className={styles.points}>
      {points.map((point) => (
        <li key={point}>
          <Button variant="secondary" onClick={() => suggest(point)}>
            {point}
          </Button>
        </li>
      ))}
      {withOther ? (
        <li>
          <Button
            variant="secondary"
            className={styles.other}
            onClick={() => suggest(null)}
          >
            משהו אחר
          </Button>
        </li>
      ) : null}
    </ul>
  );
}
