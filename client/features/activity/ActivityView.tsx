import type { HistoryItem, OpenSession } from "@shared/schemas/activity";
import { useState } from "react";
import { Link } from "react-router";
import { Button, Card } from "../../components";
import { cx } from "../../lib/cx";
import { formatLongDate, formatSessionDate } from "../../lib/dates";
import { useNow } from "../../lib/useNow";
import { countdownText } from "../report/text";
import { useActivity } from "./hooks";
import {
  historyNote,
  historyPill,
  involvementText,
  isInReport,
  summaryText,
} from "./text";
import styles from "./ActivityView.module.css";

/*
 * The reader's own participation (specs/13-personal-area.md): one quiet line,
 * the open sessions and the report history.
 */

/** "You took part in 4 reports". Nothing at all until there is a report. */
export function ActivitySummary() {
  const summary = useActivity().data?.pages[0]?.summary;
  const text = summary && summaryText(summary);
  return text ? <p className={styles.summary}>{text}</p> : null;
}

export function ActivityView() {
  const query = useActivity();
  const [first] = query.data?.pages ?? [];

  if (query.isPending) return <Skeleton />;
  if (!first)
    return (
      <Card padding="lg">
        <p role="alert">לא הצלחנו לטעון את הפעילות שלך.</p>
        <Button
          variant="secondary"
          loading={query.isFetching}
          onClick={() => void query.refetch()}
        >
          נסו שוב
        </Button>
      </Card>
    );

  const open = first.open_sessions;
  const history = uniqueItems(
    query.data?.pages.flatMap((page) => page.history.items) ?? [],
  );
  const loadMore = () => void query.fetchNextPage();

  return (
    <>
      {query.isError && (
        <div className={styles.failure}>
          <p role="alert">לא הצלחנו לעדכן את הרשימה. ייתכן שהיא אינה עדכנית.</p>
          <Button
            variant="secondary"
            size="sm"
            loading={query.isFetching}
            onClick={
              query.isFetchNextPageError ? loadMore : () => void query.refetch()
            }
          >
            נסו שוב
          </Button>
        </div>
      )}
      {open.length === 0 && history.length === 0 ? (
        <Card padding="lg">
          <p>
            הישיבות שתציע או תצביע בהן יופיעו כאן, כדי שתוכל לעקוב אחרי הדו״חות
            שנחתמים לקראתן.
          </p>
          <Button nativeButton={false} render={<Link to="/" />}>
            לישיבות השבוע בכנסת
          </Button>
        </Card>
      ) : null}
      {open.length > 0 && <OpenSessions sessions={open} />}
      {history.length > 0 && (
        <ReportHistory
          items={history}
          inTop5={first.summary.in_top5_count}
          hasMore={query.hasNextPage}
          loading={query.isFetchingNextPage}
          onMore={loadMore}
        />
      )}
    </>
  );
}

/** A report locked while the list is open moves the pages by one. */
function uniqueItems(items: HistoryItem[]) {
  return [...new Map(items.map((item) => [item.session_id, item])).values()];
}

function Skeleton() {
  return (
    <div role="status" aria-label="טוען את הפעילות שלך" className={styles.list}>
      {[1, 2, 3].map((n) => (
        <div key={n} className={styles.skeleton} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

/* === Open now ============================================================= */

function OpenSessions({ sessions }: { sessions: OpenSession[] }) {
  const now = useNow(1000).getTime();
  return (
    <section aria-labelledby="open-sessions">
      <h2 id="open-sessions">פתוחות עכשיו</h2>
      <ul className={styles.list}>
        {sessions.map((session) => (
          <li key={session.session_id}>
            <OpenCard
              session={session}
              left={Date.parse(session.lock_at) - now}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Demo only: the reader's own talkback and where it stands (prototype/mock.js). */
type Mine = {
  my_body?: string;
  my_support?: number;
  my_oppose?: number;
  my_rank?: number;
  my_total?: number;
};

function OpenCard({ session, left }: { session: OpenSession; left: number }) {
  const mine = session as OpenSession & Mine;
  const locking = session.is_locking_pending || left <= 0;
  const to = `/sessions/${session.session_id}`;
  // Design (Jan 2, "פלואו מעודכן11"): the committee and the time left on one
  // line, then a cream speech bubble with what it's about and what the reader
  // did, then "מעבר לתגובה".
  return (
    <div className={styles.openItem}>
      <p className={styles.openMeta}>
        <strong>{session.committee_name}</strong>
        <span className={locking ? undefined : styles.openLeft}>
          {" · "}
          {locking ? "בתהליך חתימה..." : `נשארו ${countdownText(left)}`}
        </span>
      </p>
      <div className={styles.bubble}>
        <p className={styles.title}>
          <Link to={to} className={styles.cardLink}>
            {mine.my_body ?? session.title ?? session.committee_name}
          </Link>
        </p>
        <p className={styles.facts}>
          {mine.my_rank ? (
            <strong>
              {mine.my_support ?? 0} בעד · {mine.my_oppose ?? 0} נגד · מקום{" "}
              {mine.my_rank} מתוך {mine.my_total}
            </strong>
          ) : (
            <>
              <strong>{involvementText(session)}</strong>
              {" · "}
              <time dateTime={session.starts_at}>
                {formatSessionDate(session.starts_at)}
              </time>
            </>
          )}
          {!locking && session.is_live_draft ? " · טיוטה חיה" : null}
        </p>
      </div>
      <Link
        className={styles.secondaryLink}
        to={to}
        aria-label={`מעבר לתגובה: ${session.committee_name}`}
      >
        מעבר לתגובה
      </Link>
    </div>
  );
}

/** The committee and the title. `to` makes the whole card a link. */
function CardTitle({
  session,
  to,
}: {
  session: OpenSession | HistoryItem;
  to?: string;
}) {
  return (
    <>
      <h3 className={styles.committee}>
        {to ? (
          <Link to={to} className={styles.cardLink}>
            {session.committee_name}
          </Link>
        ) : (
          session.committee_name
        )}
      </h3>
      {session.title ? <p className={styles.title}>{session.title}</p> : null}
    </>
  );
}

/* === Report history ======================================================= */

function ReportHistory({
  items,
  inTop5,
  hasMore,
  loading,
  onMore,
}: {
  items: HistoryItem[];
  /** Over all pages, also the ones that aren't loaded. */
  inTop5: number;
  hasMore: boolean;
  loading: boolean;
  onMore: () => void;
}) {
  const [onlyInReport, setOnlyInReport] = useState(false);
  const canFilter = inTop5 > 0 && items.some((item) => !isInReport(item));
  const filtered = canFilter && onlyInReport;
  const shown = filtered ? items.filter(isInReport) : items;

  return (
    <section aria-labelledby="report-history">
      <h2 id="report-history">היסטוריית דו״חות</h2>
      {canFilter && (
        <div role="group" aria-label="סינון ההיסטוריה" className={styles.chips}>
          {[
            { label: "הכול", value: false },
            { label: "נכנסו לדו״ח", value: true },
          ].map(({ label, value }) => (
            <button
              key={label}
              type="button"
              className={styles.chip}
              aria-pressed={onlyInReport === value}
              onClick={() => setOnlyInReport(value)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {shown.length > 0 ? (
        <ul className={styles.list}>
          {shown.map((item) => (
            <li key={item.session_id}>
              <HistoryCard item={item} />
            </li>
          ))}
        </ul>
      ) : (
        <p>הדו״חות האלה ישנים יותר. אפשר לטעון עוד כדי לראות אותם.</p>
      )}
      {hasMore && (
        <Button
          variant="secondary"
          className={styles.more}
          loading={loading}
          onClick={onMore}
        >
          טען עוד
        </Button>
      )}
    </section>
  );
}

function HistoryCard({ item }: { item: HistoryItem }) {
  const mine = item as HistoryItem & Mine;
  const locked = item.entry_type === "locked";
  const note = historyNote(item);
  // Design (Jan 2): the mark, the committee with the date, and the reader's
  // own talkback. Demo: "לא נכנסה הפעם · מקום 9 מתוך 40".
  const pill =
    locked && !isInReport(item) && mine.my_rank
      ? `לא נכנסה הפעם · מקום ${mine.my_rank} מתוך ${mine.my_total}`
      : isInReport(item)
        ? "✓ הנקודה שלך נכנסה לדו״ח"
        : historyPill(item);
  return (
    <Card className={cx(styles.card, !locked && styles.quiet)}>
      <p className={cx(styles.pill, isInReport(item) && styles.entered)}>
        {pill}
      </p>
      {mine.my_body ? <p className={styles.mine}>{mine.my_body}</p> : null}
      <CardTitle
        session={item}
        to={item.has_page ? `/sessions/${item.session_id}/report` : undefined}
      />
      <p className={styles.facts}>
        <time dateTime={item.starts_at}>{formatLongDate(item.starts_at)}</time>
        {locked && item.participants_count !== null && (
          <span>
            {item.participants_count === 1
              ? "משתתף/ת אחד/ת"
              : `${item.participants_count} משתתפים`}
          </span>
        )}
      </p>
      {note ? <p className={styles.note}>{note}</p> : null}
    </Card>
  );
}
