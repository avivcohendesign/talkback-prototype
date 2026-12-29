import { Link } from "react-router";
import { committeeStyle } from "../../features/committees/color";
import styles from "./CommitteesPage.module.css";
import { Card, QueryState } from "../../components";
import { useCommittees } from "../../features/committees/hooks";

/** The current Knesset's committees. Owner: Track A. */
export default function CommitteesPage() {
  const query = useCommittees();

  return (
    <main className={styles.page}>
      <header className={styles.masthead}>
        <img src="/art/members.svg" alt="" />
        <h1>ועדות</h1>
      </header>
      <QueryState
        query={query}
        what="הוועדות"
        isEmpty={(committees) => committees.length === 0}
        empty={<p>עדיין אין ועדות בכנסת הנוכחית.</p>}
      >
        {(committees) => (
          <ul className={styles.directory}>
            {committees.map((committee) => (
              <li key={committee.id}>
                <Card padding="none" style={committeeStyle(committee.id)}>
                  <Link
                    className={styles.entry}
                    to={`/committees/${committee.id}`}
                  >
                    <strong>{committee.name}</strong>
                    <img src="/art/arrow.svg" alt="" />
                    {committee.type_desc && <span>{committee.type_desc}</span>}
                    {committee.is_demo && <span>נתוני הדגמה</span>}
                  </Link>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </QueryState>
    </main>
  );
}
