import {
  NOTIFICATIONS_PAGE_SIZE,
  type NotificationItem,
  type NotificationPreferences,
  type NotificationsListResponse,
} from "@shared/schemas/notifications";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useToast } from "../../components";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

/*
 * /api/me/notifications and /api/me/notification-preferences from the browser
 * (specs/14-notifications.md). Owner: Track C. All need a login, and are kept
 * under "private", which is cleared when the account changes.
 */

export const notificationKeys = {
  list: (userId: string | undefined) =>
    ["private", "notifications", userId, "list"] as const,
  preferences: (userId: string | undefined) =>
    ["private", "notification-preferences", userId] as const,
};

const MINUTE = 60_000;

/** The list, newest first. The first page also has the unread count. */
export function useNotifications() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: notificationKeys.list(user?.id),
    queryFn: ({ signal, pageParam }) =>
      api<NotificationsListResponse>(
        `/api/me/notifications?limit=${NOTIFICATIONS_PAGE_SIZE}&offset=${pageParam}`,
        { signal, expectedUserId: user?.id ?? null },
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.has_more ? pages.length * NOTIFICATIONS_PAGE_SIZE : undefined,
    staleTime: MINUTE,
    refetchOnWindowFocus: true,
    // Stops by itself while the tab is in the background.
    refetchInterval: 2 * MINUTE,
    enabled: Boolean(user),
  });
}

/**
 * Changes a loaded query at once, and gives a way back for when saving fails.
 * It never creates a query: the person may have signed out meanwhile.
 */
function useOptimisticChange<T>(queryKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  return {
    async change(changed: (data: T) => T) {
      // An answer on its way would undo the change.
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData<T>(queryKey);
      if (before !== undefined)
        queryClient.setQueryData<T>(queryKey, changed(before));
      return { before };
    },
    undo(before: T | undefined) {
      queryClient.setQueryData<T>(queryKey, (now) =>
        now === undefined ? undefined : before,
      );
    },
    refresh: () => void queryClient.invalidateQueries({ queryKey }),
  };
}

type Pages = InfiniteData<NotificationsListResponse>;

/** Marks one notification as read, or all of them with `"all"`. */
export function useMarkRead() {
  const { user } = useAuth();
  const toast = useToast();
  const list = useOptimisticChange<Pages>(notificationKeys.list(user?.id));
  return useMutation({
    mutationKey: ["private", "mark-notification-read", user?.id],
    // Offline, fail at once instead of waiting silently.
    networkMode: "always",
    mutationFn: (target: NotificationItem | "all") =>
      api<void>(
        target === "all"
          ? "/api/me/notifications/read-all"
          : `/api/me/notifications/${target.id}/read`,
        { method: "POST", expectedUserId: user?.id ?? null },
      ),
    onMutate: (target) =>
      list.change(({ pages, ...rest }) => ({
        ...rest,
        pages: pages.map((page) => ({
          ...page,
          unread_count:
            target === "all"
              ? 0
              : Math.max(0, page.unread_count - Number(!target.is_read)),
          items: page.items.map((item) =>
            target === "all" || item.id === target.id
              ? { ...item, is_read: true }
              : item,
          ),
        })),
      })),
    onError: (_error, _target, context) => {
      if (context) list.undo(context.before);
      toast.add({
        title: "לא הצלחנו לסמן כנקרא, נסו שוב",
        type: "error",
      });
    },
    onSettled: list.refresh,
  });
}

export function useNotificationPreferences() {
  const { user } = useAuth();
  return useQuery({
    queryKey: notificationKeys.preferences(user?.id),
    queryFn: ({ signal }) =>
      api<NotificationPreferences>("/api/me/notification-preferences", {
        signal,
        expectedUserId: user?.id ?? null,
      }),
    enabled: Boolean(user),
  });
}

export function useUpdateNotificationPreferences() {
  const { user } = useAuth();
  const toast = useToast();
  const saved = useOptimisticChange<NotificationPreferences>(
    notificationKeys.preferences(user?.id),
  );
  return useMutation({
    mutationKey: ["private", "update-notification-preferences", user?.id],
    networkMode: "always",
    mutationFn: (preferences: NotificationPreferences) =>
      api<NotificationPreferences>("/api/me/notification-preferences", {
        method: "PUT",
        body: preferences,
        expectedUserId: user?.id ?? null,
      }),
    onMutate: (preferences) => saved.change(() => preferences),
    onSuccess: () =>
      toast.add({ title: "הגדרות ההתראות עודכנו", type: "success" }),
    onError: (_error, _preferences, context) => {
      if (context) saved.undo(context.before);
      toast.add({
        title: "לא הצלחנו לשמור את השינוי, נסו שוב",
        type: "error",
      });
    },
    onSettled: saved.refresh,
  });
}
