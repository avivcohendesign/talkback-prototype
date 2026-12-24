import { z } from "zod";

/*
 * Topics (Track B). A closed, curated list inserted by the foundation
 * migration (D-17). Slugs are stable and never renamed.
 */

/** A topic slug, same rule as the DB check: ^[a-z][a-z0-9-]*$ */
export const topicIdSchema = z
  .string({ error: "נושא לא תקין" })
  .max(64, "נושא לא תקין")
  .regex(/^[a-z][a-z0-9-]*$/, "נושא לא תקין");

export const topicSchema = z.object({
  id: topicIdSchema,
  name_he: z.string(),
  sort_order: z.number().int(),
});

export type Topic = z.infer<typeof topicSchema>;
