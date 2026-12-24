import message from "./MessagePage.module.css";
import { Link } from "react-router";

/** Shown for any URL that doesn't match a route in client/App.tsx. */
export default function NotFoundPage() {
  return (
    <main className={`editorial ${message.message}`}>
      <h1>הדף לא נמצא</h1>
      <p>הכתובת שחיפשת לא קיימת.</p>
      <Link to="/">חזרה לדף הבית</Link>
    </main>
  );
}
