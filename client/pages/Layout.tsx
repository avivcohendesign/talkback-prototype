import { currentReturnPath } from "../lib/returnPath";
import { Suspense } from "react";
import { InterfaceIcon } from "../components/InterfaceIcon";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router";
import { Dialog, Spinner } from "../components";
import { LoadingPoster } from "./LoadingPoster";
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
          <BackButton />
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
        <LoadingPoster key={key} />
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
      {/* Design (Dec 30, "פלואו מעודכן"): no bottom tab bar. */}
      <footer className={styles.footer} data-print="hide">
        <p>טוקבק: להשמיע את קול הציבור בוועדות הכנסת.</p>
        <p>הסדנא לידע ציבורי</p>
      </footer>
    </div>
  );
}

/**
 * Design (Dec 30): an arrow back to the previous screen, on every screen but
 * the home screen. A screen opened directly (nothing before it in this tab)
 * goes back to the home screen.
 */
function BackButton() {
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  if (pathname === "/" || pathname === "") return null;
  return (
    <button
      type="button"
      className={styles.back}
      aria-label="חזרה למסך הקודם"
      onClick={() => {
        if (key !== "default" && window.history.length > 1) void navigate(-1);
        else void navigate("/");
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
        <path
          d="M4 12h16M13 5l7 7-7 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="square"
        />
      </svg>
    </button>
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
