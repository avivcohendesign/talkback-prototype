import type { SessionReport } from "@shared/schemas/report";

/* The report page's wording that depends on data. */

/**
 * "to the committee", by how its name starts: "ועדת הכספים" gives
 * "לוועדת הכספים", and "הוועדה לביטחון לאומי" gives "לוועדה לביטחון לאומי".
 */
export function toCommittee(name: string): string {
  const committee = name.trim();
  if (/^הוו?עדה/.test(committee)) return committee.replace(/^הוו?/, "לוו");
  if (/^ועד/.test(committee)) return `לו${committee}`;
  return `לוועדת ${committee}`;
}

/** "in the committee": "בוועדת הכספים". */
export const inCommittee = (name: string) => `ב${toCommittee(name).slice(1)}`;

const counted = (n: number, one: string, two: string, many: string) =>
  n === 1 ? one : n === 2 ? two : `${n} ${many}`;

/** "3 ימים ו-5 שעות", and "05:12:09" on the last day. */
export function countdownText(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  if (days) {
    const left = counted(days, "יום", "יומיים", "ימים");
    if (!hours) return left;
    return `${left} ו${hours > 2 ? "-" : ""}${counted(hours, "שעה", "שעתיים", "שעות")}`;
  }
  return [hours, Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/** What the locked report says to someone who took part. */
export function partnershipText({
  viewer,
  session,
  participants_count: people,
}: SessionReport): string | null {
  const committee = toCommittee(session.committee_name);
  switch (viewer?.role_tier) {
    case "authored_in_top5":
      return `הנקודה שכתבת נכנסה לדו״ח ${committee}${people > 1 ? ` — יחד עם עוד ${people - 1} אזרחים` : ""} ✓`;
    case "supported_in_top5":
      return `נקודה שתמכת בה נכנסה ל-5 המובילות בדו״ח ${committee} — יחד עם ${people} אזרחים ✓`;
    case "participated_only":
      return `היית חלק מקביעת סדר היום ${committee} — ${people} אזרחים השתתפו בדו״ח לוועדה`;
    default:
      return null;
  }
}

function shorten(text: string, max: number): string {
  const characters = [...text.replace(/\s+/g, " ").trim()];
  return characters.length > max
    ? `${characters.slice(0, max - 1).join("")}…`
    : characters.join("");
}

/** Opens X with a post to edit. Mentions an account only when one is known. */
export function postOnXUrl(report: SessionReport, reportUrl: string): string {
  const { session, top, committee_x_handle: handle } = report;
  const text = [
    `הנקודה המובילה בדו״ח האזרחים ${shorten(toCommittee(session.committee_name), 80)}:`,
    `"${shorten(top[0]?.text ?? "", 120)}"`,
    ...(handle ? [handle] : []),
  ].join(" ");
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(reportUrl)}`;
}
