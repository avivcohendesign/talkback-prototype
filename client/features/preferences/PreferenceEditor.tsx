import { TopicIcon } from "../topics/TopicIcon";
import type { Preferences } from "@shared/schemas/preferences";
import { useState } from "react";
import { Button, Card, Checkbox, QueryState } from "../../components";
import { ApiRequestError } from "../../lib/api";
import { useCommittees } from "../committees/hooks";
import { useTopics } from "../topics/hooks";
import { usePreferences, useUpdatePreferences } from "./hooks";
import styles from "./PreferenceEditor.module.css";

function toggle<T>(ids: T[], id: T, checked: boolean) {
  return checked ? [...ids, id] : ids.filter((value) => value !== id);
}

export function PreferenceEditor() {
  const preferences = usePreferences();
  const topics = useTopics();
  const committees = useCommittees();
  const save = useUpdatePreferences();
  // Background refreshes must not overwrite edits. MinePage keys this draft by user.
  const [draft, setDraft] = useState<Preferences | null>(null);
  const choices = draft ?? preferences.data;

  if (preferences.isPending && !draft)
    return <p role="status">טוענים את ההעדפות שלך…</p>;
  if (!choices)
    return (
      <QueryState query={preferences} what="ההעדפות שלך">
        {() => null}
      </QueryState>
    );

  function edit(next: Preferences) {
    save.reset();
    setDraft(next);
  }

  const ready = topics.isSuccess && committees.isSuccess;
  return (
    <form
      className={styles.editor}
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && draft && !save.isPending)
          save.mutate(draft, { onSuccess: () => setDraft(null) });
      }}
    >
      <h3>תחומי העניין שלי</h3>
      <p className={styles.summary}>
        בלשונית ״שלי״ יוצגו ישיבות שמתאימות לפחות לאחד מהנושאים או לאחת מהוועדות
        שבחרת.
      </p>
      <p className={styles.summary} aria-live="polite">
        נבחרו {choices.topic_ids.length} נושאים ו־{choices.committee_ids.length}{" "}
        ועדות.
      </p>
      <QueryState
        query={topics}
        what="הנושאים"
        isEmpty={(rows) => !rows.length}
        empty="אין נושאים זמינים כרגע."
      >
        {(rows) => (
          <fieldset className={styles.tiles} disabled={save.isPending}>
            <legend>נושאים ({choices.topic_ids.length})</legend>
            {rows.map((topic) => (
              <Checkbox
                variant="tile"
                key={topic.id}
                checked={choices.topic_ids.includes(topic.id)}
                onCheckedChange={(checked) =>
                  edit({
                    ...choices,
                    topic_ids: toggle(choices.topic_ids, topic.id, checked),
                  })
                }
              >
                <TopicIcon id={topic.id} compact />
                {topic.name_he}
              </Checkbox>
            ))}
          </fieldset>
        )}
      </QueryState>
      <Card variant="editorial">
        <details>
          <summary>ועדות ({choices.committee_ids.length})</summary>
          <p>בחירת ועדה כוללת את כל הישיבות שלה, גם אם אין להן נושא תואם.</p>
          <QueryState
            query={committees}
            what="הוועדות"
            isEmpty={(rows) => !rows.length}
            empty="אין ועדות זמינות כרגע."
          >
            {(rows) => (
              <fieldset className={styles.options} disabled={save.isPending}>
                <legend>בחירת ועדות</legend>
                {rows.map((committee) => (
                  <Checkbox
                    key={committee.id}
                    checked={choices.committee_ids.includes(committee.id)}
                    onCheckedChange={(checked) =>
                      edit({
                        ...choices,
                        committee_ids: toggle(
                          choices.committee_ids,
                          committee.id,
                          checked,
                        ),
                      })
                    }
                  >
                    {committee.name}
                    {committee.is_demo ? " · הדגמה" : ""}
                  </Checkbox>
                ))}
              </fieldset>
            )}
          </QueryState>
        </details>
        {committees.isError && (
          <p role="alert">
            לא ניתן לטעון את הוועדות. יש לפתוח את הרשימה ולנסות שוב.
          </p>
        )}
      </Card>
      <div className={styles.actions}>
        <Button
          type="submit"
          variant="editorial"
          loading={save.isPending}
          disabled={!draft || !ready}
        >
          שמירת העדפות
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={save.isPending || !ready}
          onClick={() => edit({ topic_ids: [], committee_ids: [] })}
        >
          ניקוי הבחירות
        </Button>
      </div>
      <span role="status">
        {save.isPending && "ההעדפות נשמרות…"}
        {save.isSuccess && "ההעדפות נשמרו."}
        {save.isIdle && draft && "השינויים טרם נשמרו."}
      </span>
      {save.isError && (
        <span role="alert" className={styles.error}>
          {save.error instanceof ApiRequestError && save.error.status === 400
            ? "יש לבדוק את הנושאים והוועדות שנבחרו ולנסות שוב."
            : "לא הצלחנו לשמור את ההעדפות. הבחירות נשארו בטופס ואפשר לנסות שוב."}
        </span>
      )}
    </form>
  );
}
