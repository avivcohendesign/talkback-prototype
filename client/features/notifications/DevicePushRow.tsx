import { useState } from "react";
import { Button, QueryState } from "../../components";
import type { IosGuide } from "./push";
import { useDevicePush, useDisablePush, useEnablePush } from "./pushHooks";
import { PushSheet } from "./PushSheet";
import styles from "./Notifications.module.css";

/** Push on this device. Nothing at all while the server can't send it. */
export function DevicePushRow() {
  const query = useDevicePush();
  const enable = useEnablePush();
  const disable = useDisablePush();
  const [guide, setGuide] = useState<IosGuide | null>(null);

  return (
    <>
      <QueryState query={query} what="מצב ההתראות במכשיר זה">
        {(device) => {
          switch (device.status) {
            case "on":
              return (
                <div className={styles.device}>
                  <p>התראות Push פעילות במכשיר זה</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={disable.isPending}
                    focusableWhenDisabled
                    onClick={() => disable.mutate()}
                  >
                    כיבוי במכשיר זה
                  </Button>
                </div>
              );
            case "off":
              return (
                <div className={styles.device}>
                  <p>התראות Push כבויות במכשיר זה</p>
                  <Button
                    size="sm"
                    loading={enable.isPending}
                    focusableWhenDisabled
                    onClick={() => enable.mutate(device.publicKey)}
                  >
                    הפעלה במכשיר זה
                  </Button>
                </div>
              );
            case "denied":
              return (
                <p className={styles.device}>
                  ההתראות חסומות בהגדרות הדפדפן במכשיר זה. כדי להפעיל, יש לאפשר
                  התראות לאתר בהגדרות הדפדפן.
                </p>
              );
            case "ios-install":
            case "ios-in-app": {
              const platform = device.status;
              return (
                <div className={styles.device}>
                  <p>לקבלת התראות באייפון יש להוסיף את טוקבק למסך הבית.</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setGuide(platform)}
                  >
                    להוראות הקצרות
                  </Button>
                </div>
              );
            }
            case "unsupported":
              return (
                <p className={styles.device}>
                  הדפדפן הנוכחי לא תומך בהתראות Push — כל העדכונים עדיין זמינים
                  בפעמון שבאפליקציה.
                </p>
              );
            case "unavailable":
              return null;
          }
        }}
      </QueryState>
      {guide && (
        <PushSheet view={{ kind: guide }} onClose={() => setGuide(null)} />
      )}
    </>
  );
}
