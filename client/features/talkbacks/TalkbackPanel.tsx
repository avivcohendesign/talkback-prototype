import { rankTop5 } from "@shared/participation";
import { EmptyPoster } from "../../pages/EmptyPoster";
import type { Talkback } from "@shared/schemas/talkbacks";
import type { VoteValue } from "@shared/schemas/votes";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { AlertDialog, Button, Card, QueryState } from "../../components";
import { useAuth } from "../../lib/auth";
import {
  usePushPrompt,
  type PromptReason,
} from "../notifications/usePushPrompt";
import { useSession } from "../sessions/hooks";
import { failureText } from "./errors";
import { isSessionOpen } from "./isSessionOpen";
import { useSuggestion } from "./suggestion";
import { TalkbackComposer } from "./TalkbackComposer";
import { PublishedPoster } from "./PublishedPoster";
import { TalkbackVotes, type VotingState } from "./TalkbackVotes";
import {
  useDeleteTalkback,
  useMyParticipation,
  useSessionTalkbacks,
} from "./hooks";
import styles from "./TalkbackPanel.module.css";

/*
 * SLOT on SessionDetailPage, owned by Track C: the session's suggestions, the
 * votes on them and the form to add one. Tracks A and B never edit this file.
 *
 * The UI says הצעה, the code says talkback (specs/10-session-suggestions.md and
 * specs/11-session-voting.md). Authors are anonymous (D-12): every author is
 * "אזרח/ית".
 *
 * What is in the report right now is marked as specs/12-committee-report.md says.
 */

type Order = "interest" | "new" | "top";

const ORDERS: { value: Order; label: string }[] = [
  { value: "interest", label: "יכול לעניין אותך" },
  { value: "new", label: "תגובות חדשות" },
  { value: "top", label: "מובילות" },
];

/** The list in the chosen order. "interest" keeps the order it came in. */
function ordered(talkbacks: Talkback[], order: Order): Talkback[] {
  if (order === "new")
    return [...talkbacks].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
  if (order === "top") return [...talkbacks].sort((a, b) => b.score - a.score);
  return talkbacks;
}

export function TalkbackPanel({ sessionId }: { sessionId: number }) {
  const { user } = useAuth();
  // A new key starts over, so another account never sees this one's draft.
  return (
    <TalkbackSection
      key={`${sessionId}:${user?.id ?? ""}`}
      sessionId={sessionId}
    />
  );
}

function TalkbackSection({ sessionId }: { sessionId: number }) {
  const { user, loading } = useAuth();
  const session = useSession(sessionId);
  const query = useSessionTalkbacks(sessionId);
  const mine = useMyParticipation(sessionId);
  const { now } = useSuggestion();
  const isOpen = session.data ? isSessionOpen(session.data, now) : undefined;
  const myIds = mine.data?.talkback_ids ?? [];
  const heading = useRef<HTMLHeadingElement>(null);
  // Always on the page, because a screen reader only announces changes
  // inside a status element that was already there.
  const [notice, setNotice] = useState("");
  // Design (Dec 30, "פלואו מעודכן"): three chips above the list change only
  // the order in which the talkbacks are shown.
  const [order, setOrder] = useState<Order>("interest");
  const { ask, sheet } = usePushPrompt();
  // Design (Jan 2, "הטוקבק שלך פורסם"): a poster with confetti after posting.
  const [published, setPublished] = useState<string | null>(null);
  const offerPush = (reason: PromptReason) => {
    if (session.data) void ask(reason, session.data.committee_name);
  };

  /**
   * For every card except my own. The order is the table in spec 11. After a
   * failed refresh the older data is still there, but it may be wrong by now,
   * so `isError` hides the voting area too.
   */
  function votingState(switchedOn: boolean): VotingState {
    if (!session.data || session.isError) return "hidden";
    if (loading || !user || !mine.data || mine.isError) return "hidden";
    if (!isOpen) return "closed";
    return switchedOn ? "open" : "switched-off";
  }

  return (
    <section
      className={styles.participation}
      aria-labelledby="talkbacks-heading"
    >
      <h2 id="talkbacks-heading" ref={heading} tabIndex={-1}>
        מה חשוב שידונו?
      </h2>
      <ReportLink sessionId={sessionId} isOpen={isOpen} />
      <TalkbackComposer
        sessionId={sessionId}
        onSubmit={() => setNotice("")}
        onPosted={(wasLast, body) => {
          setNotice("הטוקבק פורסם.");
          // The form is gone, and the keyboard focus with it.
          if (wasLast) heading.current?.focus();
          setPublished(body);
        }}
      />
      <p role="status" className={styles.notice}>
        {notice}
      </p>
      <QueryState
        query={query}
        what="הטוקבקים"
        isEmpty={({ talkbacks }) => talkbacks.length === 0}
        empty={
          <EmptyPoster title="עוד אין כאן טוקבקים">
            אפשר להיות הראשונים לכתוב נקודה שחשוב שהוועדה תדון בה.
          </EmptyPoster>
        }
      >
        {({ talkbacks, posting_enabled }) => {
          const voting = votingState(posting_enabled);
          const top = isOpen ? rankTop5(talkbacks).map(({ id }) => id) : [];
          // Cards don't move after a vote, and an unpopular one with support
          // can rank below one without votes. Only draw the line when it's true.
          const isLineTrue =
            top.length > 0 &&
            top.length < talkbacks.length &&
            talkbacks.slice(0, top.length).every(({ id }) => top.includes(id));
          return (
            <>
              <p className={styles.meta}>
                הטוקבקים מסודרים לפי מספר התומכים פחות מספר המתנגדים.
                {voting === "open"
                  ? " אפשר להצביע על טוקבקים של אחרים ולשנות את הבחירה. לחיצה נוספת על אותה בחירה מבטלת אותה."
                  : null}
              </p>
              <div className={styles.zone}>
              <div
                className={styles.orders}
                role="group"
                aria-label="סדר הטוקבקים"
              >
                {ORDERS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    className={styles.order}
                    aria-pressed={order === value}
                    onClick={() => setOrder(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ul className={styles.list}>
                {ordered(talkbacks, order).map((talkback, index) => (
                  <li
                    key={talkback.id}
                    data-rank={
                      top.includes(talkback.id)
                        ? top.indexOf(talkback.id) + 1
                        : undefined
                    }
                  >
                    {isLineTrue && index === top.length ? (
                      <p className={styles.cutoff}>
                        <span>↑ כרגע בדו״ח</span>
                        <span>↓ קרוב להיכנס</span>
                      </p>
                    ) : null}
                    <TalkbackCard
                      talkback={talkback}
                      isMine={myIds.includes(talkback.id)}
                      isInReport={top.includes(talkback.id)}
                      canDelete={isOpen !== false}
                      voting={voting}
                      myVote={
                        mine.data?.votes.find(
                          (v) => v.talkback_id === talkback.id,
                        )?.vote
                      }
                      onStart={() => setNotice("")}
                      onVoted={() => {
                        // `mine` is from before this vote: only the first one
                        // in a session asks.
                        if (mine.data?.votes.length === 0) offerPush("voted");
                      }}
                      onRemoved={(reason) => {
                        setNotice(reason);
                        heading.current?.focus();
                      }}
                    />
                  </li>
                ))}
              </ul>
              </div>
            </>
          );
        }}
      </QueryState>
      {sheet}
      {published !== null && session.data ? (
        <PublishedPoster
          committee={session.data.committee_name}
          body={published}
          onClose={() => {
            setPublished(null);
            offerPush("posted");
          }}
        />
      ) : null}
    </section>
  );
}

/** To the draft while participation is open, and to the report after that. */
function ReportLink({
  sessionId,
  isOpen,
}: {
  sessionId: number;
  isOpen: boolean | undefined;
}) {
  const { data } = useSession(sessionId);
  if (!data || data.report_status === "insufficient_data") return null;
  // Cancelled before its report was locked: there won't be one.
  if (data.is_cancelled && !data.report_status) return null;
  return (
    <p>
      <Button
        variant="secondary"
        nativeButton={false}
        render={<Link to={`/sessions/${sessionId}/report`} />}
      >
        {isOpen ? "צפייה בטיוטת הדו״ח" : "לצפייה בדו״ח"}
      </Button>
    </p>
  );
}

function TalkbackCard({
  talkback,
  isMine,
  isInReport,
  canDelete,
  voting,
  myVote,
  onStart,
  onVoted,
  onRemoved,
}: {
  talkback: Talkback;
  isMine: boolean;
  /** In the Top 5 right now, while that can still change. */
  isInReport: boolean;
  /** False once participation closed: the text may be in the report. */
  canDelete: boolean;
  voting: VotingState;
  myVote: VoteValue | undefined;
  /** Deleting or voting began, so an older notice no longer applies. */
  onStart: () => void;
  onVoted: () => void;
  /** The card is gone, and the keyboard focus with it. `reason` says why. */
  onRemoved: (reason: string) => void;
}) {
  const remove = useDeleteTalkback(talkback.session_id);

  function confirmDelete() {
    onStart();
    // The promise, not mutate()'s onSuccess: this card is gone by then, and
    // that callback doesn't run after its component unmounts.
    remove.mutateAsync(talkback.id).then(
      () => onRemoved("הטוקבק נמחק."),
      () => {
        // Shown below from remove.isError.
      },
    );
  }

  return (
    <Card className={styles.suggestion} data-mine={isMine ? "" : undefined}>
      <div className={styles.cardHeader}>
        <p className={styles.author}>
          {/* Demo: the design names who wrote each talkback. */}
          {isMine
            ? "הטוקבק שלך: עומר, 33, ירושלים"
            : ((talkback as { author_label?: string }).author_label ??
              "אזרח/ית")}
          {isInReport ? " · כרגע בדו״ח" : null}
        </p>
        {isMine && !canDelete ? (
          <Button variant="secondary" disabled>
            מחיקה
          </Button>
        ) : isMine ? (
          <AlertDialog
            trigger={
              <Button
                variant="secondary"
                loading={remove.isPending}
                focusableWhenDisabled
              >
                מחיקה
              </Button>
            }
            title="למחוק את הטוקבק?"
            description="הטוקבק וההצבעות עליו יימחקו, ואי אפשר לשחזר אותם."
            confirmLabel="מחיקה"
            cancelLabel="ביטול"
            destructive
            onConfirm={confirmDelete}
          />
        ) : null}
      </div>
      <p className={styles.body}>{talkback.body}</p>
      <TalkbackVotes
        talkback={talkback}
        state={isMine ? "hidden" : voting}
        myVote={myVote}
        onStart={onStart}
        onVoted={onVoted}
        onGone={() => onRemoved("הטוקבק כבר לא קיים.")}
      />
      {remove.isError ? (
        <p role="alert">
          {failureText(
            remove.error,
            "לא הצלחנו למחוק את הטוקבק. אפשר לנסות שוב.",
          )}
        </p>
      ) : null}
    </Card>
  );
}
