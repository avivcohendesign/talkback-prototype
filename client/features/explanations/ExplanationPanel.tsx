import { israelDayRange, israelToday } from "@shared/knesset";
import type { SessionDetail } from "@shared/schemas/sessions";
import { useEffect, useState } from "react";
import { Card, QueryState, Spinner } from "../../components";
import { ApiRequestError } from "../../lib/api";
import { useSession } from "../sessions/hooks";
import styles from "./ExplanationPanel.module.css";
import { ExplanationView, KnessetLink } from "./ExplanationView";
import { useSessionExplanation } from "./hooks";

const NONE = "אין כרגע הסבר עדכני לישיבה הזו.";

/** Says why there is no explanation, from what we know about the session. */
function missingText(session: SessionDetail | undefined): string {
  // The sync only explains sessions from today on that were not cancelled, so
  // anything else must not promise an explanation.
  if (
    !session ||
    session.is_cancelled ||
    new Date(session.starts_at) < israelDayRange(israelToday()).start
  )
    return NONE;
  // Items that were removed from the agenda stay in the list.
  return session.items.some((item) => !item.removed_at)
    ? "עוד אין הסבר לישיבה הזו."
    : "טרם פורסם סדר יום מפורט לישיבה זו — ההסבר הפשוט יופק אוטומטית ברגע שהכנסת תעדכן את הנושאים.";
}

function MissingExplanation({ sessionId }: { sessionId: number }) {
  const session = useSession(sessionId);
  if (session.isPending)
    return (
      <div className={styles.loading}>
        <Spinner size="lg" label="טוען את ההסבר" />
      </div>
    );
  return (
    <Card className={styles.missing}>
      <p>{missingText(session.data)}</p>
      <KnessetLink url={session.data?.source_url} />
    </Card>
  );
}

/*
 * SLOT on SessionDetailPage, owned by Track B: the plain-language
 * explanation of the session. Tracks A and C never edit this file.
 */
export function ExplanationPanel({
  sessionId,
  part = "all",
}: {
  sessionId: number;
  /** Design (Dec 30): which part of the two-tab session page. See ExplanationView. */
  part?: "all" | "about" | "points";
}) {
  const query = useSessionExplanation(sessionId);
  // The same cached query as SessionHeader, so this adds no request.
  const { data: session } = useSession(sessionId);
  const updatedAt = query.dataUpdatedAt;
  const [expiredAt, setExpiredAt] = useState<number>();
  // Here, because the view is taken off the page when the text expires or a
  // refresh fails, and the points must keep their order when it comes back.
  const [visit] = useState(() => Math.random());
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
  if (part === "points")
    return query.data && expiredAt !== updatedAt ? (
      <ExplanationView
        explanation={query.data}
        sourceUrl={session?.source_url}
        visit={visit}
        part="points"
      />
    ) : null;
  return (
    <section
      className={styles.explanation}
      aria-labelledby="explanation-heading"
    >
      <h2 id="explanation-heading">
        {part === "about" ? "על מה מדברים?" : "מה על השולחן?"}
      </h2>
      {notFound ? (
        <MissingExplanation sessionId={sessionId} />
      ) : expiredAt === updatedAt ? (
        <p>{NONE}</p>
      ) : (
        <QueryState query={query} what="ההסבר">
          {(explanation) => (
            <ExplanationView
              explanation={explanation}
              sourceUrl={session?.source_url}
              visit={visit}
              part={part}
            />
          )}
        </QueryState>
      )}
    </section>
  );
}
