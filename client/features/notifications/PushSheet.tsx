import { useState } from "react";
import { InterfaceIcon } from "../../components/InterfaceIcon";
import { Button, Dialog, useToast } from "../../components";
import type { IosGuide } from "./push";
import { useEnablePush } from "./pushHooks";
import { PUSH_BLOCKED, sheetTitle } from "./text";
import styles from "./Notifications.module.css";

export type PushSheetView =
  /** The question before the browser's own, with the server's public key. */
  | { kind: "offer"; title: string; body: string; publicKey: string }
  | { kind: IosGuide };

/**
 * The sheet at the bottom of the screen that offers push, or explains how to
 * get it on an iPhone. Render it with a `view`, and stop rendering it in
 * `onClose`, which runs however it was closed.
 */
export function PushSheet({
  view,
  onClose,
}: {
  view: PushSheetView;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={sheetTitle(view)}
      className={styles.sheet}
    >
      <PushSheetContent view={view} onClose={onClose} />
    </Dialog>
  );
}

/** Apart from the dialog, which tests without a browser can't open. */
export function PushSheetContent({
  view,
  onClose,
}: {
  view: PushSheetView;
  onClose: () => void;
}) {
  if (view.kind === "offer") return <Offer view={view} onClose={onClose} />;
  if (view.kind === "ios-in-app") return <OpenInSafari onClose={onClose} />;
  return (
    <div className={styles.sheetContent}>
      <ol className={styles.steps}>
        <li>
          לוחצים על כפתור השיתוף <InterfaceIcon name="share" /> בתחתית המסך
        </li>
        <li>
          בוחרים "הוספה למסך הבית" <InterfaceIcon name="add" />
        </li>
        <li>פותחים את טוקבק מהאייקון החדש להפעלת התראות</li>
      </ol>
      <div className={styles.sheetButtons}>
        <Button onClick={onClose}>הבנתי</Button>
      </div>
    </div>
  );
}

function Offer({
  view,
  onClose,
}: {
  view: Extract<PushSheetView, { kind: "offer" }>;
  onClose: () => void;
}) {
  const enable = useEnablePush();
  if (enable.data === "denied")
    return (
      <div className={styles.sheetContent}>
        <p role="alert">{PUSH_BLOCKED}</p>
        <div className={styles.sheetButtons}>
          <Button onClick={onClose}>סגירה</Button>
        </div>
      </div>
    );
  return (
    <div className={styles.sheetContent}>
      <p>{view.body}</p>
      <div className={styles.sheetButtons}>
        <Button
          loading={enable.isPending}
          focusableWhenDisabled
          onClick={() =>
            // After an error the sheet stays open, so the person can try again.
            enable.mutate(view.publicKey, {
              onSuccess: (result) => {
                if (result !== "denied") onClose();
              },
            })
          }
        >
          כן, עדכנו אותי
        </Button>
        <Button variant="secondary" onClick={onClose}>
          לא עכשיו
        </Button>
      </div>
    </div>
  );
}

function OpenInSafari({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      toast.add({ title: "לא הצלחנו להעתיק את הקישור.", type: "error" });
    }
  }
  return (
    <div className={styles.sheetContent}>
      <p>
        הדפדפן הפנימי לא תומך בהתראות. העתיקו את הקישור, פתחו ב-
        <bdi>Safari</bdi> והוסיפו למסך הבית.
      </p>
      <div className={styles.sheetButtons}>
        <Button onClick={() => void copy()}>
          {copied ? "הקישור הועתק ✓" : "העתקת קישור"}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          סגירה
        </Button>
      </div>
    </div>
  );
}
