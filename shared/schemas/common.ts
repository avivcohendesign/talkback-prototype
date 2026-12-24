import { z } from "zod";

/*
 * Small building blocks shared by the domain schemas. Owned by Phase 1;
 * change with care, every track depends on these.
 *
 * Messages are in Hebrew: they are shown to users next to the field.
 */

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;
const INVALID_ID = "מזהה לא תקין";

/**
 * A Knesset row id taken from the URL or the query string ("123", "-5").
 * Non-zero, because demo rows use NEGATIVE ids (D-21) and real ones are
 * positive. Zero is never valid.
 */
export const knessetIdParam = z.coerce
  .number({ error: INVALID_ID })
  .int(INVALID_ID)
  .min(INT32_MIN, INVALID_ID)
  .max(INT32_MAX, INVALID_ID)
  .refine((n) => n !== 0, INVALID_ID);

/** The same rule for an id sent as a JSON number (no coercion). */
export const knessetIdJson = z
  .number({ error: INVALID_ID })
  .int(INVALID_ID)
  .min(INT32_MIN, INVALID_ID)
  .max(INT32_MAX, INVALID_ID)
  .refine((n) => n !== 0, INVALID_ID);

/** A timestamp as the API returns it (ISO 8601 with an offset). */
export const timestamp = z.string();

/**
 * A query-string value that may appear once (`?a=1`) or many times
 * (`?a=1&a=2`). Always gives an array.
 */
export function repeatedParam<T extends z.ZodType>(item: T) {
  return z.preprocess(
    (value) =>
      value === undefined ? undefined : Array.isArray(value) ? value : [value],
    z.array(item).max(50, "יותר מדי ערכים").optional(),
  );
}
