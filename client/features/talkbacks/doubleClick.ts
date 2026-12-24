/** Only for presses without a click count. Shorter than a change of mind. */
const DOUBLE_PRESS_MS = 500;

/** The parts of a click event this needs. */
export type Press = { detail: number; timeStamp: number };

/**
 * Is this press the second half of a double click? `previous` is the last
 * press of the same button.
 *
 * For a button that toggles: when the first press is answered before the
 * second one, the second would undo it.
 *
 * `detail` is the browser's count of quick clicks, and follows the user's own
 * double-click speed. When there is a count, it decides: two quick clicks that
 * the browser counts separately are two clicks. Key presses have none (0), so
 * only for them the time decides.
 */
export function isDoubleClick(
  press: Press,
  previous: Press | undefined,
): boolean {
  if (press.detail > 0) return press.detail > 1;
  return (
    previous !== undefined &&
    press.timeStamp - previous.timeStamp < DOUBLE_PRESS_MS
  );
}
