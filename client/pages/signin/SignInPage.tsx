import message from "../MessagePage.module.css";
import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { Button, Card, Field, Input, Separator } from "../../components";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { AfterSignIn } from "../../features/onboarding/AfterSignIn";
import { useAuth } from "../../lib/auth";
import { authErrorMessage, useAuthSettings } from "../../lib/authSettings";
import { APP_NAME, SUPABASE_ENABLED } from "../../lib/config";
import { safeReturnPath, saveReturnPath } from "../../lib/returnPath";
import styles from "./SignInPage.module.css";

// A mobile keyboard can shrink the visual viewport without resizing the page.
function keepFocusedFieldVisible(form: HTMLFormElement | null) {
  const viewport = window.visualViewport;
  if (!form || !viewport) return;
  const reveal = () => {
    const field = document.activeElement;
    if (
      viewport.scale !== 1 ||
      !(field instanceof HTMLInputElement) ||
      !form.contains(field)
    )
      return;
    const { top, bottom } = field.getBoundingClientRect();
    if (
      top < viewport.offsetTop ||
      bottom > viewport.offsetTop + viewport.height
    ) {
      field.scrollIntoView({ block: "center", behavior: "instant" });
    }
  };
  viewport.addEventListener("resize", reveal);
  return () => viewport.removeEventListener("resize", reveal);
}

export default function SignInPage() {
  const {
    user,
    loading,
    signInWithPassword,
    signUpWithPassword,
    signInWithGoogle,
  } = useAuth();
  const settings = useAuthSettings();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!SUPABASE_ENABLED) {
    return (
      <main className={`editorial ${styles.page}`}>
        <p>החיבור ל־Supabase עדיין אינו מוגדר.</p>
      </main>
    );
  }

  if (loading)
    return (
      <main className={`editorial ${message.message}`} role="status">
        בודק את מצב ההתחברות…
      </main>
    );
  const returnPath = safeReturnPath(
    (location.state as { from?: unknown } | null)?.from,
  );
  // To onboarding first, for a person who hasn't finished it (spec 15).
  if (user) return <AfterSignIn returnPath={returnPath} />;

  async function run(action: () => Promise<void>) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await action();
    } catch (caught) {
      setError(authErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const emailEnabled = settings.data?.external.email !== false;
  const canSignUp = emailEnabled && settings.data?.disable_signup !== true;
  const googleEnabled = settings.data?.external.google;
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !emailEnabled || (signup && !canSignUp)) return;
    void run(async () => {
      if (signup) {
        const needsConfirmation = await signUpWithPassword(
          email.trim(),
          password,
        );
        if (needsConfirmation) {
          setNotice(
            "אם נשלח אליך קישור לאימות כתובת המייל, יש לפתוח אותו כדי להשלים את ההרשמה. אם כבר יש לך חשבון, אפשר להתחבר.",
          );
        }
      } else {
        await signInWithPassword(email.trim(), password);
      }
    });
  }

  function switchMode() {
    setSignup(!signup);
    setPassword("");
    setError(null);
    setNotice(null);
  }

  return (
    <main className={`editorial ${styles.page}`}>
      {/* Design (Jan 2): the app's top bar sits above sign-in too. */}
      <header className={styles.appBar}>
        <span className={styles.appBarIcons} aria-hidden="true">
          <InterfaceIcon name="person" />
          <InterfaceIcon name="bell" />
        </span>
        <Link to="/" className={styles.appBarLogo}>
          {APP_NAME}
        </Link>
      </header>
      <div className={styles.spread}>
        <h1 className={styles.title}>
          {signup ? "הרשמה לטוקבק" : "התחברות לטוקבק"}
        </h1>
        <Card className={styles.form} padding="lg">
          <Button
            variant="secondary"
            className={styles.fullWidth}
            disabled={busy || googleEnabled === false || settings.isPending}
            onClick={() => {
              saveReturnPath(returnPath);
              void run(signInWithGoogle);
            }}
          >
            {signup ? "המשך עם Google" : "התחברות עם Google"}
          </Button>
          {googleEnabled === false && (
            <p>התחברות עם Google עדיין אינה מופעלת.</p>
          )}
          <div className={styles.divider}>
            <Separator />
            <span>או במייל</span>
            <Separator />
          </div>

          {emailEnabled ? (
            <form ref={keepFocusedFieldVisible} onSubmit={handleSubmit}>
              <Field className={styles.field} label="כתובת מייל">
                <Input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </Field>
              <Field
                className={styles.field}
                label="סיסמה"
                description={signup ? "לפחות 6 תווים" : undefined}
              >
                <Input
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                  required
                  minLength={signup ? 6 : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </Field>
              <div className={styles.actions}>
                <Button
                  type="submit"
                  loading={busy}
                  disabled={signup && !canSignUp}
                >
                  {signup ? "יצירת חשבון" : "התחברות"}
                </Button>
                <div className={styles.links}>
                  {/* Demo: the design's "שכחתי סיסמה". */}
                  {!signup && (
                    <button type="button" className={styles.textLink}>
                      שכחתי סיסמה
                    </button>
                  )}
                  {(canSignUp || signup) && (
                    <button
                      type="button"
                      className={styles.textLink}
                      disabled={busy}
                      onClick={switchMode}
                    >
                      {signup ? "כבר יש לך חשבון? להתחברות" : "פתיחת חשבון"}
                    </button>
                  )}
                </div>
              </div>
              {!canSignUp && <p>הרשמה לחשבונות חדשים אינה זמינה כרגע.</p>}
            </form>
          ) : (
            <p>התחברות במייל אינה זמינה כרגע.</p>
          )}
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className={styles.notice}>
              {notice}
            </p>
          )}
        </Card>
      </div>
    </main>
  );
}
