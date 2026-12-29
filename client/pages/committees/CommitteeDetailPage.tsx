import { Link } from "react-router";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { EmptyPoster } from "../EmptyPoster";
import styles from "./CommitteesPage.module.css";
import { israelToday, parseKnessetId } from "@shared/knesset";
import { useParams } from "react-router";
import { QueryState } from "../../components";
import { useCommittee } from "../../features/committees/hooks";
import { useSessions } from "../../features/sessions/hooks";
import { SessionList } from "../../features/sessions/SessionCard";
import { useTopics } from "../../features/topics/hooks";
import NotFoundPage from "../NotFoundPage";

/** One committee and its sessions. Owner: Track A. */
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
    <main className={styles.detail}>
      <div>
        <Link className={styles.back} to="/committees">
          <InterfaceIcon name="back" />
          לכל הוועדות
        </Link>
        <QueryState query={committeeQuery} what="הוועדה">
          {(committee) => (
            <>
              <header className={styles.masthead}>
                <h1>{committee.name}</h1>
              </header>
              {committee.type_desc && <p>{committee.type_desc}</p>}
              {committee.category_desc && <p>{committee.category_desc}</p>}
              {committee.is_demo && <p>נתוני הדגמה</p>}
            </>
          )}
        </QueryState>
      </div>
      {committeeQuery.isSuccess && (
        <section>
          <h2 className={styles.upcoming}>ישיבות קרובות</h2>
          <QueryState
            query={sessionsQuery}
            what="הישיבות"
            isEmpty={(sessions) => sessions.length === 0}
            empty={
              <EmptyPoster title="אין ישיבות בקרוב" tone="yellow">
                כשהוועדה תקבע ישיבה חדשה, היא תופיע כאן.
              </EmptyPoster>
            }
          >
            {(sessions) => (
              <SessionList
                sessions={sessions}
                asOf={sessionsQuery.dataUpdatedAt}
                topics={topics.data}
              />
            )}
          </QueryState>
        </section>
      )}
    </main>
  );
}
