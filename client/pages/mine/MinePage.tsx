import { NotificationHistory } from "../../features/notifications/NotificationPanel";
import { Link } from "react-router";
import { Button, Card } from "../../components";
import {
  ActivitySummary,
  ActivityView,
} from "../../features/activity/ActivityView";
import { NotificationSettingsCard } from "../../features/notifications/NotificationSettingsCard";
import { PreferenceStrip } from "../../features/preferences/PreferenceStrip";
import { useAuth } from "../../lib/auth";
import { useSignOut } from "../../lib/useSignOut";
import styles from "./MinePage.module.css";

/**
 * The Personal Area (specs/13-personal-area.md): what the reader follows, the
 * sessions they can still influence, and their reports. Guests may open it too,
 * and get an invitation. Owners: Track A (preferences), Track C (activity).
 */
export default function MinePage() {
  const { user, loading } = useAuth();

  if (loading) return <main role="status">בודק את מצב ההתחברות…</main>;
  return (
    <main className={styles.page}>
      {/* The key keeps one account's unsaved choices away from the next. */}
      {user ? <MyArea key={user.id} email={user.email} /> : <Invitation />}
    </main>
  );
}

function Invitation() {
  return (
    <>
      <header>
        <h1>אזור אישי</h1>
      </header>
      <Card padding="lg" className={styles.invitation}>
        <p>
          התחברו כדי לעקוב אחרי הישיבות שהשתתפתם בהן, לראות מתי הקול שלכם נכנס
          לדו״ח לוועדה, ולשמור את הנושאים שלכם מכל מכשיר.
        </p>
        <Button
          nativeButton={false}
          render={<Link to="/signin" state={{ from: "/mine" }} />}
        >
          להתחברות
        </Button>
      </Card>
    </>
  );
}

function MyArea({ email }: { email: string }) {
  const signOut = useSignOut();
  return (
    <>
      <header>
        <h1>אזור אישי</h1>
        {signOut.failed && (
          <p role="alert">ההתנתקות לא הושלמה. אפשר לנסות שוב.</p>
        )}
        <ActivitySummary />
      </header>
      <section aria-labelledby="my-details" className={styles.details}>
        <h2 id="my-details">הפרטים שלי</h2>
        <dl>
          <div>
            <dt>שם משתמש:</dt>
            <dd>
              <bdi>aviv cohen</bdi>
            </dd>
          </div>
          <div>
            <dt>אימייל:</dt>
            <dd>
              <bdi>{email}</bdi>
            </dd>
          </div>
        </dl>
        <div className={styles.detailActions}>
          <Button variant="ghost" size="sm" type="button">
            שינוי סיסמה
          </Button>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            aria-label="עריכת פרטים"
          >
            עריכה
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={signOut.pending}
            onClick={() => void signOut.run()}
          >
            התנתקות
          </Button>
        </div>
      </section>
      <nav aria-label="קיצורי דרך באזור האישי" className={styles.shortcuts}>
        <a href="#preferences">העדפות</a>
        <a href="#activity">הפעילות שלי</a>
        <a href="#notification-settings">הגדרות התראות</a>
        <Link to="#notifications">כל ההתראות</Link>
      </nav>
      <div className={styles.dashboard}>
        <div className={styles.column}>
          <div id="preferences" tabIndex={-1}>
            <PreferenceStrip />
          </div>
          <NotificationSettingsCard />
          <NotificationHistory />
        </div>
        <div id="activity" tabIndex={-1} className={styles.column}>
          <ActivityView />
        </div>
      </div>
    </>
  );
}
