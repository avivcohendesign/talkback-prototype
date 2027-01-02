import { parseKnessetId } from "@shared/knesset";
import { reportLockAt } from "@shared/participation";
import type { SessionDetail } from "@shared/schemas/sessions";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { ExplanationPanel } from "../../features/explanations/ExplanationPanel";
import { KnessetLink } from "../../features/explanations/ExplanationView";
import { useSession } from "../../features/sessions/hooks";
import { SessionHeader } from "../../features/sessions/SessionHeader";
import {
  useMyParticipation,
  useSessionTalkbacks,
} from "../../features/talkbacks/hooks";
import { SuggestionProvider } from "../../features/talkbacks/SuggestionProvider";
import { TalkbackPanel } from "../../features/talkbacks/TalkbackPanel";
import NotFoundPage from "../NotFoundPage";
import styles from "./SessionDetailPage.module.css";

/**
 * One session. The only screen all three tracks contribute to, so it is a
 * FRAME with three slots (D-9). Each slot lives in its owner's feature
 * folder; tracks edit their slot, not this file.
 *
 *   SessionHeader     Track A   features/sessions/
 *   ExplanationPanel  Track B   features/explanations/
 *   TalkbackPanel     Track C   features/talkbacks/
 *
 * SuggestionProvider lets a point of the explanation start a suggestion.
 *
 * Design (Jan 2, "פלואו מעודכן11"): one long page. Under the banner a coral
 * strip with the time left to take part; then one cream card with "על מה
 * מדברים?", the agenda, "נקודות לחשיבה" and the Knesset link; the navy block
 * with how many people took part; then the talkbacks. The writing bar stays at
 * the bottom of the screen.
 */
export default function SessionDetailPage() {
  const id = parseKnessetId(useParams().id);
  useComposeOnArrival();
  if (id === undefined) return <NotFoundPage />;

  return (
    <SuggestionProvider key={id} sessionId={id}>
      <main className={styles.page}>
        <SessionHeader sessionId={id} part="banner" />
        <Status sessionId={id} />
        <Flow sessionId={id} />
      </main>
    </SuggestionProvider>
  );
}

function Flow({ sessionId: id }: { sessionId: number }) {
  const { data: session } = useSession(id);
  // Design (Jan 2): a cancelled session says so in a cream card, and shows the
  // talkbacks that were written, dimmed, without the explanation.
  if (session?.is_cancelled)
    return (
      <div className={styles.flow} data-cancelled="">
        <section className={styles.cancelNote}>
          <h2>הישיבה בוטלה, והדו״ח לא יישלח</h2>
          <p>
            הטוקבקים שנכתבו נשמרים כאן. אם הישיבה תיקבע מחדש, התאריך החדש יופיע
            כאן והדו״ח יישלח לפני הישיבה החדשה.
          </p>
        </section>
        <TalkbackPanel sessionId={id} />
      </div>
    );
  if (session?.report_status === "locked")
    return (
      <div className={styles.flow}>
        <ReportSent sessionId={id} />
      </div>
    );
  return (
    <div className={styles.flow}>
      <div className={styles.brief}>
        <ExplanationPanel sessionId={id} part="about" />
        <SessionHeader sessionId={id} part="agenda" />
        <ExplanationPanel sessionId={id} part="points" />
        <SourceLink sessionId={id} />
      </div>
      <Participants sessionId={id} />
      <TalkbackPanel sessionId={id} />
    </div>
  );
}

const TIME = new Intl.DateTimeFormat("he-IL", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jerusalem",
});
const DAY = new Intl.DateTimeFormat("he-IL", {
  weekday: "long",
  timeZone: "Asia/Jerusalem",
});
const SENT = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jerusalem",
});
const dayKey = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

/** "היום 10:30", "מחר 10:30" or "יום שני 10:30". */
function until(at: Date, now: number): string {
  const today = new Date(now);
  const tomorrow = new Date(now + 86_400_000);
  const day =
    dayKey(at) === dayKey(today)
      ? "היום"
      : dayKey(at) === dayKey(tomorrow)
        ? "מחר"
        : DAY.format(at);
  return `עד ${day} ${TIME.format(at)}`;
}

function leftText(left: number): string {
  const hours = Math.floor(left / 3_600_000);
  if (hours >= 48) return `נשארו ${Math.floor(hours / 24)} ימים להגיב`;
  if (hours >= 2) return `נשארו ${hours} שעות להגיב`;
  if (hours >= 1) return "נשארה שעה להגיב";
  return `נשארו ${Math.max(1, Math.round(left / 60_000))} דקות להגיב`;
}

/**
 * Design: the coral strip under the banner. The same deadline as the writing
 * area: posting and voting close when the report locks.
 */
function Status({ sessionId }: { sessionId: number }) {
  const { data: session } = useSession(sessionId);
  const [now] = useState(() => Date.now());
  if (!session) return null;
  return <StatusView session={session} now={now} />;
}

function StatusView({ session, now }: { session: SessionDetail; now: number }) {
  if (session.is_cancelled)
    return (
      <p className={styles.status} data-tone="alert">
        <span>הישיבה בוטלה</span>
      </p>
    );
  const lock = reportLockAt(session.starts_at);
  const left = lock.getTime() - now;
  if (session.report_status === "locked")
    return (
      <p className={styles.status} data-tone="closed">
        <span>✓ הדו״ח נשלח לוועדה</span>
        <span className={styles.until}>
          {SENT.format(new Date(lock))}
        </span>
      </p>
    );
  if (session.report_status || left <= 0)
    return (
      <p className={styles.status} data-tone="closed">
        <span>התגובות נסגרו</span>
      </p>
    );
  return (
    <p className={styles.status} data-tone="alert">
      <span>{leftText(left)}</span>
      <span className={styles.until}>{until(lock, now)}</span>
    </p>
  );
}

/** Design: the card ends with the link to the session on the Knesset's site. */
function SourceLink({ sessionId }: { sessionId: number }) {
  const { data: session } = useSession(sessionId);
  if (!session?.source_url) return null;
  return (
    <p className={styles.source}>
      <KnessetLink url={session.source_url} />
    </p>
  );
}

/**
 * Design (Jan 2, "ועדות ותגובות חדש"): one coral line, "84 משתמשים הביעו את
 * דעתם לקראת הוועדה", above the "כתוב טוקבק!" button. In the demo the number
 * is the talkbacks plus every vote on them.
 */
function Participants({ sessionId }: { sessionId: number }) {
  const { data } = useSessionTalkbacks(sessionId);
  if (!data) return null;
  const count = data.talkbacks.reduce(
    (sum, t) => sum + 1 + t.support_count + t.oppose_count + t.unsure_count,
    0,
  );
  if (!count) return null;
  return (
    <p className={styles.countLine} aria-label="השתתפות">
      {count.toLocaleString("he")} משתמשים הביעו את דעתם לקראת הוועדה
    </p>
  );
}

/**
 * Design: a card's "לכתוב טוקבק" opens the session with the writing sheet
 * already up. The sheet is the composer that motion.js turns into one.
 */
function useComposeOnArrival() {
  const location = useLocation();
  const navigate = useNavigate();
  const wanted = Boolean((location.state as { compose?: boolean } | null)?.compose);
  useEffect(() => {
    if (!wanted) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const bar = document.querySelector<HTMLElement>('[data-tb-sheet="closed"]');
      tries += 1;
      if (bar) {
        bar.click();
        window.clearInterval(timer);
        void navigate(location.pathname, { replace: true, state: null });
      } else if (tries > 40) window.clearInterval(timer);
    }, 150);
    return () => window.clearInterval(timer);
  }, [wanted, location.pathname, navigate]);
}

/**
 * Design (Jan 2, "עמוד ישיבה · הדו״ח נשלח"): once the report went out. A
 * yellow poster if your point is in it (or where it ended up if not), the five
 * points that were sent with yours in blue, what happens next, and the buttons
 * to the full report and to share it.
 */
function ReportSent({ sessionId }: { sessionId: number }) {
  const { data } = useSessionTalkbacks(sessionId);
  const mine = useMyParticipation(sessionId);
  if (!data) return null;
  const ranked = [...data.talkbacks].sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 5);
  const myIds = mine.data?.talkback_ids ?? [];
  const myRank = ranked.findIndex((t) => myIds.includes(t.id)) + 1;
  const inReport = myRank > 0 && myRank <= 5;
  return (
    <>
      {myRank > 0 ? (
        <section className={styles.sentPoster} data-in={inReport ? "" : undefined}>
          <svg aria-hidden="true" className={styles.sentConfetti} viewBox="0 0 160 190">
            <path d="M30 24h26l-2 8H32z" fill="#fd5c57" transform="rotate(-20 43 28)" />
            <path d="M84 30h10l-6 20h-8zm16 0h10l-6 20h-8z" fill="#21164a" transform="rotate(12 95 40)" />
            <path d="M40 80l20 4-14 16z" fill="#3766e6" />
            <path d="M112 72h20v12h-6l-3 5v-5h-11z" fill="#f2f0e8" />
            <path d="M20 140h26l-2 8H22z" fill="#007c40" transform="rotate(30 33 144)" />
            <path d="M120 150l20 4-14 16z" fill="#fd5c57" />
          </svg>
          <h2>
            {inReport ? (
              <>
                הנקודה שלך
                <br />
                בדו״ח!
              </>
            ) : (
              <>
                הפעם היא
                <br />
                לא נכנסה
              </>
            )}
          </h2>
          <p>
            {inReport
              ? `נכנסת למקום ${myRank} מתוך ${ranked.length} טוקבקים, ונשלחת לחברי הוועדה לפני הדיון.`
              : `הגעת למקום ${myRank} מתוך ${ranked.length}. חמש הנקודות עם הכי הרבה תמיכה נשלחו לוועדה, וכל קול שנתת נספר.`}
          </p>
        </section>
      ) : null}
      <section className={styles.sentDoc}>
        <h2>מה נשלח לוועדה</h2>
        <p className={styles.sentLead}>
          {top.length === 5 ? "5 הנקודות" : "הנקודות"} שקיבלו הכי הרבה תמיכה,
          מתוך {ranked.length.toLocaleString("he")} טוקבקים
        </p>
        <ol className={styles.sentList}>
          {top.map((t, i) => {
            const isMine = myIds.includes(t.id);
            return (
              <li key={t.id} data-mine={isMine ? "" : undefined}>
                <span className={styles.sentRank}>{i + 1}</span>
                <span className={styles.sentText}>
                  <span>{t.body}</span>
                  <small>
                    {isMine
                      ? "הטוקבק שלך"
                      : ((t as { author_label?: string }).author_label ?? "אזרח/ית")}{" "}
                    · {t.support_count.toLocaleString("he")} בעד
                  </small>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section className={styles.sentNext}>
        <h2>מה קורה עכשיו?</h2>
        <p>
          הדו״ח הועבר ליו״ר הוועדה ולחבריה לפני הדיון. כשיפורסם הפרוטוקול,
          נשלח לך התראה.
        </p>
      </section>
      <div className={styles.sentActions}>
        <Link to={`/sessions/${sessionId}/report`} className={styles.sentButton}>
          לדו״ח המלא
        </Link>
        <ShareReport sessionId={sessionId} />
      </div>
    </>
  );
}

function ShareReport({ sessionId }: { sessionId: number }) {
  const [done, setDone] = useState("");
  return (
    <>
      <button
        type="button"
        className={styles.sentLink}
        onClick={async () => {
          const url = `${window.location.origin}${window.location.pathname.replace(/\/sessions\/.*/, "")}/sessions/${sessionId}/report`;
          try {
            if (navigator.share) await navigator.share({ title: "הדו״ח לוועדה", url });
            else {
              await navigator.clipboard.writeText(url);
              setDone("הקישור לדו״ח הועתק.");
            }
          } catch {
            // The share sheet was closed.
          }
        }}
      >
        שיתוף הדו״ח
      </button>
      <p role="status" className={styles.sentNote}>
        {done}
      </p>
    </>
  );
}
