import { ISRAEL_TIME_ZONE } from "@shared/knesset";
import { LANG } from "./config";

/*
 * Dates are always SHOWN in Israel time, whatever the visitor's own time
 * zone: a session at 09:00 in Jerusalem is "09:00" for everyone.
 */

const dateTime = new Intl.DateTimeFormat(LANG, {
  timeZone: ISRAEL_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const longDate = new Intl.DateTimeFormat(LANG, {
  timeZone: ISRAEL_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** With the year, for things that may be old: "1 בדצמבר 2026" */
export function formatLongDate(iso: string): string {
  return longDate.format(new Date(iso));
}

/** e.g. "יום שלישי, 1 בדצמבר בשעה 09:00" */
export function formatSessionDate(iso: string): string {
  return dateTime.format(new Date(iso));
}
