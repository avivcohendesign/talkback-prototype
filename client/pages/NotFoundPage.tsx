import message from "./MessagePage.module.css";
import { Link } from "react-router";

/**
 * Shown for any URL that doesn't match a route in client/App.tsx.
 *
 * Design (Jan 2, "עמודי שגיאה"): a blue speech bubble with "404", the title
 * in Levit, one line, and a blue button back to this week's sessions.
 */
export default function NotFoundPage() {
  return (
    <main className={`editorial ${message.message} ${message.notFound}`}>
      <p className={message.bubble} aria-hidden="true">
        404
      </p>
      <h1>העמוד לא נמצא</h1>
      <p>אולי הקישור ישן, או שהישיבה כבר לא מופיעה באתר הכנסת.</p>
      <Link to="/">לישיבות השבוע</Link>
    </main>
  );
}
