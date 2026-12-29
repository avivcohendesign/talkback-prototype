import { TopicIcon } from "../topics/TopicIcon";
import { israelToday, ISRAEL_TIME_ZONE } from "@shared/knesset";
import type { SessionListItem } from "@shared/schemas/sessions";
import type { Topic } from "@shared/schemas/topics";
import { Link } from "react-router";
import { Card } from "../../components";
import { formatSessionDate } from "../../lib/dates";
import { useNow } from "../../lib/useNow";
import { reportLockAt } from "@shared/participation";
import { committeeStyle } from "../committees/color";
import styles from "./SessionCard.module.css";

const calendar = new Intl.DateTimeFormat("he-IL", {
  timeZone: ISRAEL_TIME_ZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

type SessionCardProps = {
  session: SessionListItem;
  asOf: number;
  topics?: Topic[];
  /** Design: the user's topics and committees, to mark matching sessions. */
  interests?: { topic_ids: string[]; committee_ids: number[] };
};

const HOUR = 3_600_000;
/** Design: how long a session counts as happening now, for the "עכשיו" tag. */
const LIVE_HOURS = 3;
/** Design: the countdown bar fills over the last week before participation closes. */
const WINDOW = 7 * 24 * HOUR;

function leftText(ms: number) {
  const hours = ms / HOUR;
  if (hours >= 48) return `נשארו ${Math.floor(hours / 24)} ימים להצביע`;
  if (hours >= 2) return `נשארו ${Math.floor(hours)} שעות להצביע`;
  if (hours >= 1) return "נשארה שעה להצביע";
  return `נשארו ${Math.max(1, Math.round(ms / 60_000))} דקות להצביע`;
}

const BUBBLE = "M0 2.5 20 0 20 20.5 9 20.5 5.5 25 4.5 21 0 21z";

const dayLabel = new Intl.DateTimeFormat("he-IL", {
  timeZone: ISRAEL_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "numeric",
});

export function SessionList({
  sessions,
  asOf,
  topics,
  interests,
}: Omit<SessionCardProps, "session"> & { sessions: SessionListItem[] }) {
  const days = new Map<string, SessionListItem[]>();
  for (const session of sessions) {
    const date = israelToday(new Date(session.starts_at));
    const group = days.get(date);
    if (group) group.push(session);
    else days.set(date, [session]);
  }
  return (
    <div className={styles.days}>
      {[...days].map(([date, rows]) => (
        <section key={date}>
          <div className={styles.dayHead}>
            <time className={styles.date} dir="auto" dateTime={date}>
              {dayLabel.format(new Date(rows[0].starts_at))}
            </time>
            <span className={styles.dayCount}>
              <svg viewBox="0 0 20 25" aria-hidden="true">
                <path d={BUBBLE} />
              </svg>
              {rows.length === 1 ? "ישיבה אחת" : `${rows.length} ישיבות`}
            </span>
          </div>
          <ul className={styles.list}>
            {rows.map((session) => (
              <li key={session.id}>
                <SessionCard session={session} asOf={asOf} topics={topics} interests={interests} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
export function SessionCard({ session, asOf, topics = [], interests }: SessionCardProps) {
  const updated =
    session.change_state === "updated" && asOf < Date.parse(session.starts_at);
  const date = formatSessionDate(session.starts_at);
  const parts = calendar.formatToParts(new Date(session.starts_at));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value;
  const [first, ...remaining] = session.agenda ?? [];
  // Design (Figma): a short summary and the number of talkbacks on the card.
  // Neither is in the sessions API yet; they show only where data has them.
  const { summary_he: summary, talkback_count: talkbackCount } =
    session as typeof session & {
      summary_he?: string;
      talkback_count?: number;
    };
  const labels = topics.filter((topic) =>
    session.topic_ids?.includes(topic.id),
  );

  const now = useNow(60_000).getTime();
  const start = Date.parse(session.starts_at);
  const live =
    !session.is_cancelled &&
    !session.finished_at &&
    now >= start &&
    now < start + LIVE_HOURS * HOUR;
  const left = reportLockAt(session.starts_at).getTime() - now;
  const open = !session.is_cancelled && !session.report_status && left > 0;

  const matches = Boolean(
    interests &&
      (session.topic_ids?.some((id) => interests.topic_ids.includes(id)) ||
        interests.committee_ids.includes(session.committee_id)),
  );

  return (
    <Card
      variant="editorial"
      padding="none"
      className={styles.card}
      data-match={matches || undefined}
      data-live={live || undefined}
      style={committeeStyle(session.committee_id)}
    >
      {labels.length > 0 && (
        <ul className={styles.labels} aria-label="נושאים">
          {labels.map((topic) => (
            <li key={topic.id}>
              <TopicIcon id={topic.id} compact />
              <span>{topic.name_he}</span>
            </li>
          ))}
        </ul>
      )}
      <div className={styles.content}>
        <time
          className={styles.calendar}
          dateTime={session.starts_at}
          aria-label={date}
        >
          <span className={styles.dayBlock}>
            <bdi dir="ltr">
              {part("day")}|{part("month")}|{part("year")}
            </bdi>
            <strong>{part("weekday")?.replace(/^יום /, "")}</strong>
          </span>
          <bdi dir="ltr">
            {part("hour")}:{part("minute")}
          </bdi>
        </time>
        <h2 className={styles.title}>{first?.name ?? "סדר היום טרם פורסם."}</h2>
        <div className={styles.meta}>
          <span className={styles.committee}>
            <i className={styles.committeeMark} aria-hidden="true" />
            {session.committee_name}
          </span>
          {live && <strong className={styles.live}>עכשיו</strong>}

          {session.is_cancelled ? (
            <strong className={styles.cancelled}>בוטלה</strong>
          ) : updated ? (
            <strong className={styles.updated}>עודכנה</strong>
          ) : null}
          {session.report_status === "locked" && (
            <strong className={styles.reportLocked}>הדו״ח כבר נחתם</strong>
          )}
          {session.is_demo && <span>נתוני הדגמה</span>}
        </div>
        {summary ? (
          <p className={styles.summary}>{summary}</p>
        ) : (
          remaining.length > 0 && (
            <ul className={styles.agenda}>
              {remaining.map((item) => (
                <li key={item.id}>{item.name}</li>
              ))}
            </ul>
          )
        )}
        {open && (
          <div className={styles.countdown}>
            <span>{leftText(left)}</span>
            <span
              className={styles.bar}
              aria-hidden="true"
              style={{
                ["--fill" as string]: Math.min(1, Math.max(0.04, 1 - left / WINDOW)),
              }}
            />
          </div>
        )}
        {session.report_status === "locked" && (
          <Link
            className={styles.report}
            to={`/sessions/${session.id}/report`}
            aria-label={`לצפייה בדו״ח של ${session.committee_name}, ${date}`}
          >
            לצפייה בדו״ח
          </Link>
        )}
        <Link
          className={styles.link}
          to={`/sessions/${session.id}`}
          aria-label={`לפרטי הישיבה של ${session.committee_name}, ${date}`}
        >
          <span>
            {talkbackCount ? (
              <bdi className={styles.count}>
                <bdi dir="ltr">+{talkbackCount}</bdi> תגובות
              </bdi>
            ) : (
              "לפרטי הישיבה"
            )}
          </span>
          <img src="/art/arrow.svg" alt="" />
        </Link>
      </div>
    </Card>
  );
}
