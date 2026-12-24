import { InterfaceIcon } from "../../components/InterfaceIcon";
import { useState } from "react";
import { useLocation } from "react-router";
import { IconButton, Dialog, useToast } from "../../components";
import { useAuth } from "../../lib/auth";
import { useMarkRead, useNotifications } from "./hooks";
import { NotificationPanel } from "./NotificationPanel";
import type { IosGuide } from "./push";
import { useEnablePush } from "./pushHooks";
import { PushSheet } from "./PushSheet";
import { badgeText, bellLabel, PUSH_BLOCKED } from "./text";
import styles from "./Notifications.module.css";

/** The bell in the header and its panel. Nothing for a guest. */
export function NotificationBell() {
  const { user } = useAuth();
  return user ? <Bell key={user.id} /> : null;
}

function Bell() {
  // Open on this page only, so that every navigation closes it.
  const { key: page } = useLocation();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const query = useNotifications();
  const markRead = useMarkRead();
  // Here and not in the panel, which can be closed by the time it answers.
  const toast = useToast();
  const enablePush = useEnablePush();
  const [guide, setGuide] = useState<IosGuide | null>(null);
  const unread = query.data?.pages[0]?.unread_count ?? 0;

  return (
    <>
      <Dialog
        open={openOn === page}
        onOpenChange={(open) => setOpenOn(open ? page : null)}
        title="התראות"
        className={styles.popup}
        trigger={
          <IconButton label={bellLabel(unread)} className={styles.bell}>
            <InterfaceIcon name="bell" />
            {unread > 0 && (
              <span className={styles.badge} aria-hidden="true">
                {badgeText(unread)}
              </span>
            )}
          </IconButton>
        }
      >
        <Dialog.Close className={styles.close} aria-label="סגירת התראות">
          <InterfaceIcon name="close" />
        </Dialog.Close>
        <NotificationPanel
          query={query}
          onRead={(target) => markRead.mutate(target)}
          onClose={() => setOpenOn(null)}
          push={{
            isEnabling: enablePush.isPending,
            onEnable: (publicKey) =>
              enablePush.mutate(publicKey, {
                onSuccess: (result) => {
                  if (result === "denied")
                    toast.add({ title: PUSH_BLOCKED, type: "error" });
                },
              }),
            onGuide: (platform) => {
              setOpenOn(null);
              setGuide(platform);
            },
          }}
        />
      </Dialog>
      {guide && (
        <PushSheet view={{ kind: guide }} onClose={() => setGuide(null)} />
      )}
    </>
  );
}
