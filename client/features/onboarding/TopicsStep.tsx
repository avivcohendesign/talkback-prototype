import { useId, useState } from "react";
import { QueryState } from "../../components";
import { usePreferences, useUpdatePreferences } from "../preferences/hooks";
import { useTopics } from "../topics/hooks";
import { TopicPicker } from "../topics/TopicPicker";
import { ChoiceStep } from "./ChoiceStep";
import { offeredTopics, selectedTopics, topicsUpdate } from "./steps";
import {
  CHOOSE_TOPICS,
  CONTINUE,
  TOPICS_SAVE_FAILED,
  TOPICS_TEXT,
  TOPICS_TITLE,
} from "./text";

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
  // Null when nothing changed, so there is nothing to send.
  const update = saved ? topicsUpdate(saved, offered, selected) : null;

  function next() {
    if (!ready || pending) return;
    if (!update) return onDone();
    save.mutate(update, { onSuccess: onDone });
  }

  const isEmpty = ready && !selected.length && !update;
  return (
    <ChoiceStep
      titleId={titleId}
      title={TOPICS_TITLE}
      text={TOPICS_TEXT}
      colour="blue"
      error={save.isError ? TOPICS_SAVE_FAILED : undefined}
      next={{
        label: isEmpty ? CHOOSE_TOPICS : CONTINUE,
        disabled: !ready || isEmpty,
        loading: pending,
        onClick: next,
      }}
      // Without saving. Not while a save is on its way.
      skipDisabled={pending}
      onSkip={onDone}
    >
      <QueryState query={topics} what="הנושאים">
        {() => (
          <QueryState query={preferences} what="ההעדפות שלך">
            {() => (
              <div role="group" aria-labelledby={titleId}>
                <TopicPicker
                  topics={offered}
                  chosen={selected}
                  disabled={pending}
                  onChange={(id, isChosen) => {
                    save.reset();
                    setDraft(
                      isChosen
                        ? [...selected, id]
                        : selected.filter((other) => other !== id),
                    );
                  }}
                />
              </div>
            )}
          </QueryState>
        )}
      </QueryState>
    </ChoiceStep>
  );
}
