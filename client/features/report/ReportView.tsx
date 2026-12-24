import { reportDisclaimer, supportLine } from "@shared/reportText";
import type { SessionReport } from "@shared/schemas/report";
import { useEffect, type ReactNode } from "react";
import { Link } from "react-router";
import { Button, Card, useToast } from "../../components";
import { cx } from "../../lib/cx";
import { formatSessionDate } from "../../lib/dates";
import { useNow } from "../../lib/useNow";
import {
  countdownText,
  partnershipText,
  postOnXUrl,
  toCommittee,
} from "./text";
import styles from "./ReportView.module.css";

/*
 * A session's report in its four states (specs/12-committee-report.md).
 *
 * `data-print="hide"` keeps something off paper: see client/styles/global.css.
 * The look is provisional until there is a Figma frame.
 */

type Props = { report: SessionReport };

export function ReportView({
  report,
  onLockDue,
}: Props & {
  /** The countdown of a draft reached zero, so the report is locked now. */
  onLockDue: () => void;
}) {
  switch (report.state) {
    case "early_draft":
      return <EarlyDraft report={report} onLockDue={onLockDue} />;
    case "live_draft":
      return <LiveDraft report={report} onLockDue={onLockDue} />;
    case "locked":
      return <LockedReport report={report} />;
    case "insufficient_data":
      return <InsufficientData report={report} />;
  }
}

/* === Drafts =============================================================== */

function Countdown({
  to,
  onElapsed,
}: {
  to: string;
  /** Called once. Must be stable. */
  onElapsed: () => void;
}) {
  const left = Date.parse(to) - useNow(1000).getTime();
  const elapsed = left <= 0;
  useEffect(() => {
    if (elapsed) onElapsed();
  }, [elapsed, onElapsed]);
  return <span className={styles.countdown}>{countdownText(left)}</span>;
}

function EarlyDraft({ report, onLockDue }: Props & { onLockDue: () => void }) {
  const { session } = report;
  return (
    <Card padding="lg" className={styles.draft}>
      <h1 className={styles.invitation}>
        הדו״ח {toCommittee(session.committee_name)} רק מתחיל להיבנות — הוסיפו את
        הנקודה הראשונה או תמכו בהצעות קיימות
      </h1>
      <SessionFacts report={report} />
      <p>
        הדו״ח נחתם בעוד <Countdown to={session.lock_at} onElapsed={onLockDue} />
      </p>
      <LinkButton to={`/sessions/${session.id}`}>
        להוספת נקודה ולהצבעה
      </LinkButton>
    </Card>
  );
}

function LiveDraft({ report, onLockDue }: Props & { onLockDue: () => void }) {
  const { session, viewer } = report;
  return (
    <Card padding="lg" className={styles.draft}>
      <p className={cx(styles.badge, styles.draftBadge)}>
        טיוטה חיה • נחתם בעוד{" "}
        <Countdown to={session.lock_at} onElapsed={onLockDue} />
      </p>
      <h1>{session.committee_name}</h1>
      <SessionFacts report={report} />
      <p>
        אלה הנקודות המובילות כרגע. הן יכולות להשתנות עם כל הצבעה, עד לחתימת
        הדו״ח.
      </p>
      <LinkButton to={`/sessions/${session.id}`}>
        חזרה להצבעה ולהשפעה
      </LinkButton>
      <Points report={report} mine={viewer?.live_top5_match_ids} />
    </Card>
  );
}

/* === Locked =============================================================== */

function LockedReport({ report }: Props) {
  const { session, viewer } = report;
  const partnership = partnershipText(report);
  const isSent = report.delivery?.status === "sent";
  const wasPostponed =
    Date.parse(session.starts_at) >
    Date.parse(session.locked_session_starts_at ?? session.starts_at);

  return (
    <div className={styles.stack}>
      {partnership ? (
        <section
          className={styles.partnership}
          aria-label="החלק שלך בדו״ח"
          data-print="hide"
        >
          <p>{partnership}</p>
          {viewer?.role_tier !== "participated_only" ? (
            <ShareButton report={report} variant="secondary" />
          ) : null}
        </section>
      ) : null}

      {session.is_cancelled ? (
        <p className={styles.banner}>
          הישיבה בוטלה ע״י הכנסת לאחר חתימת הדו״ח. הנקודות שגיבשתם נשמרו כאן
          לתיעוד.
        </p>
      ) : session.rescheduled_after_lock ? (
        <p className={styles.banner}>
          מועד הישיבה {wasPostponed ? "נדחה" : "הוקדם"} ל-
          {formatSessionDate(session.starts_at)}. הדו״ח שכבר נחתם נשאר בתוקף
          לקראת הדיון.
        </p>
      ) : null}

      <Card padding="lg">
        <article>
          <div>
            <p className={cx(styles.badge, isSent && styles.sentBadge)}>
              {isSent ? "נשלח לוועדה ✓" : "נחתם לקראת הדיון"}
            </p>
            <h1>{session.committee_name}</h1>
            <SessionFacts report={report} />
            <p className={styles.disclaimer}>
              {reportDisclaimer(report.participants_count)}
            </p>
          </div>
          <Points
            report={report}
            mine={[
              ...(viewer?.authored_top5_ids ?? []),
              ...(viewer?.supported_top5_ids ?? []),
            ]}
          />
        </article>
      </Card>

      <div
        role="group"
        aria-label="פעולות על הדו״ח"
        className={styles.actions}
        data-print="hide"
      >
        <ShareButton report={report} />
        {session.is_cancelled ? null : (
          <Button
            variant="secondary"
            nativeButton={false}
            render={
              <a
                href={postOnXUrl(report, reportUrl(report))}
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            {report.committee_x_handle ? "פנייה ליו״ר הוועדה ב-X" : "פרסום ב-X"}
          </Button>
        )}
        <Button variant="secondary" onClick={() => window.print()}>
          הדפסה / שמירה כ-PDF
        </Button>
      </div>
    </div>
  );
}

const reportUrl = ({ session }: SessionReport) =>
  new URL(
    `/sessions/${session.id}/report`,
    typeof window === "undefined" ? "https://localhost" : location.origin,
  ).href;

function ShareButton({
  report,
  variant,
}: Props & { variant?: "primary" | "secondary" }) {
  const toast = useToast();

  async function share() {
    const url = reportUrl(report);
    // Only on touch screens: on a computer the system's window is clumsier
    // than a copied link.
    if (
      typeof navigator.share === "function" &&
      matchMedia("(pointer: coarse)").matches
    ) {
      try {
        const title = `הדו״ח ${toCommittee(report.session.committee_name)}`;
        return await navigator.share({ title, url });
      } catch (error) {
        // Closing the system's window is not a failure.
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.add({ title: "הקישור לדו״ח הועתק.", type: "success" });
    } catch {
      toast.add({ title: "לא הצלחנו להעתיק את הקישור.", type: "error" });
    }
  }

  return (
    <Button variant={variant} onClick={() => void share()}>
      שיתוף הדו״ח
    </Button>
  );
}

/* === No report ============================================================ */

function InsufficientData({ report }: Props) {
  const { session, locked_at } = report;
  return (
    <Card padding="lg">
      <h1 className={styles.invitation}>
        {session.is_cancelled && !locked_at
          ? "הישיבה בוטלה לפני חתימת הדו״ח, ולכן לא הופק דו״ח"
          : "לא הצטברו מספיק הצעות להפקת דו״ח לישיבה זו"}
      </h1>
      <p className={styles.committee}>{session.committee_name}</p>
      <SessionFacts report={report} />
      <LinkButton to="/">לישיבות הקרובות</LinkButton>
    </Card>
  );
}

/* === Shared parts ========================================================= */

/** What the session is, how many took part, and the official source. */
function SessionFacts({ report }: Props) {
  const { session, participants_count, talkbacks_count } = report;
  const title = session.title ?? session.note;
  return (
    <>
      {title ? <p className={styles.title}>{title}</p> : null}
      <p>
        <time dateTime={session.starts_at}>
          {formatSessionDate(session.starts_at)}
        </time>
      </p>
      <ul className={styles.facts}>
        {participants_count > 0 ? (
          <>
            <li>
              {participants_count === 1
                ? "משתתף/ת אחד/ת"
                : `${participants_count} משתתפים`}
            </li>
            <li>
              {talkbacks_count === 1 ? "הצעה אחת" : `${talkbacks_count} הצעות`}
            </li>
          </>
        ) : null}
        {/* Demo sessions have no Knesset page (D-21). */}
        {session.source_url ? (
          <li>
            <a href={session.source_url} target="_blank" rel="noreferrer">
              לסדר היום הרשמי באתר הכנסת
            </a>
          </li>
        ) : null}
      </ul>
    </>
  );
}

function Points({
  report,
  mine = [],
}: Props & { /** Points the reader wrote or supported. */ mine?: string[] }) {
  return (
    <ol className={styles.points}>
      {report.top.map((point) => (
        <li key={point.talkback_id} className={styles.point}>
          <span className={styles.rank}>{point.rank}</span>
          <div>
            <p className={styles.text}>{point.text}</p>
            <p className={styles.support}>{supportLine(point)}</p>
            {mine.includes(point.talkback_id) ? (
              <p className={styles.mine} data-print="hide">
                הקול שלך כאן
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function LinkButton({ to, children }: { to: string; children: ReactNode }) {
  return (
    <p data-print="hide">
      <Button nativeButton={false} render={<Link to={to} />}>
        {children}
      </Button>
    </p>
  );
}
