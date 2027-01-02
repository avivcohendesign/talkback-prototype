import { israelToday, parseKnessetId } from "@shared/knesset";
import { Link, useParams } from "react-router";
import { QueryState } from "../../components";
import { useCommittee } from "../../features/committees/hooks";
import { useSessions } from "../../features/sessions/hooks";
import { SessionCard } from "../../features/sessions/SessionCard";
import { useTopics } from "../../features/topics/hooks";
import NotFoundPage from "../NotFoundPage";
import styles from "./Committees.module.css";

/** Demo fields the prototype adds to a committee (prototype/mock.js). */
type Extras = {
  about_he?: string;
  reports?: { title: string; date: string; points: number; session_id: number }[];
};

const DATE = new Intl.DateTimeFormat("he-IL", {
  day: "numeric",
  month: "numeric",
  timeZone: "Asia/Jerusalem",
});

/**
 * Design (Jan 2, "13ב · עמוד ועדה · מעודכן"): the committee in a green banner,
 * what it deals with, its coming sessions as the home screen's cards, and the
 * reports the public sent it. Owner: Track A.
 */
export default function CommitteeDetailPage() {
  const id = parseKnessetId(useParams().id);
  const committeeQuery = useCommittee(id);
  const topics = useTopics();
  const sessionsQuery = useSessions(
    { from: israelToday(), committee_id: id === undefined ? [] : [id] },
    { enabled: committeeQuery.isSuccess },
  );

  if (id === undefined) return <NotFoundPage />;

  return (
    <main className={styles.page}>
      <QueryState query={committeeQuery} what="הוועדה">
        {(committee) => {
          const extras = committee as typeof committee & Extras;
          const reports = extras.reports ?? [];
          const upcoming = (sessionsQuery.data ?? []).filter(
            (session) => !session.is_cancelled,
          );
          return (
            <>
              <header className={styles.banner} data-tone="green">
                {committee.type_desc ? (
                  <p className={styles.kicker}>{committee.type_desc}</p>
                ) : null}
                <h1>{committee.name}</h1>
              </header>
              <div className={styles.body}>
                <section className={styles.about}>
                  <h2>על הוועדה</h2>
                  {extras.about_he ? <p>{extras.about_he}</p> : null}
                  {sessionsQuery.isSuccess ? (
                    <p className={styles.facts}>
                      {upcoming.length === 1
                        ? "ישיבה אחת קרובה"
                        : `${upcoming.length} ישיבות קרובות`}
                      {reports.length
                        ? ` · ${reports.length} דו״חות מהציבור`
                        : ""}
                    </p>
                  ) : null}
                </section>
                <section className={styles.group}>
                  <h2>ישיבות קרובות</h2>
                  <QueryState
                    query={sessionsQuery}
                    what="הישיבות"
                    isEmpty={(sessions) => sessions.length === 0}
                    empty={
                      <div className={styles.emptyPoster}>
                        <svg aria-hidden="true" viewBox="0 0 48 40" width="48" height="40">
                          <path d="M0 0h20v14H9l-5 6 1-6H0zM24 4h24v16h-9l5 8-10-8H24z" fill="#f2f0e8" />
                        </svg>
                        <h3>
                          אין ישיבות
                          <br />
                          בקרוב
                        </h3>
                        <p>כשהוועדה תקבע ישיבה חדשה, היא תופיע כאן.</p>
                      </div>
                    }
                  >
                    {(sessions) => (
                      <ul className={styles.cards}>
                        {sessions.map((session) => (
                          <li key={session.id}>
                            <SessionCard
                              session={session}
                              asOf={sessionsQuery.dataUpdatedAt}
                              topics={topics.data}
                              dateLine
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                  </QueryState>
                </section>
                {reports.length ? (
                  <section className={styles.group}>
                    <h2>דו״חות שנשלחו לוועדה</h2>
                    <ul className={styles.reports}>
                      {reports.map((report) => (
                        <li key={report.title}>
                          <Link
                            to={`/sessions/${report.session_id}/report`}
                            className={styles.row}
                          >
                            <span className={styles.rowText}>
                              <strong>{report.title}</strong>
                              <span>
                                {DATE.format(new Date(`${report.date}T12:00:00Z`)).replace(".", "/")}{" "}
                                · {report.points} נקודות מהציבור
                              </span>
                            </span>
                            <i aria-hidden="true" className={styles.arrow} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            </>
          );
        }}
      </QueryState>
    </main>
  );
}
