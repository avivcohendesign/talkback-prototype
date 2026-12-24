import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useAuth } from "../../lib/auth";
import { inCommittee } from "../report/text";
import { mayPrompt, snoozePrompt, type DevicePush } from "./push";
import { devicePushOptions } from "./pushHooks";
import { PushSheet, type PushSheetView } from "./PushSheet";

export type PromptReason = "posted" | "voted";

/** What to offer, or null when there is nothing to offer on this device. */
export function promptView(
  reason: PromptReason,
  committeeName: string,
  device: DevicePush,
): PushSheetView | null {
  switch (device.status) {
    case "ios-install":
    case "ios-in-app":
      return { kind: device.status };
    case "off":
      return {
        kind: "offer",
        publicKey: device.publicKey,
        ...(reason === "posted"
          ? {
              title: "הנקודה שלך באוויר!",
              body: "רוצה שנקפיץ לך עדכון כשהיא תיכנס ל-5 המובילות וכשהדו״ח יישלח לוועדה?",
            }
          : {
              title: "הקול שלך נקלט",
              body: `הצבעת לנקודה ${inCommittee(committeeName)}. רוצה עדכון כשהדו״ח לוועדה ייחתם?`,
            }),
      };
    default:
      return null;
  }
}

/**
 * Offers push right after someone took part, when it means something to them.
 * Call `ask()` then, and render `sheet`. It shows nothing when push is already
 * on, is blocked or isn't possible here, or within 7 days of "not now".
 */
export function usePushPrompt() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [shown, setShown] = useState<{
    reason: PromptReason;
    view: PushSheetView;
  } | null>(null);

  async function ask(reason: PromptReason, committeeName: string) {
    if (!user || !mayPrompt()) return;
    const device = await queryClient
      .fetchQuery(devicePushOptions(queryClient, user.id))
      .catch(() => null);
    const view = device && promptView(reason, committeeName, device);
    // A suggestion matters more than a vote that was saved around the same time.
    if (view)
      setShown((now) => (now?.reason === "posted" ? now : { reason, view }));
  }

  return {
    ask,
    sheet: shown ? (
      <PushSheet
        view={shown.view}
        onClose={() => {
          // However it was closed: the offer isn't repeated for 7 days.
          snoozePrompt();
          setShown(null);
        }}
      />
    ) : null,
  };
}
