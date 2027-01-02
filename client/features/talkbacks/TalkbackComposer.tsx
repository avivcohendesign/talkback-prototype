import {
  MAX_TALKBACKS_PER_SESSION,
  TALKBACK_MAX_LENGTH,
} from "@shared/participation";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
} from "react";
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
import { cx } from "../../lib/cx";
import { formatSessionDate } from "../../lib/dates";
import { useSituations } from "../personalization/useSituations";
import { failureText } from "./errors";
import { useCreateTalkback, useMyParticipation } from "./hooks";
import { clearPoint, readPoint } from "./pendingPoint";
import { openingFor, useSuggestion, withOpening } from "./suggestion";
import styles from "./TalkbackPanel.module.css";

function leftText(left: number): string {
  return left === 1
    ? "נשאר לך טוקבק אחד לישיבה הזו."
    : `נשארו לך ${left} הצעות לישיבה הזו.`;
}

/**
 * The motion layer (client/public/motion) keeps the form in a closed sheet that
 * a click opens, and then moves the focus to the field. It sets the sheet up one
 * frame after the form appears. Without that layer there is nothing to open.
 */
function openSheet(field: HTMLElement) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      field.closest<HTMLElement>('[data-tb-sheet="closed"]')?.click(),
    ),
  );
}

/**
 * The writing area above the list: the form, or the reason there isn't one. It
 * also explains, for all the cards, why voting isn't available. The order of
 * the states is the table in specs/10-session-suggestions.md, and the texts are
 * in specs/11-session-voting.md.
 *
 * The draft lives here and not in the form's own component, so it survives
 * when the form is briefly replaced by another state.
 */
export function TalkbackComposer({
  sessionId,
  onSubmit,
  onPosted,
}: {
  sessionId: number;
  onSubmit: () => void;
  /** `wasLast`: this used up the session's limit, so the form is gone. */
  onPosted: (wasLast: boolean, body: string) => void;
}) {
  const { writing, form } = useSuggestion();
  const mine = useMyParticipation(sessionId);
  const create = useCreateTalkback();
  const { chosen } = useSituations();
  // A point that was tapped before signing in. TalkbackPanel mounts this again
  // when someone signs in, so it is read then.
  const [pending] = useState(() => readPoint(sessionId));
  const waiting = pending?.point ? openingFor(pending.point) : null;
  const [body, setBody] = useState(waiting ?? "");
  /** What the last tap on a point put in the field. */
  const [opening, setOpening] = useState(waiting);
  /** Counts the moves to the form. Each of them takes the focus once. */
  const [moves, setMoves] = useState(pending ? 1 : 0);
  const moved = useRef(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  // Blocks a second submit before React has drawn the loading button.
  const sending = useRef(false);

  useImperativeHandle(form, () => ({
    start(point) {
      // Not while sending: the field is about to be cleared.
      if (point !== null && !sending.current) {
        const next = openingFor(point);
        setBody(withOpening(body, next, opening));
        setOpening(next);
        // An error about the old text, as when typing.
        if (create.isError) create.reset();
      }
      setMoves(moves + 1);
    },
  }));

  // After the field was drawn with its new text. After signing in, the field
  // appears only once everything was loaded.
  useEffect(() => {
    const field = textarea.current;
    if (!field || moves === moved.current) return;
    moved.current = moves;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    openSheet(field);
  }, [moves, writing.state]);

  // The point has reached the form, or suggestions were closed meanwhile.
  const isDecided =
    writing.state !== "loading" && writing.state !== "signed-out";
  useEffect(() => {
    if (isDecided) clearPoint(sessionId);
  }, [isDecided, sessionId]);

  if (writing.state === "cancelled")
    return <p>הישיבה בוטלה, ולכן אי אפשר לשלוח הצעות או להצביע.</p>;
  if (writing.state === "locked")
    return (
      <p>
        הדו״ח לוועדה כבר נחתם, ולכן אי אפשר לשלוח הצעות חדשות, למחוק או להצביע.
      </p>
    );
  if (writing.state === "closed")
    return (
      <p>
        ההשתתפות נסגרת שעתיים לפני הישיבה, ולכן אי אפשר עוד לשלוח הצעות, למחוק
        או להצביע.
      </p>
    );
  if (writing.state === "switched-off")
    return <p>שליחת הצעות והצבעה ייפתחו בקרוב.</p>;
  if (writing.state === "signed-out")
    return (
      <p>
        <Link to="/signin" state={{ from: `/sessions/${sessionId}` }}>
          כדי לכתוב טוקבק או להצביע יש להתחבר
        </Link>
      </p>
    );
  if (writing.state === "full")
    return (
      <p>
        כתבת {MAX_TALKBACKS_PER_SESSION} טוקבקים לישיבה הזו, וזה המקסימום.
        אפשר למחוק אחד מהם כדי לכתוב אחר.
      </p>
    );
  if (writing.state === "loading") {
    if (writing.what === "sign-in")
      return <Spinner label="בודק את מצב ההתחברות" />;
    // The cards have no voting area then, and this says why and lets the user
    // try again. The draft is kept.
    if (writing.what === "mine")
      return (
        <QueryState query={mine} what="הטוקבקים וההצבעות שלך">
          {() => null}
        </QueryState>
      );
    // The header and the list below show their own loading or error state.
    return null;
  }
  const { left, closesAt } = writing;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    onSubmit();
    create.mutate(
      { session_id: sessionId, body },
      {
        onSuccess: () => {
          const posted = body.trim();
          setBody("");
          setOpening(null);
          onPosted(left === 1, posted);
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
          label="על מה כדאי שהוועדה תדבר?"
          description="נקודה אחת, קצרה וברורה. היא תופיע בלי השם שלך, ואי אפשר לערוך אותה אחרי הפרסום."
          error={bodyError}
        >
          <Textarea
            ref={textarea}
            className={styles.draft}
            placeholder="למשל: שהוועדה תבדוק כמה זה יעלה, ומי ישלם…"
            value={body}
            readOnly={create.isPending}
            onChange={(event) => {
              setBody(event.target.value);
              if (create.isError) create.reset();
            }}
          />
          {opening ? (
            <p className={styles.meta}>
              אפשר לשנות את הפתיחה, ולהוסיף מה קורה היום או מה חסר.
            </p>
          ) : null}
        </Field>
        <p
          className={cx(
            styles.counter,
            length > TALKBACK_MAX_LENGTH && styles.tooLong,
          )}
        >
          <span>
            אפשר עד {MAX_TALKBACKS_PER_SESSION} טוקבקים לישיבה · נשארו {left}
          </span>
          <span dir="ltr">
            {length.toLocaleString("he")}/
            {TALKBACK_MAX_LENGTH.toLocaleString("he")}
          </span>
        </p>
        <p className={styles.meta} hidden>
          אפשר לשלוח הצעות ולהצביע עד שעתיים לפני הישיבה:{" "}
          {formatSessionDate(closesAt.toISOString())}. {leftText(left)}
        </p>
        {/* A point of their group can hint at what they chose. */}
        {chosen.length ? (
          <p className={styles.meta}>
            מה שבחרת במכשיר לא מצורף להצעה. אבל ההצעה מתפרסמת, וגם הניסוח שלה
            יכול ללמד עליך.
          </p>
        ) : null}
        <Button type="submit" loading={create.isPending} focusableWhenDisabled>
          פרסום הטוקבק
        </Button>
        {/* Design: closes the sheet (client/public/motion). */}
        <button type="button" className={styles.cancel} data-tb-cancel="">
          ביטול
        </button>
        {create.isError && !bodyError ? (
          <p role="alert">
            {failureText(
              create.error,
              "לא הצלחנו לפרסם את הטוקבק. אפשר לנסות שוב.",
            )}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
