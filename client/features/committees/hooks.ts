import type { Committee } from "@shared/schemas/committees";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * /api/committees from the browser. Owner: Track A.
 * Public: works without a login.
 */

export const committeeKeys = {
  all: ["committees"] as const,
  list: () => ["committees", "list"] as const,
  one: (id: number) => ["committees", id] as const,
};

/** The current Knesset's committees. */
export function useCommittees() {
  return useQuery({
    queryKey: committeeKeys.list(),
    queryFn: () => api<Committee[]>("/api/committees"),
  });
}

/** One committee. Pass `undefined` while you don't have a valid id yet. */
export function useCommittee(id: number | undefined) {
  return useQuery({
    queryKey: committeeKeys.one(id ?? 0),
    queryFn: () => api<Committee>(`/api/committees/${id}`),
    enabled: id !== undefined,
  });
}
