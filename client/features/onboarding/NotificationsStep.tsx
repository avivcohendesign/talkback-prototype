import { InterfaceIcon } from "../../components/InterfaceIcon";
import { Button, Spinner } from "../../components";
import { snoozePrompt, type DevicePush } from "../notifications/push";
import type { useEnablePush } from "../notifications/pushHooks";
import { PushSheetContent } from "../notifications/PushSheet";
import { PUSH_BLOCKED, sheetTitle } from "../notifications/text";
import { useNotificationPreferences } from "../notifications/hooks";
import { usePreferences } from "../preferences/hooks";
import { followsSomething } from "./steps";
import { PERMISSION_HINT, PUSH_OFFER_TITLE, pushOfferText } from "./text";
import styles from "./Onboarding.module.css";

function NotificationHeading({ title }: { title: string }) {
  return (
    <header className={styles.masthead}>
      <h1>{title}</h1>
      <div className={styles.art} aria-hidden="true">
        <span className={styles.bell}>
          <InterfaceIcon name="bell" />
        </span>
      </div>
    </header>
  );
}

/**
 * Offering push on this device, or explaining how to get it on an iPhone. The
 * page leaves this step out where there is nothing to offer, and owns `enable`,
 * so that the answer keeps the step on screen (see pushStepStatus()).
 *
 * The browser's own question comes only after the click on "כן".
 */
export function NotificationsStep({
  device,
  enable,
  onDone,
}: {
  /** Undefined while it's still being worked out. */
  device: DevicePush | undefined;
  enable: ReturnType<typeof useEnablePush>;
  onDone: () => void;
}) {
  const settings = useNotificationPreferences();
  const follows = followsSomething(usePreferences());

  /** "Not now": the push sheet doesn't ask again for 7 days either. */
  function later() {
    snoozePrompt();
    onDone();
  }

  // The person answered "block" to the browser's question.
  if (enable.data === "denied")
    return (
      <>
        <NotificationHeading title={PUSH_OFFER_TITLE} />
        <div className={styles.reading}>
          <p role="alert">{PUSH_BLOCKED}</p>
        </div>
        <div className={styles.actions}>
          <Button variant="editorial" onClick={onDone}>
            המשך
          </Button>
        </div>
      </>
    );

  if (device?.status === "ios-install" || device?.status === "ios-in-app") {
    const view = { kind: device.status };
    return (
      <>
        <NotificationHeading title={sheetTitle(view)} />
        <div className={styles.guide}>
          {/* The guide of the push sheet as it is, with its own buttons. */}
          <PushSheetContent view={view} onClose={later} />
        </div>
      </>
    );
  }

  // Still loading. The text depends on what the person follows.
  if (device?.status !== "off" || follows === undefined || settings.isPending)
    return (
      <>
        <div className={styles.centered}>
          <Spinner size="lg" label="טוען" />
        </div>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={onDone}>
            דילוג
          </Button>
        </div>
      </>
    );

  const { publicKey } = device;
  return (
    <>
      <NotificationHeading title={PUSH_OFFER_TITLE} />
      <div className={styles.reading}>
        <p className={styles.text}>{pushOfferText(follows, settings.data)}</p>
        <p className={styles.hint}>{PERMISSION_HINT}</p>
      </div>
      <div className={styles.actions}>
        <Button
          variant="editorial"
          loading={enable.isPending}
          focusableWhenDisabled
          onClick={() =>
            // "dismissed" and an error leave the offer here, to try again.
            enable.mutate(publicKey, {
              onSuccess: (result) => {
                if (result === "enabled") onDone();
              },
            })
          }
        >
          כן, לשלוח לי התראות
        </Button>
        <Button variant="ghost" disabled={enable.isPending} onClick={later}>
          אולי אחר כך
        </Button>
      </div>
    </>
  );
}
