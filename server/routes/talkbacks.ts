import {
  isParticipationOpen,
  MAX_TALKBACKS_PER_DAY,
  MAX_TALKBACKS_PER_SESSION,
  PARTICIPATION_ERROR,
} from "@shared/participation";
import { sessionIdParamSchema } from "@shared/schemas/sessions";
import {
  createTalkbackSchema,
  myParticipationQuerySchema,
  myParticipationSchema,
  TALKBACK_TOO_SHORT,
  talkbackIdParamSchema,
  talkbackSchema,
  type MyParticipation,
  type SessionTalkbacks,
} from "@shared/schemas/talkbacks";
import { castVoteSchema } from "@shared/schemas/votes";
import { Hono, type Context } from "hono";
import { z } from "zod";
import type { AppEnv, Bindings } from "../env";
import { isOffensive } from "../lib/contentFilter";
import { fail, failValidation, validate } from "../lib/errors";
import { notifyIfInTop5 } from "../lib/notifications/create";
import { createAdminClient } from "../lib/supabase";
import { ensurePublicSession, findPublicSession } from "../lib/visibility";

/*
 * Talkbacks and votes. Owner: Track C. Two routers in one file:
 *
 *   sessionTalkbacks  PUBLIC  mounted at /api/sessions/:id/talkbacks
 *   talkbacks         AUTH    mounted at /api/talkbacks (below requireAuth)
 *
 * PRIVACY (D-12/D-13): public responses NEVER include author_id, an email,
 * or any other per-author identifier. List talkback columns explicitly.
 * Never log the text, or a database error's details: they can quote the row,
 * with the text or a voter's id in it.
 *
 * Rules (D-14/D-16), checked here first for a friendly error; the DB
 * triggers are the backstop and raise the same codes as their message:
 *   - 409 participation_closed: session cancelled, less than 2 hours before
 *     the start, or its report is locked (classified -> 404). Also for DELETE.
 *   - 409 limit_reached: 4th talkback by the same user on one session
 *   - 403 own_talkback: voting on your own talkback
 *   - 403 forbidden: deleting someone else's talkback (missing -> 404)
 *   - DELETE /:id/vote with no vote -> 204 (idempotent)
 *   - The counts change only through the trigger on talkback_votes (D-6).
 *   - No PATCH: talkbacks are immutable.
 *
 * Only here, not in the database: the posting and voting switch
 * (TALKBACK_WRITE), the content filter and the daily limit. See
 * specs/10-session-suggestions.md and specs/11-session-voting.md.
 */

const talkbackColumns =
  "id,session_id,body,support_count,oppose_count,unsure_count,score,created_at";
const DAY_MS = 24 * 60 * 60 * 1000;
const windowColumns = "is_cancelled,starts_at,session_reports(session_id)";
const windowSchema = z
  .object({
    is_cancelled: z.boolean(),
    starts_at: z.string(),
    session_reports: z.object({ session_id: z.number() }).nullable(),
  })
  .transform(({ session_reports, ...window }) => ({
    ...window,
    has_report: session_reports !== null,
  }));

/** Released separately, for posting and voting. Only "true" means on. */
function postingEnabled(env: Pick<Bindings, "TALKBACK_WRITE">): boolean {
  return env.TALKBACK_WRITE === "true";
}

const failBody = (c: Context, message: string) =>
  failValidation(c, { issues: [{ path: ["body"], message }] });

const failClosed = (c: Context) =>
  fail(
    c,
    409,
    PARTICIPATION_ERROR.CLOSED,
    "ההשתתפות בישיבה הזו כבר נסגרה, ולכן אי אפשר לשלוח הצעות.",
  );

const failDeleteClosed = (c: Context) =>
  fail(
    c,
    409,
    PARTICIPATION_ERROR.CLOSED,
    "ההשתתפות בישיבה הזו כבר נסגרה, ולכן אי אפשר למחוק הצעות.",
  );

const failPosting = (c: Context) =>
  fail(c, 500, "database_error", "לא הצלחנו לפרסם את ההצעה. אפשר לנסות שוב.");

const failVoteClosed = (c: Context) =>
  fail(
    c,
    409,
    PARTICIPATION_ERROR.CLOSED,
    "ההשתתפות בישיבה הזו כבר נסגרה, ולכן אי אפשר להצביע או לשנות הצבעה.",
  );

const failOwnTalkback = (c: Context) =>
  fail(c, 403, PARTICIPATION_ERROR.OWN_TALKBACK, "אי אפשר להצביע על הצעה שלך.");

const failVote = (c: Context) =>
  fail(c, 500, "database_error", "לא הצלחנו לשמור את ההצבעה. אפשר לנסות שוב.");

/**
 * The suggestion a vote is about. Either its author and whether its session is
 * open, or the answer to send: 404 when the public can't see it, or 500.
 */
async function findVoteTarget(
  c: Context<AppEnv>,
  db: ReturnType<typeof createAdminClient>,
  id: string,
) {
  const talkback = await db
    .from("talkbacks")
    .select("session_id,author_id")
    .eq("id", id)
    .maybeSingle();
  if (talkback.error) return { response: failVote(c) };
  const missing = () => fail(c, 404, "not_found", "Suggestion not found.");
  if (!talkback.data) return { response: missing() };

  const session = await findPublicSession(
    db,
    c.env,
    talkback.data.session_id,
    windowColumns,
  );
  if (session.error) return { response: failVote(c) };
  if (!session.data) return { response: missing() };
  const window = windowSchema.safeParse(session.data);
  if (!window.success) return { response: failVote(c) };
  return {
    isMine: talkback.data.author_id === c.get("user").id,
    isOpen: isParticipationOpen(window.data),
  };
}

/**
 * Finishes `task`, which must not throw, without holding up the answer. Tests
 * have no execution context (Hono throws), so there it's simply awaited.
 */
async function afterResponse(c: Context, task: Promise<void>) {
  try {
    c.executionCtx.waitUntil(task);
  } catch {
    await task;
  }
}

/**
 * The answer to a vote write. The trigger checks again, and catches a session
 * that closed after the check in the route.
 */
function voteResult(
  c: Context,
  error: { code?: string; message: string } | null,
) {
  if (!error) return c.body(null, 204);
  if (error.message === PARTICIPATION_ERROR.CLOSED) return failVoteClosed(c);
  if (error.message === PARTICIPATION_ERROR.OWN_TALKBACK)
    return failOwnTalkback(c);
  console.error("vote write failed", { code: error.code });
  return failVote(c);
}

/** GET /api/sessions/:id/talkbacks - every talkback, in D-15 order. */
export const sessionTalkbacks = new Hono<AppEnv>().get(
  "/",
  validate("param", sessionIdParamSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const hidden = await ensurePublicSession(c, id);
    if (hidden) return hidden;
    const { data, error } = await createAdminClient(c.env)
      .from("talkbacks")
      .select(talkbackColumns)
      .eq("session_id", id)
      .order("score", { ascending: false })
      .order("support_count", { ascending: false })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    const parsed = talkbackSchema.array().safeParse(data);
    if (error || !parsed.success)
      return fail(c, 500, "database_error", "Could not load suggestions.");
    return c.json({
      posting_enabled: postingEnabled(c.env),
      talkbacks: parsed.data,
    } satisfies SessionTalkbacks);
  },
);

export const talkbacks = new Hono<AppEnv>()

  // POST /api/talkbacks - { session_id, body }. author_id comes from the
  // verified token, never from the body. The order of the checks is in the spec.
  .post("/", validate("json", createTalkbackSchema), async (c) => {
    const { session_id, body } = c.req.valid("json");
    const author_id = c.get("user").id;

    if (!postingEnabled(c.env))
      return fail(
        c,
        503,
        PARTICIPATION_ERROR.POSTING_DISABLED,
        "שליחת הצעות עדיין לא פתוחה.",
      );

    const db = createAdminClient(c.env);
    const session = await findPublicSession(
      db,
      c.env,
      session_id,
      windowColumns,
    );
    if (session.error) return failPosting(c);
    if (!session.data) return fail(c, 404, "not_found", "Session not found.");
    const window = windowSchema.safeParse(session.data);
    if (!window.success) return failPosting(c);
    if (!isParticipationOpen(window.data)) return failClosed(c);

    if (isOffensive(body))
      return failBody(c, "ההצעה כוללת מילים פוגעניות. יש לנסח אותה מחדש.");

    const recent = await db
      .from("talkbacks")
      .select("id", { count: "exact", head: true })
      .eq("author_id", author_id)
      .gt("created_at", new Date(Date.now() - DAY_MS).toISOString());
    if (recent.error || recent.count === null) return failPosting(c);
    if (recent.count >= MAX_TALKBACKS_PER_DAY)
      return fail(
        c,
        429,
        PARTICIPATION_ERROR.DAILY_LIMIT,
        `שלחת ${MAX_TALKBACKS_PER_DAY} הצעות ב־24 השעות האחרונות. אפשר לנסות שוב מאוחר יותר.`,
      );

    const { data, error } = await db
      .from("talkbacks")
      .insert({ session_id, author_id, body })
      .select(talkbackColumns)
      .single();
    // The trigger decides the per-session limit under its lock, and catches a
    // session that closed after the check above.
    if (error?.message === PARTICIPATION_ERROR.CLOSED) return failClosed(c);
    if (error?.message === PARTICIPATION_ERROR.LIMIT_REACHED)
      return fail(
        c,
        409,
        PARTICIPATION_ERROR.LIMIT_REACHED,
        `אפשר לשלוח עד ${MAX_TALKBACKS_PER_SESSION} הצעות לכל ישיבה.`,
      );
    // check_violation: Postgres counts characters, while JavaScript counts an
    // emoji as two, so a body can be long enough here and too short there.
    if (error?.code === "23514") return failBody(c, TALKBACK_TOO_SHORT);
    const created = talkbackSchema.safeParse(data);
    if (error || !created.success) {
      console.error("talkback insert failed", { code: error?.code });
      return failPosting(c);
    }
    return c.json(created.data, 201);
  })

  // GET /api/talkbacks/mine?session_id= - my talkback ids and my votes.
  .get("/mine", validate("query", myParticipationQuerySchema), async (c) => {
    const { session_id } = c.req.valid("query");
    const hidden = await ensurePublicSession(c, session_id);
    if (hidden) return hidden;
    const db = createAdminClient(c.env);
    const userId = c.get("user").id;
    const [mine, votes] = await Promise.all([
      db
        .from("talkbacks")
        .select("id")
        .eq("session_id", session_id)
        .eq("author_id", userId),
      // The inner join is only there to filter by session.
      db
        .from("talkback_votes")
        .select("talkback_id,vote,talkbacks!inner(session_id)")
        .eq("user_id", userId)
        .eq("talkbacks.session_id", session_id),
    ]);
    // Parsing also drops the joined session.
    const parsed = myParticipationSchema.safeParse({
      talkback_ids: mine.data?.map((row) => row.id),
      votes: votes.data,
    });
    if (mine.error || votes.error || !parsed.success)
      return fail(c, 500, "database_error", "Could not load your suggestions.");
    return c.json(parsed.data satisfies MyParticipation);
  })

  // DELETE /api/talkbacks/:id - the author only, while participation is open.
  // The talkbacks_before_delete trigger decides that, together with the delete.
  .delete("/:id", validate("param", talkbackIdParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const db = createAdminClient(c.env);
    const deleted = await db
      .from("talkbacks")
      .delete()
      .eq("id", id)
      .eq("author_id", c.get("user").id)
      .select("id");
    if (deleted.error?.message === PARTICIPATION_ERROR.CLOSED)
      return failDeleteClosed(c);
    if (deleted.error)
      return fail(c, 500, "database_error", "Could not delete the suggestion.");
    if (deleted.data.length) return c.body(null, 204);

    // Nothing was deleted: it belongs to someone else, or it doesn't exist.
    const other = await db
      .from("talkbacks")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    if (other.error)
      return fail(c, 500, "database_error", "Could not delete the suggestion.");
    return other.data
      ? fail(c, 403, "forbidden", "This is not your suggestion.")
      : fail(c, 404, "not_found", "Suggestion not found.");
  })

  // PUT /api/talkbacks/:id/vote - cast or change my vote. The voter comes from
  // the verified token. The order of the checks is in the spec.
  .put(
    "/:id/vote",
    validate("param", talkbackIdParamSchema),
    validate("json", castVoteSchema),
    async (c) => {
      const { id } = c.req.valid("param");
      const { vote } = c.req.valid("json");
      if (!postingEnabled(c.env))
        return fail(
          c,
          503,
          PARTICIPATION_ERROR.POSTING_DISABLED,
          "ההצבעה עדיין לא פתוחה.",
        );

      const db = createAdminClient(c.env);
      const target = await findVoteTarget(c, db, id);
      if (target.response) return target.response;
      if (target.isMine) return failOwnTalkback(c);
      if (!target.isOpen) return failVoteClosed(c);

      // One statement, so two parallel requests can't create two votes.
      const { error } = await db
        .from("talkback_votes")
        .upsert(
          { talkback_id: id, user_id: c.get("user").id, vote },
          { onConflict: "talkback_id,user_id" },
        );
      if (!error && vote === "support")
        await afterResponse(c, notifyIfInTop5(c.env, db, id));
      return voteResult(c, error);
    },
  )

  // DELETE /api/talkbacks/:id/vote - remove my vote, also while the switch is
  // off. Removing a vote that isn't there is fine.
  .delete("/:id/vote", validate("param", talkbackIdParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const db = createAdminClient(c.env);
    const target = await findVoteTarget(c, db, id);
    if (target.response) return target.response;
    if (!target.isOpen) return failVoteClosed(c);

    const { error } = await db
      .from("talkback_votes")
      .delete()
      .eq("talkback_id", id)
      .eq("user_id", c.get("user").id);
    return voteResult(c, error);
  });
