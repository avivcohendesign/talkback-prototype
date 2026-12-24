import { addDays, israelToday } from "@shared/knesset";

export function defaultFeedFilters() {
  const from = israelToday();
  // The API includes both endpoints of the rolling week.
  return {
    from,
    to: addDays(from, 6),
    committee: "",
    topicIds: [] as string[],
  };
}
