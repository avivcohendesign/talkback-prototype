import { parseKnessetId } from "@shared/knesset";
import { reportLockAt } from "@shared/participation";
import type { SessionDetail } from "@shared/schemas/sessions";
import { useState } from "react";
import { useParams } from "react-router";
import { ExplanationPanel } from "../../features/explanations/ExplanationPanel";
import { KnessetLink } from "../../features/explanations/ExplanationView";
import { useSession } from "../../features/sessions/hooks";
import { SessionHeader } from "../../features/sessions/SessionHeader";
import { useSessionTalkbacks } from "../../features/talkbacks/hooks";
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
 * Design: "84 · אזרחים הביעו את עמדתם לקראת הוועדה". In the demo the number is
 * the talkbacks plus every vote on them.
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
    <section className={styles.count} aria-label="השתתפות">
      <p className={styles.number}>{count.toLocaleString("he")}</p>
      <p>אזרחים הביעו את עמדתם לקראת הוועדה</p>
    </section>
  );
}
