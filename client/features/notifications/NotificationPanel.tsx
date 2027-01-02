import type { NotificationItem } from "@shared/schemas/notifications";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { NotificationSettingsCard } from "./NotificationSettingsCard";
import { Button, Spinner } from "../../components";
import { InterfaceIcon } from "../../components/InterfaceIcon";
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
        <>
          <p className={styles.newCount}>
            {pages![0]!.unread_count === 1
              ? "חדשה אחת"
              : `${pages![0]!.unread_count} חדשות`}
          </p>
          <Button variant="ghost" size="sm" onClick={() => onRead("all")}>
            סימון הכול כנקרא
          </Button>
        </>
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
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true">
              <InterfaceIcon name="bell" />
            </span>
            <p className={styles.emptyTitle}>אין התראות עדיין</p>
            <p>
              כשתכתבו טוקבק, נעדכן כאן כשהוא נכנס ל-5 המובילים, וכשהדו״ח נחתם
              ונשלח לוועדה.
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

/* Design (Jan 2, "פלואו מעודכן11"): the list comes in groups by time, each
   notification a cream box with its icon, the time, the title, the text and
   a link that says where it goes. */
const ICON: Record<
  NotificationItem["type"],
  Parameters<typeof InterfaceIcon>[0]["name"]
> = {
  reminder_24h: "bell",
  entered_top5: "talkbacks",
  report_locked: "house",
  weekly_digest: "calendar",
};
const ACTION: Record<NotificationItem["type"], string> = {
  reminder_24h: "לכתוב טוקבק",
  entered_top5: "מעבר לתגובה",
  report_locked: "לדו״ח",
  weekly_digest: "לישיבות השבוע",
};
const dayKey = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

function groupOf(iso: string, now: Date): string {
  const at = new Date(iso);
  if (dayKey(at) === dayKey(now)) return "היום";
  return now.getTime() - at.getTime() < 7 * 86_400_000 ? "השבוע" : "קודם";
}

/** Demo only: the session a notification is about (prototype/mock.js). */
type Rich = NotificationItem & {
  committee_name?: string;
  detail?: string;
  detail_alert?: boolean;
  session_title?: string;
};

function ItemText({ item, now }: { item: Rich; now: Date }) {
  return (
    <span className={styles.itemText}>
      {!item.is_read && <span className={styles.unreadLabel}>לא נקראה</span>}
      {item.committee_name ? (
        <span className={styles.itemMeta}>
          {item.committee_name}
          {item.detail ? (
            <span className={item.detail_alert ? styles.alert : undefined}>
              {" · "}
              {item.detail}
            </span>
          ) : null}
        </span>
      ) : (
        <time dateTime={item.created_at}>
          {relativeTime(item.created_at, now)}
        </time>
      )}
      {item.session_title ? (
        <strong className={styles.sessionTitle}>{item.session_title}</strong>
      ) : (
        <strong>{item.title}</strong>
      )}
      <span>{item.body}</span>
      <span className={styles.action}>{ACTION[item.type]}</span>
    </span>
  );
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
  const groups = new Map<string, NotificationItem[]>();
  for (const item of items) {
    const name = groupOf(item.created_at, now);
    groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return (
    <div className={styles.groups}>
      {[...groups].map(([name, group]) => (
        <section key={name} aria-label={name} className={styles.group}>
          <h3>{name}</h3>
          <ul className={styles.list}>
            {group.map((item) => (
              <li key={item.id}>
                <Link
                  to={item.url}
                  className={cx(styles.item, !item.is_read && styles.unread)}
                  data-type={item.type}
                  onClick={() => {
                    if (!item.is_read) onRead(item);
                    onClose?.();
                  }}
                >
                  <span className={styles.itemIcon} aria-hidden="true">
                    <InterfaceIcon name={ICON[item.type]} />
                    {!item.is_read && <span className={styles.dot} />}
                  </span>
                  <ItemText item={item as Rich} now={now} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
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
