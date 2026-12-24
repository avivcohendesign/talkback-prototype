import { z } from "zod";
import { knessetIdParam, timestamp } from "./common";

/*
 * Committees (Track A). Mirrors public.committees.
 */

export const committeeSchema = z.object({
  id: z.number().int(),
  knesset_num: z.number().int(),
  name: z.string(),
  type_id: z.number().int().nullable(),
  type_desc: z.string().nullable(),
  category_desc: z.string().nullable(),
  parent_committee_id: z.number().int().nullable(),
  start_date: timestamp.nullable(),
  finish_date: timestamp.nullable(),
  is_demo: z.boolean(),
});

/** GET /api/committees?knesset_num=26 */
export const committeeListQuerySchema = z.object({
  knesset_num: z.coerce
    .number({ error: "מספר כנסת לא תקין" })
    .int("מספר כנסת לא תקין")
    .positive("מספר כנסת לא תקין")
    .optional(),
});

/** /api/committees/:id. Negative ids are demo committees (D-21). */
export const committeeIdParamSchema = z.object({ id: knessetIdParam });

export type Committee = z.infer<typeof committeeSchema>;
export type CommitteeListQuery = z.infer<typeof committeeListQuerySchema>;
