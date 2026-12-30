import type { ExplanationContent } from "@shared/schemas/explanations";
import { SITUATIONS, type Situation } from "@shared/situations";
import { fnv1a, lettersOnly } from "@shared/text";

/*
 * What goes where in the explanation (specs/16-personalization.md, "The session
 * page").
 */

/** The card "איך זה יכול להשפיע עליך?" of a group that the person chose. */
export type PersonalCard = {
  situation: Situation;
  connection: string;
  points: string[];
};

/**
 * `chosen` is what the person chose on this device. They get a card for each of
 * their groups, in the order of SITUATIONS: regular ones first, and then the
 * sensitive ones. Other groups aren't shown. Every point is on the page once,
 * where it comes first, so `general` has only what the cards don't.
 */
export function arrange(
  content: ExplanationContent,
  chosen: string[],
): { personal: PersonalCard[]; general: string[] } {
  const shown = new Set<string>();
  const notShownYet = (points: string[]) =>
    points.filter((point) => {
      const letters = lettersOnly(point);
      const isNew = !shown.has(letters);
      shown.add(letters);
      return isNew;
    });
  const personal = SITUATIONS.flatMap((situation) => {
    const saved = content.situations.find(({ id }) => id === situation.id);
    if (!saved || !chosen.includes(situation.id)) return [];
    const points = saved.points.length ? saved.points : content.points;
    const { connection } = saved;
    return [{ situation, connection, points: notShownYet(points) }];
  });
  return { personal, general: notShownYet(content.points) };
}

/**
 * The first of a list is chosen more, so the order is random. It depends only
 * on `visit`, a number that is drawn when the page opens, so the points don't
 * move when the explanation is loaded again.
 */
export function shuffled(points: string[], visit: number): string[] {
  const place = (point: string) => fnv1a(`${visit}${point}`);
  return [...points].sort((a, b) => (place(a) < place(b) ? -1 : 1));
}

/** The model often leaves the full stop out. */
export const withFullStop = (text: string) =>
  /[.!?…]["״”')]*$/.test(text) ? text : `${text}.`;
