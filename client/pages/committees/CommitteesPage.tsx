import { israelToday } from "@shared/knesset";
import type { Committee } from "@shared/schemas/committees";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { QueryState } from "../../components";
import { useCommittees } from "../../features/committees/hooks";
import { useSessions } from "../../features/sessions/hooks";
import styles from "./Committees.module.css";

/** The groups of the list, in order, by the Knesset's committee type. */
const GROUPS: { type: string; title: string; chip: string }[] = [
  { type: "ועדה ראשית", title: "ועדות ראשיות", chip: "ראשיות" },
  { type: "ועדה מיוחדת", title: "ועדות מיוחדות", chip: "מיוחדות" },
  { type: "ועדה משותפת", title: "ועדות משותפות", chip: "משותפות" },
  { type: "ועדת משנה", title: "ועדות משנה", chip: "משנה" },
  { type: "ועדת הכנסת", title: "ועדת הכנסת והמסדרת", chip: "ועדת הכנסת" },
  { type: "ועדה זמנית", title: "ועדות זמניות", chip: "זמניות" },
];

/** A week from today, as YYYY-MM-DD in Israel. */
function weekAhead() {
  return israelToday(new Date(Date.now() + 7 * 86_400_000));
}

function weekText(count: number) {
  if (!count) return "אין ישיבות השבוע";
  return count === 1 ? "ישיבה אחת השבוע" : `${count} ישיבות השבוע`;
}

/**
 * Design (Jan 2, "11ב · כל הוועדות · מעודכן"): a green banner, a search box,
 * filter chips by committee type that scroll sideways, and the committees in
 * cream lists grouped by type. Each row says how many sessions it has this
 * week and opens the committee. Owner: Track A.
 */
export default function CommitteesPage() {
  const query = useCommittees();
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string | undefined>();
  const week = useSessions({ from: israelToday(), to: weekAhead() });
  const perCommittee = useMemo(() => {
    const counts = new Map<number, number>();
    for (const session of week.data ?? [])
      if (!session.is_cancelled)
        counts.set(
          session.committee_id,
          (counts.get(session.committee_id) ?? 0) + 1,
        );
    return counts;
  }, [week.data]);

  return (
    <main className={styles.page}>
      <header className={styles.banner} data-tone="green">
        <h1>כל הוועדות</h1>
        {query.isSuccess ? (
          <p>
            {query.data.length} ועדות פעילות בכנסת. אפשר להיכנס לכל ועדה ולראות
            את הישיבות הקרובות שלה.
          </p>
        ) : null}
      </header>
      <div className={styles.body}>
        <label className={styles.search}>
          <span className={styles.srOnly}>חיפוש ועדה</span>
          <input
            type="search"
            value={search}
            placeholder="חיפוש ועדה"
            onChange={(event) => setSearch(event.target.value)}
          />
          <svg aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
            <circle
              cx="7.5"
              cy="7.5"
              r="5.8"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
            />
            <path d="M11.8 11.8 16.5 16.5" stroke="currentColor" strokeWidth="2.8" />
          </svg>
        </label>
        <QueryState
          query={query}
          what="הוועדות"
          isEmpty={(committees) => committees.length === 0}
          empty={<p>עדיין אין ועדות בכנסת הנוכחית.</p>}
        >
          {(committees) => (
            <Directory
              committees={committees}
              search={search}
              type={type}
              setType={setType}
              perCommittee={week.isSuccess ? perCommittee : undefined}
            />
          )}
        </QueryState>
      </div>
    </main>
  );
}

function Directory({
  committees,
  search,
  type,
  setType,
  perCommittee,
}: {
  committees: Committee[];
  search: string;
  type: string | undefined;
  setType: (type: string | undefined) => void;
  perCommittee: Map<number, number> | undefined;
}) {
  const words = search.trim();
  const found = committees.filter(
    (committee) => !words || committee.name.includes(words),
  );
  const groups = GROUPS.map((group) => ({
    ...group,
    rows: found.filter((committee) => committee.type_desc === group.type),
  }));
  const others = found.filter(
    (committee) => !GROUPS.some((group) => group.type === committee.type_desc),
  );
  if (others.length)
    groups.push({ type: "", title: "ועדות נוספות", chip: "נוספות", rows: others });
  const shown = groups.filter(
    (group) => group.rows.length && (!type || group.type === type),
  );

  return (
    <>
      <div className={styles.chipsScroll}>
        <div className={styles.chips} role="group" aria-label="סינון לפי סוג">
          <button
            type="button"
            aria-pressed={!type}
            onClick={() => setType(undefined)}
          >
            הכל <span>{found.length}</span>
          </button>
          {groups
            .filter((group) => group.rows.length)
            .map((group) => (
              <button
                key={group.title}
                type="button"
                aria-pressed={type === group.type}
                onClick={() => setType(type === group.type ? undefined : group.type)}
              >
                {group.chip} <span>{group.rows.length}</span>
              </button>
            ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className={styles.none} role="status">
          לא מצאנו ועדה בשם הזה. אפשר לנסות מילה אחרת.
        </p>
      ) : (
        shown.map((group) => (
          <section key={group.title} className={styles.group}>
            <h2>
              {group.title} <span>{group.rows.length}</span>
            </h2>
            <ul className={styles.rows}>
              {group.rows.map((committee) => {
                const count = perCommittee?.get(committee.id) ?? 0;
                return (
                  <li key={committee.id}>
                    <Link to={`/committees/${committee.id}`} className={styles.row}>
                      <span className={styles.rowText}>
                        <strong>{committee.name}</strong>
                        {perCommittee ? (
                          <span data-none={count ? undefined : ""}>
                            {weekText(count)}
                          </span>
                        ) : null}
                      </span>
                      <i aria-hidden="true" className={styles.arrow} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
