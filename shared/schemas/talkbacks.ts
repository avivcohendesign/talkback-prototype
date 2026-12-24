import { z } from "zod";
import { TALKBACK_MAX_LENGTH, TALKBACK_MIN_LENGTH } from "../participation";
import { knessetIdJson, knessetIdParam, timestamp } from "./common";
import { voteValueSchema } from "./votes";

/*
 * Talkbacks (Track C): everything a citizen writes on a session (D-11).
 *
 * PRIVACY (D-12, D-13): the public shape has NO author_id, email, name or any
 * other per-author identifier. Every author is shown as "אזרח/ית". Which
 * talkbacks are "mine" comes only from the authenticated
 * GET /api/talkbacks/mine.
 */

export const talkbackSchema = z.object({
  id: z.uuid(),
  session_id: z.number().int(),
  body: z.string(),
  support_count: z.number().int(),
  oppose_count: z.number().int(),
  unsure_count: z.number().int(),
  /** support_count - oppose_count (D-15). */
  score: z.number().int(),
  created_at: timestamp,
});

/** The response of GET /api/sessions/:id/talkbacks. */
export const sessionTalkbacksSchema = z.object({
  /** The server's switch for posting AND voting. Logged-out readers need it too. */
  posting_enabled: z.boolean(),
  talkbacks: z.array(talkbackSchema),
});

/** Also the API's answer when only the database finds the body too short. */
export const TALKBACK_TOO_SHORT = `ההצעה קצרה מדי. יש לכתוב לפחות ${TALKBACK_MIN_LENGTH} תווים`;

/**
 * POST /api/talkbacks. `session_id` is a NON-ZERO int, like
 * sessionIdParamSchema, so demo sessions (negative ids) accept talkbacks
 * during the MVP (D-21).
 */
export const createTalkbackSchema = z.object({
  session_id: knessetIdJson,
  body: z
    .string({ error: "יש לכתוב הצעה" })
    .trim()
    .min(TALKBACK_MIN_LENGTH, TALKBACK_TOO_SHORT)
    .max(
      TALKBACK_MAX_LENGTH,
      `ההצעה ארוכה מדי. אפשר לכתוב עד ${TALKBACK_MAX_LENGTH} תווים`,
    ),
});

/** /api/talkbacks/:id */
export const talkbackIdParamSchema = z.object({
  id: z.uuid("מזהה הצעה לא תקין"),
});

/** GET /api/talkbacks/mine?session_id= */
export const myParticipationQuerySchema = z.object({
  session_id: knessetIdParam,
});

/** The response of GET /api/talkbacks/mine. */
export const myParticipationSchema = z.object({
  talkback_ids: z.array(z.uuid()),
  votes: z.array(z.object({ talkback_id: z.uuid(), vote: voteValueSchema })),
});

export type Talkback = z.infer<typeof talkbackSchema>;
export type SessionTalkbacks = z.infer<typeof sessionTalkbacksSchema>;
export type CreateTalkbackInput = z.infer<typeof createTalkbackSchema>;
export type MyParticipation = z.infer<typeof myParticipationSchema>;
