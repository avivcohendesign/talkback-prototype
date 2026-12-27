import type { NotificationItem } from "@shared/schemas/notifications";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { NotificationSettingsCard } from "./NotificationSettingsCard";
import { Button, Spinner } from "../../components";
import { cx } from "../../lib/cx";
import { useNow } from "../../lib/useNow";
import { useNotifications, useMarkRead } from "./hooks";
import type { IosGuide } from "./push";
import { useDevicePush } from "./pushHooks";
import { relativeTime } from "./text";
import styles from "./Notifications.module.css";

/** What the bell opens, under its title. */
export function NotificationPanel({
  query,
  onRead,
  onClose,
  push,
}: {
  query: ReturnType<typeof useNotifications>;
  onRead: (target: NotificationItem | "all") => void;
  onClose?: () => void;
  push?: PushActions;
}) {
  const pages = query.data?.pages;
  // Design: the settings open inside the panel, with a way back to the list.
  const [showSettings, setShowSettings] = useState(false);
  // A new notification moves the pages by one, so one may come twice.
  const items = [
    ...new Map(
      pages?.flatMap((page) => page.items).map((item) => [item.id, item]),
    ).values(),
  ];

  if (showSettings)
    return (
      <div className={styles.panel}>
        <button
          type="button"
          className={styles.settingsLink}
          onClick={() => setShowSettings(false)}
        >
          חזרה להתראות
        </button>
        <NotificationSettingsCard />
      </div>
    );

  return (
    <>
      {(pages?.[0]?.unread_count ?? 0) > 0 && (
        <Button variant="ghost" size="sm" onClick={() => onRead("all")}>
          סימון הכול כנקרא
        </Button>
      )}
      <div className={styles.panel}>
        {push && <PushBanner {...push} />}

        {query.isPending ? (
          <div className={styles.centered}>
            <Spinner label="טוען את ההתראות" />
          </div>
        ) : null}
        {query.isError ? (
          <div className={styles.message}>
            <p role="alert">לא הצלחנו לטעון את ההתראות כרגע.</p>
            <Button
              variant="secondary"
              size="sm"
              loading={query.isFetching}
              onClick={() =>
                void (query.isFetchNextPageError
                  ? query.fetchNextPage()
                  : query.refetch())
              }
            >
              ניסיון נוסף
            </Button>
          </div>
        ) : null}
        {pages && items.length === 0 && !query.isError ? (
          <div className={styles.message}>
            <p>
              <strong>אין התראות עדיין</strong>
            </p>
            <p>
              כאן יופיעו עדכונים כשדו״ח שהשתתפת בו ייחתם, כשנקודה שכתבת תיכנס
              ל-5 המובילות, ותזכורות לישיבות בנושאים שלך.
            </p>
          </div>
        ) : null}
        {items.length > 0 && (
          <List items={items} onRead={onRead} onClose={onClose} />
        )}
        {query.hasNextPage && !query.isError && (
          <Button
            variant="secondary"
            size="sm"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            הצגת התראות קודמות
          </Button>
        )}
        {push && (
          <button
            type="button"
            className={styles.settingsLink}
            onClick={() => setShowSettings(true)}
          >
            הגדרות התראות
          </button>
        )}
      </div>
    </>
  );
}

type PushActions = {
  isEnabling: boolean;
  onEnable: (publicKey: string) => void;
  onGuide: (platform: IosGuide) => void;
};

/** Quietly offers push on this device, only where it can be turned on. */
function PushBanner({ isEnabling, onEnable, onGuide }: PushActions) {
  const device = useDevicePush().data;
  if (device?.status === "off")
    return (
      <div className={styles.banner}>
        <p>רוצה לקבל עדכונים גם כשהאפליקציה סגורה?</p>
        <Button
          variant="secondary"
          size="sm"
          loading={isEnabling}
          onClick={() => onEnable(device.publicKey)}
        >
          הפעלת התראות
        </Button>
      </div>
    );
  if (device?.status === "ios-install" || device?.status === "ios-in-app") {
    const platform = device.status;
    return (
      <div className={styles.banner}>
        <p>כדי לקבל התראות באייפון, מוסיפים את טוקבק למסך הבית.</p>
        <Button variant="secondary" size="sm" onClick={() => onGuide(platform)}>
          איך עושים את זה?
        </Button>
      </div>
    );
  }
  return null;
}

function List({
  items,
  onRead,
  onClose,
}: {
  items: NotificationItem[];
  onRead: (target: NotificationItem) => void;
  onClose?: () => void;
}) {
  const now = useNow(60_000);
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item.id}>
          <Link
            to={item.url}
            className={cx(styles.item, !item.is_read && styles.unread)}
            onClick={() => {
              if (!item.is_read) onRead(item);
              onClose?.();
            }}
          >
            {!item.is_read && (
              <span className={styles.unreadLabel}>לא נקראה</span>
            )}
            <strong>{item.title}</strong>
            <span>{item.body}</span>
            <time dateTime={item.created_at}>
              {relativeTime(item.created_at, now)}
            </time>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The same account-scoped pages as the bell, with settings directly above. */
export function NotificationHistory() {
  const { hash, key } = useLocation();
  const [expanded, setExpanded] = useState(false);
  const section = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (hash === "#notifications" && section.current) {
      section.current.open = true;
      section.current.querySelector("summary")?.focus();
      section.current.scrollIntoView();
    }
  }, [hash, key]);
  return (
    <details
      className={styles.history}
      id="notifications"
      ref={section}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>כל ההתראות</summary>
      {expanded && <HistoryList />}
    </details>
  );
}

function HistoryList() {
  const query = useNotifications();
  const markRead = useMarkRead();
  return (
    <NotificationPanel
      query={query}
      onRead={(target) => markRead.mutate(target)}
    />
  );
}
