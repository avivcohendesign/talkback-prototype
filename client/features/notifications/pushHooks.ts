import type { PushConfig } from "@shared/schemas/notifications";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useToast } from "../../components";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { disablePush, enablePush, readDevicePush } from "./push";

export const pushKeys = {
  config: (userId: string | undefined) =>
    ["private", "push-config", userId] as const,
  device: (userId: string | undefined) =>
    ["private", "push-device", userId] as const,
};

export const devicePushOptions = (
  queryClient: QueryClient,
  userId: string | undefined,
) =>
  queryOptions({
    queryKey: pushKeys.device(userId),
    queryFn: async () => {
      const config = await queryClient.ensureQueryData({
        queryKey: pushKeys.config(userId),
        queryFn: () =>
          api<PushConfig>("/api/me/push-config", {
            expectedUserId: userId ?? null,
          }),
      });
      return readDevicePush(userId!, config);
    },
    // The permission can change in the browser's settings at any time.
    refetchOnWindowFocus: "always",
    enabled: Boolean(userId),
  });

/** Whether push is on for this person on this device, or why it can't be. */
export function useDevicePush() {
  const { user } = useAuth();
  return useQuery(devicePushOptions(useQueryClient(), user?.id));
}

const SAVE_FAILED = "לא הצלחנו לשמור את השינוי, נסו שוב";

/** Call `mutate(publicKey)` only from a click. See enablePush(). */
export function useEnablePush() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["private", "enable-push", user?.id],
    networkMode: "always",
    mutationFn: (publicKey: string) => enablePush(user!.id, publicKey),
    onSuccess: (result) => {
      if (result === "enabled")
        toast.add({ title: "ההתראות הופעלו במכשיר זה", type: "success" });
    },
    onError: () => toast.add({ title: SAVE_FAILED, type: "error" }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: pushKeys.device(user?.id) }),
  });
}

export function useDisablePush() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["private", "disable-push", user?.id],
    networkMode: "always",
    mutationFn: () => disablePush(user!.id),
    onSuccess: () =>
      toast.add({ title: "ההתראות כובו במכשיר זה", type: "success" }),
    onError: () => toast.add({ title: SAVE_FAILED, type: "error" }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: pushKeys.device(user?.id) }),
  });
}
