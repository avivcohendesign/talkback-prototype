import { useLayoutEffect, useRef, useState } from "react";
import { TopicIcon } from "../topics/TopicIcon";
import { illustrationFor } from "../topics/artwork";
import { ILLUSTRATION_COLOR } from "../topics/colors";
import { israelToday, ISRAEL_TIME_ZONE } from "@shared/knesset";
import type { SessionListItem } from "@shared/schemas/sessions";
import type { Topic } from "@shared/schemas/topics";
import { Link } from "react-router";
import { Card } from "../../components";
import { formatSessionDate } from "../../lib/dates";
import { useNow } from "../../lib/useNow";
import { reportLockAt } from "@shared/participation";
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
  pickDay = false,
}: Omit<SessionCardProps, "session"> & {
  sessions: SessionListItem[];
  /** Design (demo, Dec 29): one day at a time, chosen from small day squares. */
  pickDay?: boolean;
}) {
  const days = new Map<string, SessionListItem[]>();
  for (const session of sessions) {
    const date = israelToday(new Date(session.starts_at));
    const group = days.get(date);
    if (group) group.push(session);
    else days.set(date, [session]);
  }
  const entries = [...days];
  const today = israelToday(new Date());
  const [picked, setPicked] = useState<string | undefined>();
  const [dir, setDir] = useState<"next" | "back" | undefined>();
  const pickerRef = useRef<HTMLDivElement>(null);
  // Design (Dec 29): the page banner's tail points at the chosen day. The
  // page reads --day-tail, the tail's distance from the banner's start edge.
  useLayoutEffect(() => {
    const picker = pickerRef.current;
    const page = picker?.closest("main");
    if (!picker || !page) return;
    const aim = () => {
      const day = picker.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!day) return;
      const box = page.getBoundingClientRect();
      const at = day.getBoundingClientRect();
      const half = picker.getBoundingClientRect();
      const center = Math.min(
        Math.max(at.left + at.width / 2, half.left + 25),
        half.right - 25,
      );
      page.style.setProperty("--day-tail", `${box.right - center}px`);
    };
    aim();
    picker.addEventListener("scroll", aim, { passive: true });
    window.addEventListener("resize", aim);
    return () => {
      picker.removeEventListener("scroll", aim);
      window.removeEventListener("resize", aim);
    };
  });
  useLayoutEffect(() => {
    const page = pickerRef.current?.closest("main");
    return () => {
      page?.style.removeProperty("--day-tail");
    };
  }, []);
  if (pickDay && entries.length > 0) {
    // Every working day (Sunday to Thursday) of each week the list reaches,
    // even with no sessions; Friday and Saturday only when they have one.
    const keys = entries.map(([date]) => date);
    const first = keys[0] < today ? keys[0] : today;
    const last = keys[keys.length - 1] > today ? keys[keys.length - 1] : today;
    const weeks: string[][] = [];
    const cursor = dayAt(first);
    cursor.setUTCDate(cursor.getUTCDate() - cursor.getUTCDay());
    for (
      ;
      cursor.toISOString().slice(0, 10) <= last || cursor.getUTCDay() !== 0;
    ) {
      const key = cursor.toISOString().slice(0, 10);
      if (cursor.getUTCDay() === 0) weeks.push([]);
      if (cursor.getUTCDay() < 5 || days.has(key))
        weeks[weeks.length - 1].push(key);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    const order = weeks.flat();
    const current =
      picked && order.includes(picked)
        ? picked
        : keys.includes(today)
          ? today
          : (keys.find((key) => key > today) ?? keys[0]);
    const rows = days.get(current) ?? [];
    return (
      <div className={styles.days} data-pick-day="">
        {/* One row of days; it scrolls sideways into the next week. */}
        <div
          ref={pickerRef}
          className={styles.dayPicker}
          role="tablist"
          aria-label="ימי השבוע"
        >
          {order.map((date, i) => {
            const at = dayAt(date);
            const dayRows = days.get(date) ?? [];
            return (
              <button
                key={date}
                ref={
                  date === current
                    ? (el) => {
                        // Bring the chosen day to the middle of the row,
                        // without moving the page.
                        const row = el?.parentElement;
                        if (!el || !row) return;
                        row.scrollTo({
                          left:
                            el.offsetLeft -
                            (row.clientWidth - el.offsetWidth) / 2,
                          behavior: "smooth",
                        });
                      }
                    : undefined
                }
                type="button"
                role="tab"
                aria-selected={date === current}
                aria-label={dayLabel.format(at)}
                data-today={date === today ? "" : undefined}
                data-past={date < today ? "" : undefined}
                data-week-start={i > 0 && at.getUTCDay() === 0 ? "" : undefined}
                className={styles.daySquare}
                onClick={() => {
                  setDir(
                    order.indexOf(date) > order.indexOf(current)
                      ? "next"
                      : "back",
                  );
                  setPicked(date);
                }}
              >
                <span className={styles.dayLetter}>
                  {dayLetter.format(at).replace("יום ", "")}
                </span>
                <span className={styles.dayDate}>{dayOfMonth.format(at)}</span>
                {/* One dot per topic discussed that day, in the topic's colour. */}
                <span className={styles.dayDots} aria-hidden="true">
                  {[...new Set(dayRows.flatMap((row) => row.topic_ids ?? []))]
                    .slice(0, 3)
                    .map((id) => (
                      <i
                        key={id}
                        style={{
                          background:
                            ILLUSTRATION_COLOR[illustrationFor(id)] ??
                            "var(--brand-ink)",
                        }}
                      />
                    ))}
                </span>
              </button>
            );
          })}
        </div>
        <section
          key={current}
          role="tabpanel"
          data-dir={dir}
          className={styles.dayPanel}
        >
          <time className={styles.date} dir="auto" dateTime={current}>
            {dayLabel.format(dayAt(current))}
          </time>
          {rows.length ? (
            <ul className={styles.list}>
              {rows.map((session) => (
                <li key={session.id}>
                  <SessionCard
                    session={session}
                    asOf={asOf}
                    topics={topics}
                    interests={interests}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.dayEmpty}>אין ישיבות להצגה ביום הזה.</p>
          )}
        </section>
      </div>
    );
  }
  return (
    <div className={styles.days}>
      {entries.map(([date, rows]) => (
        <section key={date}>
          <time className={styles.date} dir="auto" dateTime={date}>
            {dayLabel.format(new Date(rows[0].starts_at))}
          </time>
          <ul className={styles.list}>
            {rows.map((session) => (
              <li key={session.id}>
                <SessionCard
                  session={session}
                  asOf={asOf}
                  topics={topics}
                  interests={interests}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
const dayLetter = new Intl.DateTimeFormat("he-IL", {
  weekday: "short",
  timeZone: ISRAEL_TIME_ZONE,
});
/** Noon UTC on an Israel calendar date ("YYYY-MM-DD"): the same date in Israel. */
const dayAt = (date: string) => new Date(`${date}T12:00:00Z`);
const dayOfMonth = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  timeZone: ISRAEL_TIME_ZONE,
});
export function SessionCard({
  session,
  asOf,
  topics = [],
  interests,
}: SessionCardProps) {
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
          <span>{session.committee_name}</span>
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
                ["--fill" as string]: Math.min(
                  1,
                  Math.max(0.04, 1 - left / WINDOW),
                ),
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
