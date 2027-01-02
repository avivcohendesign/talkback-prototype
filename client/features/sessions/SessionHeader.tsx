import { Link } from "react-router";
import { ITEM_TYPE_LABEL_HE } from "@shared/knesset";
import type { ChangedField, SessionDetail } from "@shared/schemas/sessions";
import { useState } from "react";
import { QueryState } from "../../components";
import { formatSessionDate } from "../../lib/dates";
import { reportLockAt } from "@shared/participation";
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

/**
 * Design (Dec 30): the page splits into two tabs, so the header comes in
 * two parts: the blue banner above the tabs, and the agenda inside the
 * "מה בדיון" tab. Without `part` it renders both, as before.
 */
export function SessionHeader({
  sessionId,
  part,
}: {
  sessionId: number;
  part?: "banner" | "agenda";
}) {
  const query = useSession(sessionId);
  if (part === "agenda")
    return query.data ? <SessionAgenda session={query.data} /> : null;
  return (
    <QueryState query={query} what="הישיבה">
      {(session) => (
        <SessionHeaderView session={session} withAgenda={part !== "banner"} />
      )}
    </QueryState>
  );
}

function AgendaList({ session }: { session: SessionDetail }) {
  return (
    <>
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
    </>
  );
}

/** The agenda on its own: the cream panel at the top of the "מה בדיון" tab. */
function SessionAgenda({ session }: { session: SessionDetail }) {
  return (
    <section className={styles.agendaPanel}>
      <AgendaList session={session} />
    </section>
  );
}

function SessionHeaderView({
  session,
  withAgenda,
}: {
  session: SessionDetail;
  withAgenda: boolean;
}) {
  // "Now" as of when the page opened; good enough for a badge.
  const [now] = useState(() => Date.now());
  const notStarted = now < new Date(session.starts_at).getTime();
  // D-20: "updated" only matters before the session starts.
  const showUpdated =
    !session.is_cancelled && session.change_state === "updated" && notStarted;

  // Design: the big title is what the session is about; the
  // committee is a small line above it.
  const topic = session.items.find((item) => !item.removed_at)?.name;
  const left = reportLockAt(session.starts_at).getTime() - now;
  const open = !session.is_cancelled && !session.report_status && left > 0;
  const hours = Math.floor(left / 3_600_000);
  const leftText =
    hours >= 48
      ? `נשארו ${Math.floor(hours / 24)} ימים להציע ולהצביע`
      : hours >= 2
        ? `נשארו ${hours} שעות להציע ולהצביע`
        : hours >= 1
          ? "נשארה שעה להציע ולהצביע"
          : `נשארו ${Math.max(1, Math.round(left / 60_000))} דקות להציע ולהצביע`;

  return (
    <header className={styles.header}>
      {topic ? (
        <Link
          className={styles.eyebrow}
          to={`/committees/${session.committee_id}`}
        >
          {session.committee_name}
        </Link>
      ) : null}
      <h1 className={styles.committee} data-topic={topic ? "" : undefined}>
        {topic ?? (
          <Link to={`/committees/${session.committee_id}`}>
            {session.committee_name}
          </Link>
        )}
      </h1>
      {open ? <p className={styles.left}>{leftText}</p> : null}
      <time dateTime={session.starts_at}>
        {formatSessionDate(session.starts_at)}
      </time>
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

      {session.location ? (
        <p className={styles.place}>מיקום: {session.location}</p>
      ) : null}
      {session.finished_at ? (
        <p>שעת סיום לפי הכנסת: {formatSessionDate(session.finished_at)}</p>
      ) : null}
      {session.note ? <p className={styles.note}>{session.note}</p> : null}

      {withAgenda ? <AgendaList session={session} /> : null}
    </header>
  );
}
