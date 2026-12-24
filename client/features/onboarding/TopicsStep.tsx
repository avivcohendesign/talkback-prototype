import { useId, useState } from "react";
import { Button, Checkbox, QueryState } from "../../components";
import { usePreferences, useUpdatePreferences } from "../preferences/hooks";
import { TopicIcon } from "../topics/TopicIcon";
import { useTopics } from "../topics/hooks";
import { offeredTopics, selectedTopics, topicsUpdate } from "./steps";
import {
  continueLabel,
  TOPICS_SAVE_FAILED,
  TOPICS_TEXT,
  TOPICS_TITLE,
} from "./text";
import styles from "./Onboarding.module.css";

/**
 * Choosing topics. They are saved where the Personal Area keeps them, through
 * PUT /api/me/preferences. That request replaces both lists, so nobody can
 * continue before their saved preferences have loaded. Skip is available unless a save is pending.
 */
export function TopicsStep({
  onDone,
  saving = false,
}: {
  onDone: () => void;
  saving?: boolean;
}) {
  const titleId = useId();
  const topics = useTopics();
  const preferences = usePreferences();
  const save = useUpdatePreferences();
  const pending = saving || save.isPending;
  // The person's own edits. Until there are any, the saved topics are selected,
  // and a background refresh can't overwrite an edit.
  const [draft, setDraft] = useState<string[] | null>(null);

  const offered = topics.data ? offeredTopics(topics.data) : [];
  const saved = preferences.data;
  const selected = draft ?? (saved ? selectedTopics(saved, offered) : []);
  const ready = topics.isSuccess && saved !== undefined;

  function next() {
    if (!ready || pending) return;
    const update = topicsUpdate(saved, offered, selected);
    // Nothing changed, so there is nothing to send.
    if (!update) return onDone();
    save.mutate(update, { onSuccess: onDone });
  }

  return (
    <>
      <div className={styles.catalog}>
        <header className={styles.masthead}>
          <h1 id={titleId}>{TOPICS_TITLE}</h1>
          <p className={styles.text}>{TOPICS_TEXT}</p>
        </header>
        <div className={styles.options}>
          <QueryState query={topics} what="הנושאים">
            {() => (
              <QueryState query={preferences} what="ההעדפות שלך">
                {() => (
                  <div
                    role="group"
                    aria-labelledby={titleId}
                    className={styles.tiles}
                  >
                    {offered.map((topic) => (
                      <Checkbox
                        variant="tile"
                        key={topic.id}
                        checked={selected.includes(topic.id)}
                        disabled={pending}
                        onCheckedChange={(checked) => {
                          save.reset();
                          setDraft(
                            checked
                              ? [...selected, topic.id]
                              : selected.filter((id) => id !== topic.id),
                          );
                        }}
                      >
                        <TopicIcon id={topic.id} compact />
                        {topic.name_he}
                      </Checkbox>
                    ))}
                  </div>
                )}
              </QueryState>
            )}
          </QueryState>
        </div>
      </div>
      <div className={styles.actions}>
        {/* With the buttons: they stay on screen while the list scrolls, so
            the message is seen wherever the person is in the list. */}
        {save.isError && (
          <p role="alert" className={styles.error}>
            {TOPICS_SAVE_FAILED}
          </p>
        )}
        <Button
          variant="editorial"
          loading={pending}
          disabled={!ready}
          onClick={next}
        >
          {continueLabel(selected.length)}
        </Button>
        {/* Without saving. Not while a save is on its way. */}
        <Button variant="ghost" disabled={pending} onClick={onDone}>
          דילוג
        </Button>
      </div>
    </>
  );
}
