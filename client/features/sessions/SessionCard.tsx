import { useLayoutEffect, useRef, useState } from "react";
import { illustrationFor } from "../topics/artwork";
import { ILLUSTRATION_COLOR } from "../topics/colors";
import { israelToday, ISRAEL_TIME_ZONE } from "@shared/knesset";
import type { SessionListItem } from "@shared/schemas/sessions";
import type { Topic } from "@shared/schemas/topics";
import { Link } from "react-router";
import { Card } from "../../components";
import { useAuth } from "../../lib/auth";
import { usePreferences } from "../preferences/hooks";
import { useSessionTalkbacks } from "../talkbacks/hooks";
import { formatSessionDate } from "../../lib/dates";
import { useNow } from "../../lib/useNow";
import { reportLockAt } from "@shared/participation";
import styles from "./SessionCard.module.css";


type SessionCardProps = {
  session: SessionListItem;
  asOf: number;
  topics?: Topic[];
};

const HOUR = 3_600_000;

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
  pickDay = false,
}: Omit<SessionCardProps, "session"> & {
  sessions: SessionListItem[];
  /** Design: one day at a time, chosen from small day cards. */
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
        {/* Design (Dec 30, "פלואו מעודכן"): arrows at both ends step a day. */}
        <div className={styles.dayRow}>
          <button
            type="button"
            className={styles.dayStep}
            aria-label="היום הקודם"
            disabled={order.indexOf(current) <= 0}
            onClick={() => {
              setDir("back");
              setPicked(order[order.indexOf(current) - 1]);
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 10 17" width="10" height="17">
              <path d="M1 1l7.5 7.5L1 16" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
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
                <span className={styles.dayWord}>יום</span>
                <span className={styles.dayLetter}>
                  {dayLetter.format(at).replace("יום ", "").replace("׳", "")}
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
          <button
            type="button"
            className={styles.dayStep}
            aria-label="היום הבא"
            disabled={order.indexOf(current) >= order.length - 1}
            onClick={() => {
              setDir("next");
              setPicked(order[order.indexOf(current) + 1]);
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 10 17" width="10" height="17">
              <path d="M9 1L1.5 8.5 9 16" fill="none" stroke="currentColor" strokeWidth="2" />
            </svg>
          </button>
        </div>
        <section
          key={current}
          role="tabpanel"
          data-dir={dir}
          className={styles.dayPanel}
        >
          <DayInfo date={current} rows={rows} />
          {rows.length ? (
            <ul className={styles.list}>
              {rows.map((session) => (
                <li key={session.id}>
                  <SessionCard session={session} asOf={asOf} topics={topics} />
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
                <SessionCard session={session} asOf={asOf} topics={topics} />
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
/**
 * Design (Dec 30, "פלואו מעודכן"): the line under the days. "יום ראשון ·
 * 29/12 · 5 ישיבות · 2 בנושאים שבחרת"; the last part, in coral, only for a
 * person who follows something.
 */
function DayInfo({ date, rows }: { date: string; rows: SessionListItem[] }) {
  const { user } = useAuth();
  const { data: prefs } = usePreferences({ enabled: Boolean(user) });
  const at = dayAt(date);
  const mine = prefs
    ? rows.filter(
        (row) =>
          prefs.committee_ids.includes(row.committee_id) ||
          (row.topic_ids ?? []).some((id) => prefs.topic_ids.includes(id)),
      ).length
    : 0;
  const count = rows.length === 1 ? "ישיבה אחת" : `${rows.length} ישיבות`;
  return (
    <p className={styles.dayInfo}>
      <time dateTime={date}>
        {weekdayLong.format(at)} · {shortDate.format(at).replace(".", "/")}
      </time>
      {" · "}
      {count}
      {mine ? (
        <>
          {" · "}
          <span className={styles.dayMine}>
            {mine === 1 ? "אחת בנושאים שבחרת" : `${mine} בנושאים שבחרת`}
          </span>
        </>
      ) : null}
    </p>
  );
}
const weekdayLong = new Intl.DateTimeFormat("he-IL", {
  weekday: "long",
  timeZone: ISRAEL_TIME_ZONE,
});
const shortDate = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  month: "numeric",
  timeZone: ISRAEL_TIME_ZONE,
});
const clock = new Intl.DateTimeFormat("he-IL", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: ISRAEL_TIME_ZONE,
});

/** Hours left to respond, as the Figma says it: "נשארו 18 שעות להגיב". */
function respondText(ms: number) {
  return leftText(ms).replace("להצביע", "להגיב");
}

/**
 * Design (Dec 30, "פלואו מעודכן"): a cream card. The committee and the time,
 * the topics as outlined pills, the first agenda item as the title, and at
 * the bottom how long is left, how many talkbacks, and an arrow into the
 * session. A cancelled session is grey with its title crossed out.
 */
export function SessionCard({ session, asOf, topics = [] }: SessionCardProps) {
  const updated =
    session.change_state === "updated" && asOf < Date.parse(session.starts_at);
  const date = formatSessionDate(session.starts_at);
  const [first] = session.agenda ?? [];
  const labels = topics.filter((topic) =>
    session.topic_ids?.includes(topic.id),
  );
  const now = useNow(60_000).getTime();
  const left = reportLockAt(session.starts_at).getTime() - now;
  const open = !session.is_cancelled && !session.report_status && left > 0;
  // The demo's sample sessions carry a count of their own; otherwise the list.
  const listed = useSessionTalkbacks(session.id).data?.talkbacks.length;
  const talkbacks =
    (session as { talkback_count?: number }).talkback_count ?? listed;

  return (
    <Card
      variant="editorial"
      padding="none"
      className={styles.card}
      data-cancelled={session.is_cancelled || undefined}
    >
      <div className={styles.content}>
        <p className={styles.top}>
          <span>
            {session.committee_name} ·{" "}
            <time dateTime={session.starts_at} aria-label={date}>
              {clock.format(new Date(session.starts_at))}
            </time>
          </span>
          {session.is_cancelled ? (
            <strong className={styles.cancelled}>הישיבה בוטלה</strong>
          ) : updated ? (
            <strong className={styles.updated}>עודכנה</strong>
          ) : null}
        </p>
        {labels.length > 0 && (
          <ul className={styles.chips} aria-label="נושאים">
            {labels.map((topic) => (
              <li key={topic.id}>{topic.name_he}</li>
            ))}
          </ul>
        )}
        <h2 className={styles.title}>{first?.name ?? "סדר היום טרם פורסם."}</h2>
        <div className={styles.bottom}>
          {open ? <span className={styles.left}>{respondText(left)}</span> : null}
          {talkbacks ? (
            <span className={styles.talkbacks}>
              <span aria-hidden="true" className={styles.bubble} />+
              {talkbacks.toLocaleString("he")} טוקבקים
            </span>
          ) : null}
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
            <img src="/art/arrow.svg" alt="" />
          </Link>
        </div>
      </div>
    </Card>
  );
}
