import { useId, useState } from "react";
import { Button } from "../../components";
import { useCommittees } from "../committees/hooks";
import { useTopics } from "../topics/hooks";
import { usePreferences } from "./hooks";
import { PreferenceEditor } from "./PreferenceEditor";
import styles from "./PreferenceStrip.module.css";

/**
 * What the reader follows, and the editor behind a button. A block of its own,
 * so that other settings can be added next to it.
 */
export function PreferenceStrip() {
  const [open, setOpen] = useState(false);
  const editorId = useId();
  return (
    <section aria-labelledby="my-preferences">
      <div className={styles.header}>
        <h2 id="my-preferences">הנושאים והוועדות שלי</h2>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={open}
          aria-controls={editorId}
          onClick={() => setOpen(!open)}
        >
          {open ? "סגירה" : "עריכה"}
        </Button>
      </div>
      <Followed />
      {/* Hidden, not removed: closing must not lose unsaved choices. */}
      <div id={editorId} hidden={!open} className={styles.editor}>
        <PreferenceEditor />
      </div>
    </section>
  );
}

function Followed() {
  const preferences = usePreferences();
  const topics = useTopics();
  const committees = useCommittees();

  if (preferences.isError || topics.isError || committees.isError)
    return <p role="alert">לא הצלחנו לטעון את מה שבחרת לעקוב אחריו.</p>;
  if (!preferences.data || !topics.data || !committees.data)
    return <p role="status">טוענים את ההעדפות שלך…</p>;

  const { topic_ids, committee_ids } = preferences.data;
  const followed = [
    ...topics.data
      .filter(({ id }) => topic_ids.includes(id))
      .map(({ id, name_he }) => ({ key: id, name: name_he })),
    ...committees.data
      .filter(({ id }) => committee_ids.includes(id))
      .map(({ id, name }) => ({ key: String(id), name })),
  ];
  if (!followed.length) return <p>עדיין לא בחרת נושאים או ועדות למעקב.</p>;
  return (
    <ul className={styles.chips}>
      {followed.map(({ key, name }) => (
        <li key={key}>{name}</li>
      ))}
    </ul>
  );
}
