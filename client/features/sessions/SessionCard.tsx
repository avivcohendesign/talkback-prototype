import { useLayoutEffect, useRef, useState } from "react";
import { illustrationFor } from "../topics/artwork";
import { ILLUSTRATION_COLOR } from "../topics/colors";
import { israelToday, ISRAEL_TIME_ZONE } from "@shared/knesset";
import type { SessionListItem } from "@shared/schemas/sessions";
import type { Topic } from "@shared/schemas/topics";
import { Link, useNavigate } from "react-router";
import { topicGlyph } from "../topics/TopicIcon";
import type { CSSProperties } from "react";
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
  /** On a committee's page: the day and date instead of the committee. */
  dateLine?: boolean;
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
            <EmptyDay
              date={current}
              today={today}
              next={order.find((key) => key > current && days.has(key))}
              rows={days}
              asOf={asOf}
              topics={topics}
              onPick={(key) => {
                setDir("next");
                setPicked(key);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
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
  const count =
    rows.length === 0
      ? date === israelToday(new Date())
        ? "אין ישיבות היום"
        : "אין ישיבות"
      : rows.length === 1
        ? "ישיבה אחת"
        : `${rows.length} ישיבות`;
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
const shortWeekday = new Intl.DateTimeFormat("he-IL", {
  weekday: "short",
  timeZone: ISRAEL_TIME_ZONE,
});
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

/** Design (Jan 2): the short form on the card, "נשארו 5 שעות". */
function leftShort(ms: number) {
  return leftText(ms).replace(" להצביע", "");
}

/**
 * Design (Jan 2, "פלואו מעודכן", דף ראשי): a cream card on one grid. The
 * committee and the time on the right of the first line, how long is left (or
 * that it was cancelled) on the left in coral; the topics as outlined pills
 * with their icon; the first agenda item as the title; at the bottom the
 * number of talkbacks and "לכתוב טוקבק". The whole card opens the session.
 */
export function SessionCard({
  session,
  asOf,
  topics = [],
  dateLine = false,
}: SessionCardProps) {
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
    (session as { talkback_count?: number }).talkback_count ?? listed ?? 0;
  const at = new Date(session.starts_at);
  const navigate = useNavigate();
  const heading = dateLine
    ? `${shortWeekday.format(at)} · ${shortDate.format(at).replace(".", "/")} · `
    : `${session.committee_name} / `;

  return (
    <Card
      variant="editorial"
      padding="none"
      className={styles.card}
      data-cancelled={session.is_cancelled || undefined}
      data-grid="jan2"
      onClick={(event) => {
        // Anywhere on the card opens the session; the links inside keep
        // their own target ("לכתוב טוקבק" opens it with the sheet up).
        if ((event.target as HTMLElement).closest("a")) return;
        if (window.getSelection()?.toString()) return;
        void navigate(`/sessions/${session.id}`);
      }}
    >
      <div className={styles.content}>
        <p className={styles.top}>
          <span>
            {heading}
            <time dateTime={session.starts_at} aria-label={date}>
              {clock.format(new Date(session.starts_at))}
            </time>
          </span>
          {session.is_cancelled ? (
            <strong className={styles.cancelled}>הישיבה בוטלה</strong>
          ) : updated ? (
            <strong className={styles.updated}>עודכנה</strong>
          ) : open ? (
            <strong className={styles.leftShort}>{leftShort(left)}</strong>
          ) : null}
        </p>
        {labels.length > 0 && (
          <ul className={styles.chips} aria-label="נושאים">
            {labels.map((topic) => (
              <li key={topic.id}>
                {topic.name_he}
                <i
                  aria-hidden="true"
                  className={styles.glyph}
                  style={{ "--glyph": `url(${topicGlyph(topic.id)})` } as CSSProperties}
                />
              </li>
            ))}
          </ul>
        )}
        <h2 className={styles.title}>{first?.name ?? "סדר היום טרם פורסם."}</h2>
        <div className={styles.bottom}>
          <span className={styles.talkbacks}>
            {talkbacks
              ? `${talkbacks.toLocaleString("he")} טוקבקים`
              : "עוד אין טוקבקים"}
          </span>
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
            state={open ? { compose: true } : undefined}
            aria-label={`${open ? "לכתוב טוקבק" : "לפרטי הישיבה"}: ${session.committee_name}, ${date}`}
          >
            <img src="/art/arrow.svg" alt="" />
            <span aria-hidden="true">{open ? "לכתוב טוקבק" : "לפרטי הישיבה"}</span>
          </Link>
        </div>
      </div>
    </Card>
  );
}

/**
 * Design (Jan 2, "השבוע בכנסת · אין ישיבות היום"): a day with no sessions.
 * A blue poster with quiet speech bubbles, then the first sessions of the
 * next day that has any, and a button to that day.
 */
function EmptyDay({
  date,
  today,
  next,
  rows,
  asOf,
  topics,
  onPick,
}: {
  date: string;
  today: string;
  next: string | undefined;
  rows: Map<string, SessionListItem[]>;
  asOf: number;
  topics?: Topic[];
  onPick: (date: string) => void;
}) {
  const isToday = date === today;
  const nextAt = next ? dayAt(next) : undefined;
  const tomorrow = new Date(dayAt(date).getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const weekday = nextAt ? weekdayLong.format(nextAt) : "";
  const when = next
    ? next === tomorrow
      ? `מחר, ב${weekday}`
      : `ב${weekday}`
    : "";
  const upcoming = next ? (rows.get(next) ?? []).slice(0, 2) : [];
  return (
    <div className={styles.emptyDay}>
      <section className={styles.emptyPoster}>
        <svg
          aria-hidden="true"
          className={styles.emptyArt}
          viewBox="0 0 317 104"
          width="317"
          height="104"
        >
          <path d="M71 12h46v28H91L81 52l2-12H71z" fill="#21164a" />
          <path d="M131 34h70v42h-26l16 18-30-18h-30z" fill="#fcd37b" />
          <path d="M197 0h120v70h-68l-26 26 6-26h-32z" fill="#f2f0e8" />
          <circle cx="238" cy="36" r="6" fill="#21164a" />
          <circle cx="257" cy="36" r="6" fill="#21164a" />
          <circle cx="276" cy="36" r="6" fill="#21164a" />
        </svg>
        <h2>
          <span>אין ישיבות</span>
          <span className={styles.emptyWhen}>
            {isToday ? "היום" : "ביום הזה"}
          </span>
        </h2>
        <p>
          {isToday
            ? "אין ישיבות ועדה שמתוכננות להיום."
            : "אין ישיבות ועדה שמתוכננות ליום הזה."}
          {when ? ` הישיבות הבאות מתחילות ${when}.` : ""}
        </p>
      </section>
      {next && upcoming.length > 0 ? (
        <>
          <div className={styles.emptyHead}>
            <h3>
              מחכות לך {next === tomorrow ? "מחר" : `ב${weekday}`}
            </h3>
            <button type="button" onClick={() => onPick(next)}>
              לכל הישיבות של {next === tomorrow ? "מחר" : weekday}
            </button>
          </div>
          <ul className={styles.list}>
            {upcoming.map((session) => (
              <li key={session.id}>
                <SessionCard session={session} asOf={asOf} topics={topics} />
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={styles.emptyButton}
            onClick={() => onPick(next)}
          >
            לישיבות של {weekday}
          </button>
        </>
      ) : null}
    </div>
  );
}
