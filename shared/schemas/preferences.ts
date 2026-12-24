import { z } from "zod";
import { knessetIdJson } from "./common";
import { topicIdSchema } from "./topics";

/*
 * "שלי" preferences (Track A): the committees and topics a user follows.
 *   GET /api/me/preferences
 *   PUT /api/me/preferences   (replaces both lists)
 */

export const preferencesSchema = z.object({
  committee_ids: z.array(z.number().int()),
  topic_ids: z.array(topicIdSchema),
});

const unique = <T>(values: T[]) => new Set(values).size === values.length;

export const updatePreferencesSchema = z.object({
  committee_ids: z
    .array(knessetIdJson)
    .max(100, "אפשר לבחור עד 100 ועדות")
    .refine(unique, "ועדה מופיעה יותר מפעם אחת"),
  topic_ids: z
    .array(topicIdSchema)
    .max(50, "יותר מדי נושאים")
    .refine(unique, "נושא מופיע יותר מפעם אחת"),
});

export type Preferences = z.infer<typeof preferencesSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
