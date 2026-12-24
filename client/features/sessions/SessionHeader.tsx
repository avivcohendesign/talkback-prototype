import { Link } from "react-router";
import { ITEM_TYPE_LABEL_HE } from "@shared/knesset";
import type { ChangedField, SessionDetail } from "@shared/schemas/sessions";
import { useState } from "react";
import { QueryState } from "../../components";
import { formatSessionDate } from "../../lib/dates";
import { useSession } from "./hooks";
import styles from "./SessionHeader.module.css";

/*
 * SLOT on SessionDetailPage, owned by Track A: the session's committee,
 * time, place, status and agenda. Tracks B and C never edit this file.
 */

const CHANGED_LABEL: Record<ChangedField, string> = {
  starts_at: "השעה שונתה",
  location: "המיקום שונה",
  agenda: "סדר היום עודכן",
};

export function SessionHeader({ sessionId }: { sessionId: number }) {
  const query = useSession(sessionId);
  return (
    <QueryState query={query} what="הישיבה">
      {(session) => <SessionHeaderView session={session} />}
    </QueryState>
  );
}

function SessionHeaderView({ session }: { session: SessionDetail }) {
  // "Now" as of when the page opened; good enough for a badge.
  const [now] = useState(() => Date.now());
  const notStarted = now < new Date(session.starts_at).getTime();
  // D-20: "updated" only matters before the session starts.
  const showUpdated =
    !session.is_cancelled && session.change_state === "updated" && notStarted;

  return (
    <header className={styles.header}>
      <h1 className={styles.committee}>
        <Link to={`/committees/${session.committee_id}`}>
          {session.committee_name}
        </Link>
      </h1>
      <time dateTime={session.starts_at}>
        {formatSessionDate(session.starts_at)}
      </time>
      <a className={styles.jump} href="#talkbacks-heading">
        מה חשוב שידונו?
      </a>

      <div className={styles.badges}>
        {session.is_cancelled ? (
          <span className={styles.badgeCancelled}>בוטלה</span>
        ) : (
          <span>{notStarted ? "מתוכננת" : "רשומה בסדר היום"}</span>
        )}
        {showUpdated ? (
          <span className={styles.badgeUpdated}>
            עודכן:{" "}
            {session.changed_fields.map((f) => CHANGED_LABEL[f]).join(", ")}
          </span>
        ) : null}
        {session.is_demo ? (
          <span className={styles.badgeDemo}>נתוני הדגמה</span>
        ) : null}
      </div>

      {session.location ? <p>מיקום: {session.location}</p> : null}
      {session.finished_at ? (
        <p>שעת סיום לפי הכנסת: {formatSessionDate(session.finished_at)}</p>
      ) : null}
      {session.note ? <p className={styles.note}>{session.note}</p> : null}

      <h2>סדר היום</h2>
      {session.items.length === 0 ? (
        <p className={styles.muted}>סדר היום טרם פורסם.</p>
      ) : (
        <ol className={styles.agenda}>
          {session.items.map((item) => (
            <li
              key={item.id}
              className={item.removed_at ? styles.removed : undefined}
            >
              <span>{item.name}</span>{" "}
              <span className={styles.muted}>
                ({ITEM_TYPE_LABEL_HE[item.item_type_id] ?? "פריט"})
              </span>
              {item.removed_at ? (
                <span className={styles.removedLabel}> הוסר מסדר היום</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      {/* Demo sessions have no Knesset page (D-21). */}
      {session.source_url ? (
        <p>
          <a href={session.source_url} target="_blank" rel="noreferrer">
            לעמוד הישיבה באתר הכנסת
          </a>
        </p>
      ) : null}
    </header>
  );
}
