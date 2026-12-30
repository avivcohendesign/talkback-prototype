import {
  ActivitySummary,
  ActivityView,
} from "../../features/activity/ActivityView";
import { useAuth } from "../../lib/auth";
import { Invitation } from "./MinePage";
import styles from "./MinePage.module.css";

/**
 * Design: the talkbacks a person wrote, on a screen of their own, reached from
 * the speech-bubble icon in the top bar. It shows the same activity list as
 * the personal area (specs/13-personal-area.md).
 */
export default function MyTalkbacksPage() {
  const { user, loading } = useAuth();

  if (loading) return <main role="status">בודק את מצב ההתחברות…</main>;
  if (!user)
    return (
      <main className={styles.page}>
        <Invitation from="/mine/talkbacks" />
      </main>
    );
  return (
    <main className={`${styles.page} ${styles.talkbacks}`}>
      <header>
        <h1>הטוקבקים שלי</h1>
        <ActivitySummary />
      </header>
      <div id="activity" tabIndex={-1} className={styles.column}>
        <ActivityView />
      </div>
    </main>
  );
}
