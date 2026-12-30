import type { Talkback } from "@shared/schemas/talkbacks";
import type { VoteValue } from "@shared/schemas/votes";
import { useRef, useState, type MouseEvent } from "react";
import { Button } from "../../components";
import { isDoubleClick, type Press } from "./doubleClick";
import { failureText, isGone, isRefusal } from "./errors";
import { useCastVote, useRemoveVote } from "./hooks";
import styles from "./TalkbackPanel.module.css";

/** What the reader can do about votes. The table in specs/11-session-voting.md. */
export type VotingState =
  /** Not known yet, logged out, or my own suggestion: only the counts. */
  | "hidden"
  /** Cancelled, or less than 2 hours to the start: my vote can't change. */
  | "closed"
  /** The server's switch is off: my vote can only be removed. */
  | "switched-off"
  | "open";

const CHOICES: { vote: VoteValue; label: string }[] = [
  // Design (Dec 30, "פלואו מעודכן"): "בעד" and "נגד".
  { vote: "support", label: "בעד" },
  { vote: "oppose", label: "נגד" },
  { vote: "unsure", label: "לא בטוח/ה" },
];

const format = (count: number) => count.toLocaleString("he");

/**
 * The counts under a suggestion, and the voting area when there is one.
 *
 * The buttons' look is provisional: same colour and weight for the three, so
 * the page doesn't favour a side.
 */
export function TalkbackVotes({
  talkback,
  state,
  myVote,
  onStart,
  onVoted,
  onGone,
}: {
  talkback: Talkback;
  state: VotingState;
  myVote: VoteValue | undefined;
  onStart: () => void;
  /** My vote was saved. Not called when it was removed. */
  onVoted: () => void;
  /** The server no longer knows this suggestion, and the card is gone. */
  onGone: () => void;
}) {
  const cast = useCastVote(talkback.session_id);
  const remove = useRemoveVote(talkback.session_id);
  const [sending, setSending] = useState(false);
  /** The last result on this card. Undefined until the first vote here. */
  const [result, setResult] = useState<{ saved?: string; failed?: string }>();
  // Blocks a second click before React has drawn the disabled buttons.
  const busy = useRef(false);
  const lastPress = useRef<Press & { choice: VoteValue }>(undefined);
  const area = useRef<HTMLDivElement>(null);
  const messages = useRef<HTMLDivElement>(null);

  /** The pressed button is going away. Keep the keyboard focus on the card. */
  function focusMessages() {
    const focused = document.activeElement;
    // Leave it alone when the user has already moved on to something else.
    if (
      !focused ||
      focused === document.body ||
      area.current?.contains(focused)
    )
      messages.current?.focus();
  }

  /** `null` removes my vote. */
  async function send(vote: VoteValue | null) {
    if (busy.current) return;
    busy.current = true;
    onStart();
    setSending(true);
    setResult({});
    try {
      if (vote) await cast.mutateAsync({ talkbackId: talkback.id, vote });
      else await remove.mutateAsync(talkback.id);
      setResult({ saved: vote ? "ההצבעה נשמרה." : "ההצבעה בוטלה." });
      if (state === "switched-off") focusMessages();
      if (vote) onVoted();
    } catch (error) {
      if (isGone(error)) return onGone();
      setResult({
        failed: failureText(
          error,
          "לא הצלחנו לשמור את ההצבעה. אפשר לנסות שוב.",
        ),
      });
      if (isRefusal(error)) focusMessages();
    } finally {
      busy.current = false;
      setSending(false);
    }
  }

  /** A choice was pressed. Pressing the selected one removes my vote. */
  function press(event: MouseEvent, choice: VoteValue) {
    const { detail, timeStamp } = event;
    const previous = lastPress.current;
    lastPress.current = { detail, timeStamp, choice };
    if (
      isDoubleClick(event, previous?.choice === choice ? previous : undefined)
    )
      return;
    void send(choice === myVote ? null : choice);
  }

  const canAct = state === "open" || (state === "switched-off" && myVote);
  const mine = CHOICES.find(({ vote }) => vote === myVote);

  return (
    <div ref={area}>
      <p className={styles.counts}>
        <span>{format(talkback.support_count)} בעד</span>
        {" · "}
        <span>{format(talkback.oppose_count)} נגד</span>
        {" · "}
        <span>לא בטוחים {format(talkback.unsure_count)}</span>
      </p>
      {state === "open" ? (
        <div role="group" aria-label="ההצבעה שלך" className={styles.choices}>
          {CHOICES.map(({ vote, label }) => (
            <Button
              key={vote}
              variant="secondary"
              className={styles.choice}
              aria-pressed={vote === myVote}
              disabled={sending}
              focusableWhenDisabled
              onClick={(event) => press(event, vote)}
            >
              <span className={styles.mark} aria-hidden="true">
                {vote === myVote ? "✓" : null}
              </span>
              {/* Design: each choice carries its own count. */}
              <span className={styles.choiceCount} aria-hidden="true">
                {format(
                  vote === "support"
                    ? talkback.support_count
                    : vote === "oppose"
                      ? talkback.oppose_count
                      : talkback.unsure_count,
                )}
              </span>
              <span className={styles.choiceLabel}>{label}</span>
            </Button>
          ))}
        </div>
      ) : null}
      {(state === "closed" || state === "switched-off") && mine ? (
        <div className={styles.choices}>
          <p>הצבעת: {mine.label}</p>
          {state === "switched-off" ? (
            <Button
              variant="secondary"
              disabled={sending}
              focusableWhenDisabled
              onClick={(event) => press(event, mine.vote)}
            >
              ביטול ההצבעה
            </Button>
          ) : null}
        </div>
      ) : null}
      {/* On the page before the first vote, because a screen reader only
          announces changes inside a status element that was already there. It
          stays after the buttons are gone, so the reason is still shown. */}
      {canAct || result ? (
        <div ref={messages} tabIndex={-1} className={styles.messages}>
          <p role="status">{result?.saved}</p>
          {result?.failed ? <p role="alert">{result.failed}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
