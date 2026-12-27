import { currentReturnPath } from "../lib/returnPath";
import { Suspense } from "react";
import { InterfaceIcon } from "../components/InterfaceIcon";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Dialog, Spinner } from "../components";
import { PosterBubbles } from "./PosterBubbles";
import { NotificationBell } from "../features/notifications/NotificationBell";
import { InstalledPushOffer } from "../features/onboarding/InstalledPushOffer";
import { OnboardingRedirect } from "../features/onboarding/OnboardingRedirect";
import { useAuth } from "../lib/auth";
import { APP_NAME, SHOW_DEMOS } from "../lib/config";
import { useSignOut } from "../lib/useSignOut";
import styles from "./Layout.module.css";

export function Layout() {
  const { key } = useLocation();

  return (
    <div className={`editorial ${styles.shell}`}>
      <a className={styles.skip} href="#content">
        דילוג לתוכן
      </a>
      {/* Both draw nothing by themselves (spec 15): the first sends a person
      who hasn't finished onboarding to it, once per tab, and the second
      offers push inside the installed app. */}
      <OnboardingRedirect />
      <InstalledPushOffer />
      <header className={styles.header} data-print="hide">
        <div className={styles.brand}>
          <NavLink
            to="/mine/talkbacks"
            className={`${styles.profile} ${styles.mytalkbacks}`}
            aria-label="הטוקבקים שלי"
          >
            <InterfaceIcon name="talkbacks" />
          </NavLink>
          <Dialog
            title={APP_NAME}
            className={styles.drawer}
            key={key}
            trigger={
              <button
                type="button"
                className={styles.trigger}
                aria-label="פתיחת תפריט"
              >
                <InterfaceIcon name="menu" />
              </button>
            }
          >
            <Dialog.Close className={styles.close} aria-label="סגירת תפריט">
              <InterfaceIcon name="close" />
            </Dialog.Close>
            <Navigation />
          </Dialog>
          <Link to="/" className={styles.logo}>
            {APP_NAME}
          </Link>
          <div className={styles.actions}>
            <NavLink
              to="/mine"
              end
              className={styles.profile}
              aria-label="אזור אישי"
            >
              <InterfaceIcon name="person" />
            </NavLink>
            <NotificationBell />
          </div>
        </div>
        <div className={styles.desktop}>
          <Navigation />
        </div>
      </header>
      <div id="content" tabIndex={-1} className={styles.content}>
        <PosterBubbles key={key} />
        <Suspense
          fallback={
            <main>
              <Spinner label="טוען" />
            </main>
          }
        >
          <Outlet />
        </Suspense>
      </div>
      <TabBar />
      <footer className={styles.footer} data-print="hide">
        <p>טוקבק: להשמיע את קול הציבור בוועדות הכנסת.</p>
        <p>הסדנא לידע ציבורי</p>
      </footer>
    </div>
  );
}

function Navigation() {
  return (
    <nav className={styles.nav} aria-label="ניווט ראשי">
      <NavLink to="/" end>
        <InterfaceIcon name="calendar" />
        השבוע בכנסת
      </NavLink>
      <NavLink to="/committees">
        <InterfaceIcon name="house" />
        ועדות
      </NavLink>
      <NavLink to="/mine">
        <InterfaceIcon name="person" />
        אזור אישי
      </NavLink>
      {SHOW_DEMOS && <NavLink to="/demos">הדגמות</NavLink>}
      <div className={styles.account}>
        <AuthAction />
      </div>
    </nav>
  );
}

/** The bottom tab bar on phones. Hidden where the side rail shows. */
function TabBar() {
  return (
    <nav className={styles.tabBar} aria-label="ניווט תחתון" data-print="hide">
      <NavLink to="/" end>
        <InterfaceIcon name="calendar" />
        השבוע בכנסת
      </NavLink>
      <NavLink to="/committees">
        <InterfaceIcon name="house" />
        ועדות
      </NavLink>
    </nav>
  );
}

/** כניסה, or יציאה when someone is logged in. */
function AuthAction() {
  const { user, loading } = useAuth();
  const from = currentReturnPath(useLocation());
  const { run, pending, failed } = useSignOut();

  if (loading) return null;
  if (!user)
    return (
      <Link to="/signin" state={{ from }}>
        כניסה
      </Link>
    );

  return (
    <>
      <bdi>{user.email}</bdi>
      <button
        type="button"
        className={styles.linkButton}
        disabled={pending}
        onClick={() => void run()}
      >
        <InterfaceIcon name="exit" />
        יציאה
      </button>
      {failed && <span role="alert">ההתנתקות לא הושלמה. אפשר לנסות שוב.</span>}
    </>
  );
}
