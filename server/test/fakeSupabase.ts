/*
 * A tiny in-memory stand-in for the Supabase client, for route tests.
 * It supports only what the routes use: from().select().eq().order()
 * .limit().range().maybeSingle(), insert(), update(), upsert() and delete() with
 * a returned selection, an exact count, and awaiting the query directly.
 *
 *     vi.mock("../lib/supabase", () => ({ createAdminClient: () => fake }));
 */

type Row = Record<string, unknown>;
type DbError = { code?: string; message: string };
/** Stands in for defaults and triggers: gives the stored row, or an error. */
type OnInsert = (table: string, row: Row) => Row | { error: DbError };
/**
 * Stands in for the triggers on upsert() and delete(), once per row. `before`
 * is missing for a new row and `after` for a deleted one. Returning an error
 * stops the write.
 */
type OnWrite = (
  table: string,
  change: { before?: Row; after?: Row },
) => DbError | undefined;

export type FakeSupabase = ReturnType<typeof createFakeSupabase>;

export function createFakeSupabase(
  tables: Record<string, Row[]>,
  onInsert: OnInsert = (_table, row) => row,
  onWrite: OnWrite = () => undefined,
  /** Stands in for other database functions. Throwing is a database error. */
  onRpc?: (name: string, args: Row) => unknown,
) {
  const rpc = async (name: string, args: Row) => {
    if (onRpc && name !== "explanation_source") {
      try {
        return { data: onRpc(name, args), error: null };
      } catch (error) {
        return { data: null, error: error as DbError };
      }
    }
    if (name !== "explanation_source") throw new Error("Unexpected RPC");
    const row = tables.sessions.find(
      (session) => session.id === args.p_session,
    );
    if (!row?.snapshot_public || row.is_classified || row.is_cancelled) {
      return { data: null, error: null };
    }
    return {
      data: {
        committee_name: (row.committees as { name: string }).name,
        starts_at: row.starts_at,
        items: (row.session_items as Row[]).map((item) => ({
          name: item.name,
          itemTypeId: item.item_type_id,
        })),
      },
      error: null,
    };
  };
  /** Every query made, for assertions: table, columns and the eq filters. */
  const queries: {
    table: string;
    filters: [string, unknown][];
    selection?: string;
  }[] = [];

  function from(table: string) {
    const record: (typeof queries)[number] = { table, filters: [] };
    queries.push(record);
    let first = 0;
    let max = Infinity;
    let selection = "";
    let counting = false;
    let deleting = false;
    let changes: Row | undefined;
    let inserted: ReturnType<OnInsert> | undefined;
    let upserted: { row: Row; keys: string[] } | undefined;
    const orders: { column: string; ascending: boolean }[] = [];
    const guards: ((row: Row) => boolean)[] = [];

    const result = (): {
      data: Row[] | null;
      error: DbError | null;
      count: number | null;
    } => {
      if (inserted) {
        if ("error" in inserted)
          return { data: null, error: inserted.error as DbError, count: null };
        (tables[table] ??= []).push(inserted);
        return { data: [inserted], error: null, count: null };
      }
      if (upserted) {
        const { row, keys } = upserted;
        const stored = (tables[table] ??= []);
        const before = stored.find((r) => keys.every((k) => r[k] === row[k]));
        const after = { ...before, ...row };
        const error = onWrite(table, { before, after });
        if (error) return { data: null, error, count: null };
        if (before) stored[stored.indexOf(before)] = after;
        else stored.push(after);
        return { data: [after], error: null, count: null };
      }
      const rows = (tables[table] ?? []).filter(
        (row) =>
          record.filters.every(([col, val]) => row[col] === val) &&
          guards.every((guard) => guard(row)),
      );
      if (changes) for (const row of rows) Object.assign(row, changes);
      if (deleting) {
        for (const before of rows) {
          const error = onWrite(table, { before });
          if (error) return { data: null, error, count: null };
        }
        tables[table] = (tables[table] ?? []).filter(
          (row) => !rows.includes(row),
        );
      }
      rows.sort((a, b) => {
        for (const { column, ascending } of orders) {
          const [x, y] = [a[column] as string, b[column] as string];
          if (x !== y) return x < y === ascending ? -1 : 1;
        }
        return 0;
      });
      // One-to-one embeds: an object or null, from their own table.
      const embeds = ["session_reports", "report_deliveries"].filter(
        (name) => table === "sessions" && selection.includes(`${name}(`),
      );
      const embedded = (row: Row) => ({
        ...row,
        ...Object.fromEntries(
          embeds.map((name) => [
            name,
            tables[name]?.find((r) => r.session_id === row.id) ?? null,
          ]),
        ),
      });
      return {
        data: rows.slice(first, first + max).map(embedded),
        error: null,
        count: counting ? rows.length : null,
      };
    };

    const builder = {
      select: (columns: string, options?: { count: "exact"; head: true }) => {
        counting = options?.count === "exact";
        selection = columns;
        record.selection = columns;
        return builder;
      },
      insert: (row: Row) => {
        inserted = onInsert(table, row);
        return builder;
      },
      upsert: (row: Row, { onConflict }: { onConflict: string }) => {
        upserted = { row, keys: onConflict.split(",") };
        return builder;
      },
      update: (row: Row) => {
        changes = row;
        return builder;
      },
      delete: () => {
        deleting = true;
        return builder;
      },
      order: (column: string, { ascending = true } = {}) => {
        orders.push({ column, ascending });
        return builder;
      },
      overrideTypes: () => builder,
      is: () => builder,
      not: (column: string, operator: string, value: unknown) => {
        if (operator !== "is") throw new Error("Unexpected filter");
        guards.push((row) => (row[column] ?? null) !== value);
        return builder;
      },
      or: (filter: string) => {
        if (filter !== "is_demo.eq.true,snapshot_public.eq.true")
          throw new Error("Unexpected OR");
        guards.push(
          (row) => row.is_demo === true || row.snapshot_public === true,
        );
        return builder;
      },
      in: (column: string, values: unknown[]) => {
        if (column === "matching_topics.topic_id") {
          if (
            !selection.includes(
              "matching_topics:session_topics!inner(topic_id)",
            ) ||
            !selection.includes(",session_topics(topic_id)")
          )
            throw new Error("Expected separate matching and full topic embeds");
          guards.push((row) =>
            (row.session_topics as Row[]).some((topic) =>
              values.includes(topic.topic_id),
            ),
          );
          return builder;
        }
        guards.push((row) => values.includes(row[column]));
        return builder;
      },
      gte: (column: string, value: string) => {
        guards.push((row) => String(row[column]) >= value);
        return builder;
      },
      gt: (column: string, value: string) => {
        guards.push((row) => String(row[column]) > value);
        return builder;
      },
      lt: (column: string, value: string) => {
        guards.push((row) => String(row[column]) < value);
        return builder;
      },
      eq: (column: string, value: unknown) => {
        if (column === "talkbacks.session_id") {
          // Without !inner, the real filter would keep every row.
          if (!selection.includes("talkbacks!inner(session_id)"))
            throw new Error("Expected an inner join on talkbacks");
          guards.push((row) =>
            (tables.talkbacks ?? []).some(
              (t) => t.id === row.talkback_id && t.session_id === value,
            ),
          );
          return builder;
        }
        record.filters.push([column, value]);
        return builder;
      },
      limit: (n: number) => {
        max = n;
        return builder;
      },
      range: (from: number, to: number) => {
        first = from;
        max = to - from + 1;
        return builder;
      },
      maybeSingle: () => {
        const { data, error } = result();
        const row = { data: data?.[0] ?? null, error };
        return Object.assign(Promise.resolve(row), {
          overrideTypes: () => Promise.resolve(row),
        });
      },
      single: () => builder.maybeSingle(),
      then: <T>(resolve: (value: ReturnType<typeof result>) => T) =>
        Promise.resolve(result()).then(resolve),
    };
    return builder;
  }

  return { from, rpc, queries };
}
