import { useIsMutating } from "@tanstack/react-query";
import {
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router";
import { Button, Spinner } from "../../components";
import {
  useDevicePush,
  useEnablePush,
} from "../../features/notifications/pushHooks";
import {
  useCompleteOnboarding,
  useOnboarding,
} from "../../features/onboarding/hooks";
import { IntroStep } from "../../features/onboarding/IntroStep";
import { NotificationsStep } from "../../features/onboarding/NotificationsStep";
import { markShown } from "../../features/onboarding/shown";
import {
  followsSomething,
  onboardingDestination,
  onboardingSteps,
  pushStepStatus,
  stepAfter,
  stepBefore,
  stepPath,
  stepPosition,
  type OnboardingStep,
} from "../../features/onboarding/steps";
import { FINISH_FAILED, stepCounter } from "../../features/onboarding/text";
import { SituationsStep } from "../../features/onboarding/SituationsStep";
import { TopicsStep } from "../../features/onboarding/TopicsStep";
import { useSituations } from "../../features/personalization/useSituations";
import {
  preferenceKeys,
  usePreferences,
} from "../../features/preferences/hooks";
import { useTopics } from "../../features/topics/hooks";
import { APP_NAME } from "../../lib/config";
import { useAuth } from "../../lib/auth";
import { SHOW_VERIFY_PREVIEW } from "../../lib/config";
import styles from "./OnboardingPage.module.css";

// Development only, like DevStatusPage in App.tsx: written this way, a
// production build doesn't contain the file at all.
const VerifyPreviewStep = import.meta.env.DEV
  ? lazy(() => import("../../features/onboarding/VerifyPreviewStep"))
  : null;

/**
 * First-run onboarding (specs/15-onboarding.md): how Talkback works, choosing
 * topics and what describes the person, and reminders. Every step can be
 * skipped. Owner: Track C.
 *
 * Full screen like /signin, and inside <RequireAuth> in App.tsx, so a guest is
 * sent to sign in first.
 */
export default function OnboardingPage() {
  const { user } = useAuth();
  // The key keeps one account's unsaved choices away from the next.
  return user ? <Onboarding key={user.id} userId={user.id} /> : null;
}

function Onboarding({ userId }: { userId: string }) {
  const location = useLocation();
  // The page the person was heading to. It came with them, see AfterSignIn.
  const from = (location.state as { from?: unknown } | null)?.from;
  const onboarding = useOnboarding();
  const complete = useCompleteOnboarding();
  // "להמשיך בכל זאת": out without a record, so the flow returns in the next tab.
  const [leftAnyway, setLeftAnyway] = useState(false);

  // However the person got here, the pages of the app don't send them here
  // again in this tab. See OnboardingRedirect.
  useEffect(() => {
    markShown(userId);
  }, [userId]);

  // A failed attempt to finish belongs to the address it was made from. Back
  // returns to the steps, and not to a message about an attempt left behind.
  const forgetFailure = useEffectEvent(() => {
    if (complete.isError) complete.reset();
  });
  useEffect(() => forgetFailure(), [location.key]);

  if (onboarding.data?.completed_at || leftAnyway) return <Leave from={from} />;
  // Held back for a moment, so that someone who finished never sees the flow.
  // When the state can't be read the flow is shown: the person asked for it.
  if (onboarding.isPending || complete.isPending) return <Waiting />;
  if (complete.isError)
    return (
      <main className={`editorial ${styles.page}`}>
        <div className={styles.failed}>
          <p role="alert">{FINISH_FAILED}</p>
          <div className={styles.buttons}>
            <Button variant="editorial" onClick={() => complete.mutate()}>
              נסו שוב
            </Button>
            <Button variant="ghost" onClick={() => setLeftAnyway(true)}>
              להמשיך בכל זאת
            </Button>
          </div>
        </div>
      </main>
    );
  // Recording writes the answer into the cache, and that renders <Leave> above.
  return <Flow onFinish={() => complete.mutate()} />;
}

function Waiting() {
  return (
    <main className={`editorial ${styles.page}`}>
      <div className={styles.centered}>
        <Spinner size="lg" label="טוען" />
      </div>
    </main>
  );
}

/** Out of the flow, to the page the person was heading to. */
function Leave({ from }: { from: unknown }) {
  const to = onboardingDestination(from, followsSomething(usePreferences()));
  return to ? <Navigate to={to} replace /> : <Waiting />;
}

/**
 * The steps. The current one is in the address (`?step=topics`), so Back and a
 * reload work. Leaving the last one, also by skipping, calls `onFinish`.
 */
function Flow({ onFinish }: { onFinish: () => void }) {
  const { state } = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  // Include a write that is still settling after browser Back and Forward.
  const saving =
    useIsMutating({ mutationKey: preferenceKeys.user(user?.id) }) > 0;
  const topics = useTopics();
  const { canChoose } = useSituations();
  const device = useDevicePush();
  // Here and not in the step: the step list has to know that the person
  // answered the offer. See pushStepStatus().
  const enable = useEnablePush();

  const steps = onboardingSteps({
    catalog: topics.data,
    canStore: canChoose,
    verifyPreview: SHOW_VERIFY_PREVIEW,
    push: pushStepStatus(device, !enable.isIdle),
  });
  const requested = searchParams.get("step") ?? "intro";
  const step = steps.find((name) => name === requested);

  /** The return path goes along from step to step. */
  const open = (to: OnboardingStep, replace = false) =>
    void navigate(stepPath(to), { state, replace });
  function leave(current: OnboardingStep, replace = false) {
    const next = stepAfter(steps, current);
    if (next) open(next, replace);
    else onFinish();
  }

  const section = useRef<HTMLDivElement>(null);
  const lastShown = useRef<OnboardingStep | null>(null);
  // The person came to the current step from another one, in this visit.
  const walkedIn = useRef(false);
  const stepMissing = useEffectEvent(() => {
    const gone = lastShown.current;
    // The person moved on to this step and it has nothing to show: it was
    // still loading, or push changed on the device meanwhile. On to the next.
    if (gone && gone === requested && walkedIn.current) leave(gone, true);
    // An unknown step, or one that isn't offered here, also when its address
    // was opened directly: the first one. Nothing is finished on its own.
    else open("intro", true);
  });
  useEffect(() => {
    if (!step) return stepMissing();
    // A new step, not the first render: it starts at its top, and keyboard and
    // screen-reader users go on from there, not from a button that is gone.
    if (lastShown.current && lastShown.current !== step) {
      walkedIn.current = true;
      window.scrollTo(0, 0);
      section.current?.focus({ preventScroll: true });
    }
    lastShown.current = step;
  }, [step, requested]);

  if (!step) return <Waiting />;
  const back = stepBefore(steps, step);
  const position = stepPosition(steps, step);
  return (
    <main className={`editorial ${styles.page}`}>
      <div className={styles.top}>
        <span className={styles.logo}>{APP_NAME}</span>
        {back && (
          <Button
            variant="ghost"
            className={styles.back}
            disabled={step === "topics" && saving}
            onClick={() => open(back)}
            aria-label="חזרה"
          >
            {/* Design (Dec 30): the same back arrow as every other screen. */}
            <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24">
              <path
                d="M4 12h16M13 5l7 7-7 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="square"
              />
            </svg>
          </Button>
        )}
        {position && (
          <p className={styles.counter}>
            {stepCounter(position.current, position.total)}
          </p>
        )}
      </div>
      <div
        ref={section}
        data-step={step}
        data-choosing={step === "topics" || step === "situations" || undefined}
        tabIndex={-1}
        className={styles.step}
      >
        {step === "intro" && <IntroStep onDone={() => leave("intro")} />}
        {step === "topics" && (
          <TopicsStep saving={saving} onDone={() => leave("topics")} />
        )}
        {step === "situations" && (
          <SituationsStep
            isLast={!stepAfter(steps, "situations")}
            onDone={() => leave("situations")}
          />
        )}
        {step === "verify" && VerifyPreviewStep && (
          <Suspense fallback={<Spinner label="טוען" />}>
            <VerifyPreviewStep onDone={() => leave("verify")} />
          </Suspense>
        )}
        {step === "notifications" && (
          <NotificationsStep
            device={device.data}
            enable={enable}
            onDone={() => leave("notifications")}
          />
        )}
      </div>
    </main>
  );
}
