import { currentReturnPath } from "../lib/returnPath";
import { Suspense, useEffect } from "react";
import { InterfaceIcon } from "../components/InterfaceIcon";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
} from "react-router";
import { Dialog, Spinner } from "../components";
import { LoadingPoster } from "./LoadingPoster";
import { OfflineNotice, PageErrorBoundary } from "./SystemMessage";
import { NotificationBell } from "../features/notifications/NotificationBell";
import { InstalledPushOffer } from "../features/onboarding/InstalledPushOffer";
import { OnboardingRedirect } from "../features/onboarding/OnboardingRedirect";
import { useAuth } from "../lib/auth";
import { APP_NAME, SHOW_DEMOS } from "../lib/config";
import { useSignOut } from "../lib/useSignOut";
import styles from "./Layout.module.css";

export function Layout() {
  const { key, pathname } = useLocation();
  const navigationType = useNavigationType();
  // A new screen opens at its top; going back keeps where you were.
  useEffect(() => {
    if (navigationType !== "POP") window.scrollTo(0, 0);
  }, [pathname, navigationType]);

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
          <CommitteesLink />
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
        <BackButton />
        <LoadingPoster key={key} />
        <Suspense
          fallback={
            <main>
              <Spinner label="טוען" />
            </main>
          }
        >
          <PageErrorBoundary resetKey={key}>
            <Outlet />
          </PageErrorBoundary>
        </Suspense>
        <OfflineNotice />
      </div>
      {/* Design (Dec 30, "פלואו מעודכן"): no bottom tab bar. */}
      <footer className={styles.footer} data-print="hide">
        <p>טוקבק: להשמיע את קול הציבור בוועדות הכנסת.</p>
        <p>הסדנא לידע ציבורי</p>
      </footer>
    </div>
  );
}

/** Screens where the person isn't inside the app yet. */
const OUTSIDE = /^\/(signin|onboarding|auth)(\/|$)/;

/**
 * Design (Jan 2, "פלואו מעודכן"): a building at the start of the header (the
 * right side) leads to all the committees, on every screen inside the app.
 */
function CommitteesLink() {
  const { pathname } = useLocation();
  if (OUTSIDE.test(pathname)) return <span className={styles.startSlot} />;
  return (
    <NavLink
      to="/committees"
      end
      className={styles.committees}
      aria-label="כל הוועדות"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
        <path d="M12 1.2 23 7.4v2.2H1V7.4Z" fill="currentColor" />
        <path
          d="M2.6 11h3.2v8H2.6zm5 0h3.2v8H7.6zm5.6 0h3.2v8h-3.2zm5 0h3.2v8h-3.2zM1 20.4h22V23H1z"
          fill="currentColor"
        />
      </svg>
    </NavLink>
  );
}

/**
 * Design (Jan 2): an arrow back to the previous screen at the top of the page,
 * under the header, on every screen but the home screen: cream on the blue
 * banners, navy on a white top. A screen opened directly (nothing before it in
 * this tab) goes back to the home screen.
 */
function BackButton() {
  const navigate = useNavigate();
  const { pathname, key } = useLocation();
  // Figma (Jan 2): the personal area has no back arrow; it is one tap away
  // in the header.
  if (
    pathname === "/" ||
    pathname === "" ||
    OUTSIDE.test(pathname) ||
    pathname.startsWith("/mine")
  )
    return null;
  const onBanner = /^\/sessions\/\d+\/?$/.test(pathname);
  return (
    <button
      type="button"
      className={styles.back}
      data-on={onBanner ? "banner" : "white"}
      aria-label="חזרה למסך הקודם"
      onClick={() => {
        if (key !== "default" && window.history.length > 1) void navigate(-1);
        else void navigate("/");
      }}
    >
      <svg aria-hidden="true" viewBox="0 0 190 155" width="20" height="16">
        <path
          d="M190 79.737 107.903 0l.309 49.294L.137 33.491 0 103.719l113.108-5.945-17.217 56.868z"
          fill="currentColor"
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
