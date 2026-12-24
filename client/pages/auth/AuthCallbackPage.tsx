import message from "../MessagePage.module.css";
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { AfterSignIn } from "../../features/onboarding/AfterSignIn";
import { useAuth } from "../../lib/auth";
import { clearReturnPath, readReturnPath } from "../../lib/returnPath";

export default function AuthCallbackPage() {
  const { user, loading } = useAuth();
  const { search, hash, state } = useLocation();
  if (loading)
    return (
      <main className={`editorial ${message.message}`} role="status">
        משלים את ההתחברות…
      </main>
    );

  const params = [
    new URLSearchParams(search),
    new URLSearchParams(hash.slice(1)),
  ];
  const providerError = params.some((value) =>
    ["error", "error_code", "error_description"].some((key) => value.has(key)),
  );
  if (providerError) {
    return (
      <Navigate to="/auth/callback" replace state={{ callbackFailed: true }} />
    );
  }
  if (user && state?.callbackFailed !== true) return <ReturnAfterSignIn />;

  return (
    <main className={`editorial ${message.message}`}>
      <h1>לא ניתן להשלים את ההתחברות</h1>
      <p role="alert">
        אפשר לחזור להתחברות. אם קיבלת קישור לאימות מייל, ודאי שהוא עדיין בתוקף.
      </p>
      <Link to="/signin" replace>
        חזרה להתחברות
      </Link>
    </main>
  );
}

/**
 * Goes back to where Google sign-in started, and uses the path only once. A
 * person who hasn't finished onboarding goes there first (spec 15).
 */
function ReturnAfterSignIn() {
  const [path] = useState(readReturnPath);
  useEffect(clearReturnPath, []);
  return <AfterSignIn returnPath={path} />;
}
