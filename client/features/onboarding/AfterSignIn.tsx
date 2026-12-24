import { Navigate } from "react-router";
import { useOnboarding } from "./hooks";
import { signInTarget } from "./steps";
import { SIGNING_IN } from "./text";

/**
 * Where signing in ends, for a password, Google and a confirmation link alike.
 * A person who hasn't finished onboarding goes there before the page they were
 * heading to, and that page goes along as `state.from`. Render it once someone
 * is signed in.
 */
export function AfterSignIn({ returnPath }: { returnPath: string }) {
  const target = signInTarget(useOnboarding(), returnPath);
  if (!target) return <main role="status">{SIGNING_IN}</main>;
  return <Navigate to={target.to} state={target.state} replace />;
}
