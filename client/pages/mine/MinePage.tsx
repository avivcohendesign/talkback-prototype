import { Link } from "react-router";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { Button, Card } from "../../components";
import { MySituations } from "../../features/personalization/MySituations";
import { PreferenceStrip } from "../../features/preferences/PreferenceStrip";
import { useAuth } from "../../lib/auth";
import { useSignOut } from "../../lib/useSignOut";
import { useActivity } from "../../features/activity/hooks";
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
      {user ? (
        <MyArea key={user.id} email={user.email} />
      ) : (
        <>
          <Invitation />
          <section aria-labelledby="my-settings" className={styles.settings}>
            <h2 id="my-settings">הגדרות</h2>
            <MySituations />
          </section>
        </>
      )}
    </main>
  );
}

export function Invitation({ from = "/mine" }: { from?: string }) {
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
          render={<Link to="/signin" state={{ from }} />}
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
      </header>
      <section aria-labelledby="my-details" className={styles.profile}>
        <span className={styles.avatar} aria-hidden="true">
          <InterfaceIcon name="person" />
        </span>
        <div className={styles.identity}>
          <h2 id="my-details">החשבון שלי</h2>
          <p>
            <bdi>{email}</bdi>
          </p>
        </div>
      </section>
      <Link to="/mine/talkbacks" className={styles.tile}>
        <InterfaceIcon name="talkbacks" />
        <span>הטוקבקים שלי</span>
      </Link>
      <VoicePoster />
      <nav aria-label="קיצורי דרך באזור האישי" className={styles.shortcuts}>
        <a href="#preferences">העדפות</a>
      </nav>
      <div className={styles.dashboard}>
        <div className={styles.column}>
          <div id="preferences" tabIndex={-1}>
            <PreferenceStrip />
          </div>
        </div>
      </div>
      <section aria-labelledby="my-settings" className={styles.settings}>
        <h2 id="my-settings">הגדרות</h2>
        <MySituations />
        <Button
          variant="ghost"
          className={styles.signOut}
          loading={signOut.pending}
          onClick={() => void signOut.run()}
        >
          התנתקות
        </Button>
      </section>
    </>
  );
}

/** Design: "your voice" in big numbers, like a card to photograph and
 *  share. From the personal activity; nothing until it has loaded. */
function VoicePoster() {
  const first = useActivity().data?.pages[0];
  if (!first) return null;
  const open = first.open_sessions.length;
  const stats = [
    { value: first.summary.locked_count + open, label: "ישיבות שהשתתפת בהן" },
    { value: first.summary.in_top5_count, label: "פעמים ב-5 המובילות" },
    { value: open, label: "ישיבות פתוחות עכשיו" },
  ];
  return (
    <section aria-labelledby="my-voice" className={styles.voice}>
      <h2 id="my-voice">הקול שלך</h2>
      <dl>
        {stats.map(({ value, label }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString("he")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
