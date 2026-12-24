import { israelDayRange, israelToday } from "@shared/knesset";
import type { SessionDetail } from "@shared/schemas/sessions";
import { Card, QueryState, Spinner } from "../../components";
import { useSession } from "../sessions/hooks";
import { useSessionExplanation } from "./hooks";
import { ApiRequestError } from "../../lib/api";
import { useEffect, useState } from "react";
import styles from "./ExplanationPanel.module.css";
import { parseExplanation } from "./format";

/** Renders the plain-text explanation as headers, paragraphs and lists. */
function ExplanationBody({ text }: { text: string }) {
  return (
    <div className={styles.body}>
      {parseExplanation(text).map((block, index) => {
        if (block.kind === "heading")
          return (
            <h3 key={index} className={styles.heading}>
              {block.text}
            </h3>
          );
        if (block.kind === "list")
          return (
            <ul key={index} className={styles.list}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          );
        return (
          <p key={index} className={styles.paragraph}>
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

/** Says why there is no explanation, from what we know about the session. */
function missingText(session: SessionDetail | undefined): string {
  // The sync only explains sessions from today on that were not cancelled, so
  // anything else must not promise an explanation.
  if (
    !session ||
    session.is_cancelled ||
    new Date(session.starts_at) < israelDayRange(israelToday()).start
  )
    return "אין כרגע הסבר עדכני לישיבה הזו.";
  // Items that were removed from the agenda stay in the list.
  return session.items.some((item) => !item.removed_at)
    ? "ההסבר הפשוט לישיבה זו ממתין לעיבוד ויופיע בסנכרון הקרוב."
    : "טרם פורסם סדר יום מפורט לישיבה זו — ההסבר הפשוט יופק אוטומטית ברגע שהכנסת תעדכן את הנושאים.";
}

function MissingExplanation({ sessionId }: { sessionId: number }) {
  // The same cached query as SessionHeader, so this adds no request.
  const session = useSession(sessionId);
  if (session.isPending)
    return (
      <div className={styles.loading}>
        <Spinner size="lg" label="טוען את ההסבר" />
      </div>
    );
  return (
    <Card padding="lg">
      <p className={styles.missing}>{missingText(session.data)}</p>
    </Card>
  );
}

/*
 * SLOT on SessionDetailPage, owned by Track B: the plain-language
 * explanation of the session. Tracks A and C never edit this file.
 */
export function ExplanationPanel({ sessionId }: { sessionId: number }) {
  const query = useSessionExplanation(sessionId);
  const updatedAt = query.dataUpdatedAt;
  const [expiredAt, setExpiredAt] = useState<number>();
  useEffect(() => {
    if (!updatedAt) return;
    const timer = setTimeout(
      () => setExpiredAt(updatedAt),
      Math.max(0, updatedAt + 120_000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [updatedAt]);
  const notFound =
    query.error instanceof ApiRequestError && query.error.status === 404;
  return (
    <section
      className={styles.explanation}
      aria-labelledby="explanation-heading"
    >
      <h2 id="explanation-heading">על מה מדברים?</h2>
      {notFound ? (
        <MissingExplanation sessionId={sessionId} />
      ) : expiredAt === updatedAt ? (
        <p>אין כרגע הסבר עדכני לישיבה הזו.</p>
      ) : (
        <QueryState query={query} what="ההסבר">
          {(explanation) => (
            <Card padding="lg">
              <ExplanationBody text={explanation.summary_he} />
            </Card>
          )}
        </QueryState>
      )}
    </section>
  );
}
