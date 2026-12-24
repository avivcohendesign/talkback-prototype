import { useState } from "react";
import { useAuth } from "../../lib/auth";
import { isInstalledApp, mayPrompt, snoozePrompt } from "../notifications/push";
import { useNotificationPreferences } from "../notifications/hooks";
import { useDevicePush } from "../notifications/pushHooks";
import { PushSheet } from "../notifications/PushSheet";
import { usePreferences } from "../preferences/hooks";
import { useOnboarding } from "./hooks";
import {
  followsSomething,
  installedOfferView,
  wantsInstalledOffer,
} from "./steps";

/**
 * Offers push when the installed app is opened with push off. On an iPhone the
 * onboarding step can only explain how to add Talkback to the Home Screen, and
 * this is where push then gets turned on.
 *
 * The browser's own question still comes only after a click in the sheet.
 */
export function InstalledPushOffer() {
  const { user } = useAuth();
  const onboarding = useOnboarding();
  // Read once per visit: while the app is open, only this sheet changes them.
  const [browser, setBrowser] = useState(() =>
    typeof window === "undefined"
      ? { installed: false, mayPrompt: false }
      : { installed: isInstalledApp(), mayPrompt: mayPrompt() },
  );

  if (
    !user ||
    !wantsInstalledOffer({ ...browser, onboarding: onboarding.data })
  )
    return null;
  return (
    <Offer
      key={user.id}
      onClose={() => {
        // However it was closed: the offer isn't repeated for 7 days.
        snoozePrompt();
        setBrowser({ ...browser, mayPrompt: false });
      }}
    />
  );
}

/** Asks the device only once the rest holds, so other visits cost no request. */
function Offer({ onClose }: { onClose: () => void }) {
  const device = useDevicePush();
  const follows = followsSomething(usePreferences());
  const settings = useNotificationPreferences();
  const offer = installedOfferView(device.data, follows, settings);
  // Once open, the sheet stays as it is until the person closes it. Their
  // answer changes the device's status under it, and "blocked" has a message.
  const [view, setView] = useState(offer);
  if (!view && offer) setView(offer);
  return view ? <PushSheet view={view} onClose={onClose} /> : null;
}
