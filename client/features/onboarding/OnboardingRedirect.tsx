import { currentReturnPath } from "../../lib/returnPath";
import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../lib/auth";
import { useOnboarding } from "./hooks";
import { claimRedirect } from "./steps";

/**
 * Sends a signed-in person who hasn't finished onboarding to it, from any page
 * inside <Layout>. It catches accounts that were signed in before the flow
 * existed, and people who left it in the middle.
 *
 * It draws nothing and never holds the page back. It happens once per tab, and
 * adds a history entry, so Back returns to this page and the person stays.
 */
export function OnboardingRedirect() {
  const { user } = useAuth();
  const { data } = useOnboarding();
  const from = currentReturnPath(useLocation());
  const navigate = useNavigate();
  const userId = user?.id;
  useEffect(() => {
    if (claimRedirect(userId, data))
      void navigate("/onboarding", { state: { from } });
  }, [userId, data, from, navigate]);

  return null;
}
