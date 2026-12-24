import type {
  Preferences,
  UpdatePreferencesInput,
} from "@shared/schemas/preferences";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { sessionKeys } from "../sessions/hooks";

/*
 * /api/me/preferences ("שלי") from the browser. Owner: Track A.
 * Needs a login.
 */

export const preferenceKeys = {
  all: ["private", "preferences"] as const,
  user: (id: string | undefined) => ["private", "preferences", id] as const,
};

export function usePreferences({ enabled = true } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: preferenceKeys.user(user?.id),
    queryFn: ({ signal }) =>
      api<Preferences>("/api/me/preferences", {
        signal,
        expectedUserId: user?.id ?? null,
      }),
    enabled: enabled && Boolean(user),
  });
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationKey: preferenceKeys.user(user?.id),
    mutationFn: (input: UpdatePreferencesInput) =>
      api<Preferences>("/api/me/preferences", {
        method: "PUT",
        body: input,
        expectedUserId: user?.id ?? null,
      }),
    onSuccess: (saved) => {
      // Reflect the committed response immediately without recreating a signed-out user's cache.
      queryClient.setQueryData<Preferences>(
        preferenceKeys.user(user?.id),
        (current) => (current ? saved : undefined),
      );
      void queryClient.invalidateQueries({
        queryKey: preferenceKeys.user(user?.id),
      });
      // "mine" feeds depend on these preferences.
      void queryClient.invalidateQueries({
        queryKey: sessionKeys.mine(user?.id),
      });
    },
  });
}
