import type { Topic } from "@shared/schemas/topics";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

/*
 * /api/topics from the browser. Owner: Track B.
 * The curated list (D-17) rarely changes, so it is kept for a long time.
 */

export const topicKeys = {
  all: ["topics"] as const,
};

export function useTopics() {
  return useQuery({
    queryKey: topicKeys.all,
    queryFn: () => api<Topic[]>("/api/topics"),
    staleTime: 60 * 60_000,
  });
}
