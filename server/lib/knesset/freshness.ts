import { ISRAEL_TIME_ZONE } from "@shared/knesset";

const israelHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: ISRAEL_TIME_ZONE,
  hour: "2-digit",
  hourCycle: "h23",
});
const hour = 3_600_000;
const minute = 60_000;

export function snapshotFreshness(
  lastSuccess: string | null,
  now: Date,
  configured?: string,
) {
  const threshold = /^(?:[1-9]|1\d|2[0-4])$/.test(configured ?? "")
    ? Number(configured)
    : 3;
  const last = lastSuccess ? Date.parse(lastSuccess) : NaN;
  if (!Number.isFinite(last)) {
    return {
      status: "stale" as const,
      last_success_at: null,
      age_minutes: null,
    };
  }

  let missed = 0;
  // Hourly at :07, with 15 minutes for delivery and completion. In Israel
  // both current UTC offsets are whole hours; the Intl check handles DST.
  let slot =
    Math.floor((now.getTime() - 22 * minute) / hour) * hour + 7 * minute;
  while (slot > last && missed < threshold) {
    const localHour = Number(israelHour.format(new Date(slot)));
    if (localHour >= 6 && localHour <= 23) missed++;
    slot -= hour;
  }
  return {
    status: missed >= threshold ? ("stale" as const) : ("fresh" as const),
    last_success_at: new Date(last).toISOString(),
    age_minutes: Math.max(0, Math.floor((now.getTime() - last) / minute)),
  };
}
