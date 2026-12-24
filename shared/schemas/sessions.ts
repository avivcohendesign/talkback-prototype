import { z } from "zod";
import { knessetIdParam, repeatedParam, timestamp } from "./common";
import { reportStatusSchema } from "./report";
import { topicIdSchema } from "./topics";

/*
 * Committee sessions and their agenda items (Track A).
 *
 * The public shape never includes `is_classified`: classified sessions are
 * never returned at all (S-4). `source_url` is computed by
 * sessionSourceUrl() in shared/knesset.ts, and is null for demo sessions.
 */

/** What changed after the first sync (D-20). */
export const changedFieldSchema = z.enum(["starts_at", "location", "agenda"]);

export const sessionSchema = z.object({
  id: z.number().int(),
  committee_id: z.number().int(),
  committee_name: z.string(),
  knesset_num: z.number().int(),
  number: z.number().int().nullable(),
  starts_at: timestamp,
  finished_at: timestamp.nullable(),
  location: z.string().nullable(),
  /** Keeps its \n line breaks. Render with `white-space: pre-line`. */
  note: z.string().nullable(),
  knesset_status_id: z.number().int(),
  is_cancelled: z.boolean(),
  is_demo: z.boolean(),
  change_state: z.enum(["none", "updated"]),
  changed_fields: z.array(changedFieldSchema),
  changed_at: timestamp.nullable(),
  source_url: z.url().nullable(),
  /** Set once the committee report is locked. Participation is closed then. */
  report_status: reportStatusSchema.nullable().default(null),
});

export const sessionItemSchema = z.object({
  id: z.number().int(),
  item_id: z.number().int(),
  ordinal: z.number().int(),
  name: z.string(),
  item_type_id: z.number().int(),
  item_status_id: z.number().int().nullable(),
  /** Set when the item was removed from the agenda (D-20). */
  removed_at: timestamp.nullable(),
});

/** GET /api/sessions. An active agenda preview may be included. */
export const sessionListItemSchema = sessionSchema.extend({
  agenda: z.array(sessionItemSchema).optional(),
  topic_ids: z.array(topicIdSchema).default([]),
});

/** GET /api/sessions/:id */
export const sessionDetailSchema = sessionSchema.extend({
  items: z.array(sessionItemSchema),
});

const dateOnly = z.iso.date("תאריך לא תקין");

/** GET /api/sessions?from=&to=&committee_id=&topic_id=&mine= */
export const sessionListQuerySchema = z
  .object({
    /** Israel-time date (YYYY-MM-DD), inclusive. */
    from: dateOnly.optional(),
    /** Israel-time date (YYYY-MM-DD), inclusive. */
    to: dateOnly.optional(),
    committee_id: repeatedParam(knessetIdParam),
    topic_id: repeatedParam(topicIdSchema),
    /** Only my committees and topics. Needs a login to mean anything. */
    mine: z.stringbool({ error: "ערך לא תקין" }).optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: "תאריך הסיום חייב להיות אחרי תאריך ההתחלה",
    path: ["to"],
  });

/**
 * /api/sessions/:id (and everything under it). NON-ZERO, because demo
 * sessions have negative ids (D-21).
 */
export const sessionIdParamSchema = z.object({ id: knessetIdParam });

export type ChangedField = z.infer<typeof changedFieldSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type SessionListItem = z.infer<typeof sessionListItemSchema>;
export type SessionItem = z.infer<typeof sessionItemSchema>;
export type SessionDetail = z.infer<typeof sessionDetailSchema>;
export type SessionListQuery = z.infer<typeof sessionListQuerySchema>;
