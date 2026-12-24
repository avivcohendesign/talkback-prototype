/*
 * The X account to mention when someone shares a committee's report: the
 * committee's chair or the committee itself. Kept by hand, because the Knesset
 * API has no social accounts. Add only a verified account:
 *
 *     4192: "@example",
 *
 * Committee ids change with every Knesset, and chairs change more often. A
 * committee that isn't here is simply not mentioned.
 */
const HANDLES: Readonly<Record<number, string>> = {};

/** "@name", or null when there is none or it isn't a valid X username. */
export function committeeXHandle(
  committeeId: number,
  handles: Readonly<Record<number, string>> = HANDLES,
): string | null {
  const name = handles[committeeId]?.trim().replace(/^@/, "");
  return name && /^\w{1,15}$/.test(name) ? `@${name}` : null;
}
