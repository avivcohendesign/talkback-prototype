import { Component, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import message from "./MessagePage.module.css";

/**
 * Design (Jan 2, "עמודי שגיאה"): a blue speech bubble, the title in Levit, a
 * line, and a navy button. Used for "אין חיבור" and "משהו השתבש"; the 404 page
 * draws the same thing itself.
 */
function SystemMessage({
  bubble,
  title,
  children,
  action,
  link,
}: {
  bubble: ReactNode;
  title: string;
  children: ReactNode;
  action: { label: string; onClick: () => void };
  link?: ReactNode;
}) {
  return (
    <main className={`editorial ${message.message} ${message.notFound}`}>
      <div className={message.bubble} aria-hidden="true">
        {bubble}
      </div>
      <h1>{title}</h1>
      <p>{children}</p>
      <button type="button" className={message.action} onClick={action.onClick}>
        {action.label}
      </button>
      {link}
    </main>
  );
}

const WIFI_OFF = (
  <svg viewBox="0 0 24 24" width="62" height="62" fill="none">
    <path d="M2 8.6a15 15 0 0 1 20 0" stroke="#F2F0E8" strokeWidth="2.6" />
    <path d="M5.4 12.3a10 10 0 0 1 13.2 0" stroke="#F2F0E8" strokeWidth="2.6" />
    <path d="M8.9 16a5 5 0 0 1 6.2 0" stroke="#F2F0E8" strokeWidth="2.6" />
    <rect x="10.6" y="18.6" width="2.8" height="2.8" fill="#F2F0E8" />
    <path d="M3.5 3.5l17 17" stroke="#3766E6" strokeWidth="5.4" />
    <path d="M3.5 3.5l17 17" stroke="#FD5C57" strokeWidth="2.6" />
  </svg>
);

/**
 * Design (Jan 2, "אין חיבור לאינטרנט"): covers the page while the browser is
 * offline, and goes away by itself when the connection comes back.
 */
export function OfflineNotice() {
  const [offline, setOffline] = useState(
    () => typeof navigator !== "undefined" && navigator.onLine === false,
  );
  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  if (!offline) return null;
  return (
    <div className={message.cover} role="alert">
      <SystemMessage
        bubble={WIFI_OFF}
        title="אין חיבור"
        action={{
          label: "לנסות שוב",
          onClick: () => {
            if (navigator.onLine) setOffline(false);
          },
        }}
      >
        נראה שהחיבור לאינטרנט נקטע. ברגע שהוא יחזור, אפשר להמשיך בדיוק מאיפה
        שעצרת.
      </SystemMessage>
    </div>
  );
}

/** Design (Jan 2, "שגיאה כללית"). */
export function GeneralError({ onRetry }: { onRetry: () => void }) {
  return (
    <SystemMessage
      bubble="?!"
      title="משהו השתבש"
      action={{ label: "לנסות שוב", onClick: onRetry }}
      link={
        <Link to="/" className={message.secondary}>
          לישיבות השבוע
        </Link>
      }
    >
      לא הצלחנו לטעון את העמוד. זה קורה לפעמים כשהחיבור לאינטרנט חלש.
    </SystemMessage>
  );
}

/** A screen that breaks shows "משהו השתבש" instead of a blank page. */
export class PageErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { failed: boolean; key: string }
> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(
    props: { resetKey: string },
    state: { failed: boolean; key: string },
  ) {
    return props.resetKey !== state.key
      ? { failed: false, key: props.resetKey }
      : null;
  }
  render() {
    if (this.state.failed)
      return <GeneralError onRetry={() => this.setState({ failed: false })} />;
    return this.props.children;
  }
}
