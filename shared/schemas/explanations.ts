import { z } from "zod";
import { timestamp } from "./common";

/*
 * The plain-language explanation of a session (Track B).
 * GET /api/sessions/:id/explanation
 */

export const sessionExplanationSchema = z.object({
  session_id: z.number().int(),
  summary_he: z.string(),
  provider: z.string(),
  model: z.string().nullable(),
  generated_at: timestamp,
});

export type SessionExplanation = z.infer<typeof sessionExplanationSchema>;
