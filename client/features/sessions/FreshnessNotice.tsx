import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";

export function FreshnessNotice() {
  const query = useQuery({
    queryKey: ["snapshot-freshness"],
    queryFn: ({ signal }) =>
      api<{ status: "fresh" | "stale" }>("/api/freshness", { signal }),
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
  if (query.isError)
    return <p role="status">לא ניתן לבדוק כרגע אם סדרי היום מעודכנים.</p>;
  if (query.data?.status === "stale")
    return (
      <p role="status">
        ייתכן שסדרי היום אינם מעודכנים. מומלץ לבדוק באתר הכנסת.
      </p>
    );
  return null;
}
