import {
  MAX_TALKBACKS_PER_SESSION,
  reportLockAt,
  TALKBACK_MAX_LENGTH,
} from "@shared/participation";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import {
  Button,
  Card,
  Field,
  QueryState,
  Spinner,
  Textarea,
} from "../../components";
import { ApiRequestError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { cx } from "../../lib/cx";
import { formatSessionDate } from "../../lib/dates";
import { useSession } from "../sessions/hooks";
import { failureText } from "./errors";
import { isSessionOpen } from "./isSessionOpen";
import {
  useCreateTalkback,
  useMyParticipation,
  useSessionTalkbacks,
} from "./hooks";
import styles from "./TalkbackPanel.module.css";

function leftText(left: number): string {
  return left === 1
    ? "נשארה לך הצעה אחת לישיבה הזו."
    : `נשארו לך ${left} הצעות לישיבה הזו.`;
}

/**
 * The writing area above the list: the form, or the reason there isn't one. It
 * also explains, for all the cards, why voting isn't available. The order of
 * the checks is the table in specs/10-session-suggestions.md, and the texts are
 * in specs/11-session-voting.md.
 *
 * The draft lives here and not in the form's own component, so it survives
 * when the form is briefly replaced by another state.
 */
export function TalkbackComposer({
  sessionId,
  now,
  onSubmit,
  onPosted,
}: {
  sessionId: number;
  /** The section's clock: the form closes 2 hours before the session. */
  now: Date;
  onSubmit: () => void;
  /** `wasLast`: this used up the session's limit, so the form is gone. */
  onPosted: (wasLast: boolean) => void;
}) {
  const session = useSession(sessionId);
  const list = useSessionTalkbacks(sessionId);
  const mine = useMyParticipation(sessionId);
  const { user, loading } = useAuth();
  const create = useCreateTalkback();
  const [body, setBody] = useState("");
  const textarea = useRef<HTMLTextAreaElement>(null);
  // Blocks a second submit before React has drawn the loading button.
  const sending = useRef(false);

  if (!session.data) return null;
  if (session.data.is_cancelled)
    return <p>הישיבה בוטלה, ולכן אי אפשר לשלוח הצעות או להצביע.</p>;
  if (session.data.report_status === "locked")
    return (
      <p>
        הדו״ח לוועדה כבר נחתם, ולכן אי אפשר לשלוח הצעות חדשות, למחוק או להצביע.
      </p>
    );
  if (!isSessionOpen(session.data, now))
    return (
      <p>
        ההשתתפות נסגרת שעתיים לפני הישיבה, ולכן אי אפשר עוד לשלוח הצעות, למחוק
        או להצביע.
      </p>
    );
  // The list brings the posting switch. Until it loads, the list below shows
  // its own loading or error state.
  if (!list.data) return null;
  if (!list.data.posting_enabled)
    return <p>שליחת הצעות והצבעה ייפתחו בקרוב.</p>;
  if (loading) return <Spinner label="בודק את מצב ההתחברות" />;
  if (!user)
    return (
      <p>
        <Link to="/signin" state={{ from: `/sessions/${sessionId}` }}>
          כדי לשלוח הצעה או להצביע יש להתחבר
        </Link>
      </p>
    );
  // Also after a failed refresh: the cards have no voting area then, and this
  // says why and lets the user try again. The draft is kept.
  if (!mine.data || mine.isError)
    return (
      <QueryState query={mine} what="ההצעות וההצבעות שלך">
        {() => null}
      </QueryState>
    );
  const left = MAX_TALKBACKS_PER_SESSION - mine.data.talkback_ids.length;
  if (left <= 0)
    return (
      <p>
        שלחת {MAX_TALKBACKS_PER_SESSION} הצעות לישיבה הזו, וזה המקסימום. אפשר
        למחוק הצעה כדי לכתוב אחרת.
      </p>
    );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    onSubmit();
    create.mutate(
      { session_id: sessionId, body },
      {
        onSuccess: () => {
          setBody("");
          onPosted(left === 1);
        },
        onError: (error) => {
          if (error instanceof ApiRequestError && error.fields?.body)
            textarea.current?.focus();
        },
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  }

  const bodyError =
    create.error instanceof ApiRequestError
      ? create.error.fields?.body
      : undefined;
  // What the server counts: it trims the text first.
  const length = body.trim().length;

  return (
    <Card className={styles.composer}>
      <form onSubmit={submit}>
        <Field
          label="מה חשוב לך שהוועדה תדון בו?"
          description="נקודה או שאלה אחת שקשורה לסדר היום, 10 עד 1,000 תווים. ההצעה תפורסם בלי שם, ואי אפשר לערוך אותה אחרי הפרסום."
          error={bodyError}
        >
          <Textarea
            ref={textarea}
            className={styles.draft}
            placeholder="כתוב כאן..."
            value={body}
            readOnly={create.isPending}
            onChange={(event) => {
              setBody(event.target.value);
              if (create.isError) create.reset();
            }}
          />
        </Field>
        <p
          className={cx(
            styles.counter,
            length > TALKBACK_MAX_LENGTH && styles.tooLong,
          )}
        >
          {length.toLocaleString("he")} מתוך{" "}
          {TALKBACK_MAX_LENGTH.toLocaleString("he")} תווים
        </p>
        <p className={styles.meta}>
          אפשר לשלוח הצעות ולהצביע עד שעתיים לפני הישיבה:{" "}
          {formatSessionDate(
            reportLockAt(session.data.starts_at).toISOString(),
          )}
          . {leftText(left)}
        </p>
        <Button type="submit" loading={create.isPending} focusableWhenDisabled>
          פרסום ההצעה
        </Button>
        {create.isError && !bodyError ? (
          <p role="alert">
            {failureText(
              create.error,
              "לא הצלחנו לפרסם את ההצעה. אפשר לנסות שוב.",
            )}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
