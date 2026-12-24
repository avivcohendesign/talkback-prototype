import type { OnboardingState } from "@shared/schemas/onboarding";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * /api/me/onboarding from the browser (specs/15-onboarding.md). Owner: Track C.
 * Needs a login. The key starts with "private", so it's cleared when the
 * account changes.
 */

export const onboardingKeys = {
  user: (id: string | undefined) => ["private", "onboarding", id] as const,
};

/**
 * Whether this person finished onboarding. Asked once per page load: the answer
 * changes only through useCompleteOnboarding().
 */
export function useOnboarding() {
  const { user } = useAuth();
  return useQuery({
    queryKey: onboardingKeys.user(user?.id),
    queryFn: ({ signal }) =>
      api<OnboardingState>("/api/me/onboarding", {
        signal,
        expectedUserId: user?.id ?? null,
      }),
    enabled: Boolean(user),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/** Records that the flow was finished, or skipped to its end. */
export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationKey: ["private", "onboarding-complete", user?.id],
    mutationFn: () =>
      api<OnboardingState>("/api/me/onboarding/complete", {
        method: "POST",
        expectedUserId: user?.id ?? null,
      }),
    // Before the caller navigates, so no page sends the person back here.
    onSuccess: (saved) =>
      queryClient.setQueryData(onboardingKeys.user(user?.id), saved),
  });
}
