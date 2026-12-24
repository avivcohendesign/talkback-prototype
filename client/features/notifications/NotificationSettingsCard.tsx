import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { Card, QueryState, Switch } from "../../components";
import { usePreferences } from "../preferences/hooks";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
} from "./hooks";
import { DevicePushRow } from "./DevicePushRow";
import styles from "./Notifications.module.css";

const ID = "notification-settings";

/** What to hear about. Opens in view from /mine#notification-settings. */
export function NotificationSettingsCard() {
  const query = useNotificationPreferences();
  const save = useUpdateNotificationPreferences();
  const followed = usePreferences().data;
  const followsNothing =
    followed?.topic_ids.length === 0 && followed.committee_ids.length === 0;

  // The router doesn't scroll to a hash. `key` repeats it for a second click.
  const card = useRef<HTMLElement>(null);
  const { hash, key } = useLocation();
  useEffect(() => {
    if (hash === `#${ID}`) card.current?.scrollIntoView();
  }, [hash, key]);

  return (
    <section
      ref={card}
      id={ID}
      tabIndex={-1}
      className={styles.section}
      aria-labelledby={`${ID}-title`}
    >
      <Card padding="lg" className={styles.settings}>
        <h2 id={`${ID}-title`}>הגדרות התראות</h2>
        <QueryState query={query} what="הגדרות ההתראות">
          {(preferences) => (
            <>
              <Switch
                className={styles.setting}
                checked={preferences.participation_updates}
                readOnly={save.isPending}
                onCheckedChange={(participation_updates) =>
                  save.mutate({ ...preferences, participation_updates })
                }
              >
                <strong>עדכונים על ישיבות שהשתתפתי בהן</strong>
                <small>
                  כשהדו״ח נחתם, או כשנקודה שכתבת נכנסת ל-5 המובילות.
                </small>
              </Switch>
              <Switch
                className={styles.setting}
                checked={preferences.topic_reminders}
                readOnly={save.isPending}
                onCheckedChange={(topic_reminders) =>
                  save.mutate({ ...preferences, topic_reminders })
                }
              >
                <strong>תזכורות לישיבות בנושאים שלי</strong>
                <small>
                  סיכום שבועי בראשון בבוקר ותזכורת 24 שעות לפני סגירת ישיבה (ללא
                  שליחה בלילה).
                </small>
              </Switch>
              {preferences.topic_reminders && followsNothing && (
                <p className={styles.hint}>
                  כדי לקבל תזכורות, יש לבחור לפחות נושא או ועדה אחת תחת "הנושאים
                  והוועדות שלי".
                </p>
              )}
            </>
          )}
        </QueryState>
        <DevicePushRow />
      </Card>
    </section>
  );
}
