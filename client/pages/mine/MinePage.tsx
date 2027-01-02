import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { Button, Card } from "../../components";
import { NotificationSettingsCard } from "../../features/notifications/NotificationSettingsCard";
import { MySituations } from "../../features/personalization/MySituations";
import { useSituations } from "../../features/personalization/useSituations";
import { PreferenceStrip } from "../../features/preferences/PreferenceStrip";
import { useAuth } from "../../lib/auth";
import { useSignOut } from "../../lib/useSignOut";
import {
  ActivitySummary,
  ActivityView,
} from "../../features/activity/ActivityView";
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

/**
 * Design (Dec 30, "פלואו מעודכן"): a blue banner with the photo, "שלום" and
 * the sign-out link, then two tabs: "הטוקבקים שלי" (the activity) and
 * "הגדרות" (the account, the topics and committees, what describes me).
 */
function MyArea({ email }: { email: string }) {
  const signOut = useSignOut();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [tab, setTab] = useState<"talkbacks" | "settings">(
    hash === "#settings" || hash === "#preferences" ? "settings" : "talkbacks",
  );
  return (
    <>
      {/* Design (Jan 2, "פלואו מעודכן11"): a low blue banner with the photo,
          "שלום" and the one-line summary. Signing out moved to the bottom of
          the settings tab. */}
      <header className={styles.hello}>
        <span className={styles.photo} aria-hidden="true">
          <InterfaceIcon name="person" />
        </span>
        <div className={styles.helloText}>
          <h1>שלום, אביב</h1>
          <ActivitySummary />
        </div>
      </header>
      <div className={styles.areaTabs} role="tablist" aria-label="האזור האישי">
        <button
          type="button"
          role="tab"
          id="mine-tab-talkbacks"
          aria-controls="mine-panel-talkbacks"
          aria-selected={tab === "talkbacks"}
          onClick={() => setTab("talkbacks")}
        >
          הטוקבקים שלי
        </button>
        <button
          type="button"
          role="tab"
          id="mine-tab-settings"
          aria-controls="mine-panel-settings"
          aria-selected={tab === "settings"}
          onClick={() => setTab("settings")}
        >
          הגדרות
        </button>
      </div>
      <div
        role="tabpanel"
        id="mine-panel-talkbacks"
        aria-labelledby="mine-tab-talkbacks"
        hidden={tab !== "talkbacks"}
        className={styles.areaPanel}
      >
        <div id="activity" tabIndex={-1} className={styles.column}>
          <ActivityView />
        </div>
      </div>
      <div
        role="tabpanel"
        id="mine-panel-settings"
        aria-labelledby="mine-tab-settings"
        hidden={tab !== "settings"}
        className={styles.areaPanel}
      >
        <section aria-labelledby="my-details" className={styles.account}>
          <h2 id="my-details">החשבון</h2>
          <p className={styles.row}>
            <span>מייל</span>
            <bdi>{email}</bdi>
          </p>
          <p className={styles.row}>
            <span>סיסמה</span>
            {/* Demo: the design's "שינוי". */}
            <button type="button" className={styles.rowAction}>
              שינוי
            </button>
          </p>
        </section>
        <div id="preferences" tabIndex={-1}>
          <PreferenceStrip />
        </div>
        <Personal />
        <button
          type="button"
          className={styles.signOutLink}
          disabled={signOut.pending}
          onClick={() => void signOut.run().then(() => navigate("/signin"))}
        >
          התנתקות
        </button>
        {signOut.failed && (
          <p role="alert">ההתנתקות לא הושלמה. אפשר לנסות שוב.</p>
        )}
      </div>
    </>
  );
}

/**
 * Design (Jan 2, "פלואו מעודכן11"): "התאמה אישית" is two rows with an arrow,
 * "מה מתאר אותי · 2 נבחרו" and "התראות · פעילות". Each opens its settings
 * under it.
 */
function Personal() {
  const { chosen } = useSituations();
  const [open, setOpen] = useState<"situations" | "notifications" | null>(null);
  const toggle = (name: "situations" | "notifications") =>
    setOpen(open === name ? null : name);
  return (
    <section aria-labelledby="my-settings" className={styles.account}>
      <h2 id="my-settings">התאמה אישית</h2>
      <button
        type="button"
        className={styles.row}
        aria-expanded={open === "situations"}
        onClick={() => toggle("situations")}
      >
        <span>מה מתאר אותי</span>
        <span className={styles.rowAction}>
          {chosen.length ? `${chosen.length} נבחרו` : "לבחירה"}
        </span>
      </button>
      {open === "situations" && (
        <div className={styles.rowPanel}>
          <MySituations />
        </div>
      )}
      <button
        type="button"
        className={styles.row}
        aria-expanded={open === "notifications"}
        onClick={() => toggle("notifications")}
      >
        <span>התראות</span>
        <span className={styles.rowAction}>פעילות</span>
      </button>
      {open === "notifications" && (
        <div className={styles.rowPanel}>
          <NotificationSettingsCard />
        </div>
      )}
    </section>
  );
}
