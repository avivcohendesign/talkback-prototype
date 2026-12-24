// The pg driver may be installed in a temporary directory. See the report.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import console from "node:console";
import process from "node:process";
import { setTimeout } from "node:timers/promises";
import { URL } from "node:url";

const url = new URL(process.env.TALKBACK_TEST_DATABASE_URL ?? "");
if (!["127.0.0.1", "[::1]"].includes(url.hostname) || !url.port) {
  throw new Error("An explicit loopback database URL is required.");
}
const { Client } = createRequire(import.meta.url)(
  process.env.TALKBACK_TEST_PG ?? "pg",
);
const clients = [
  new Client({ connectionString: url.href }),
  new Client({ connectionString: url.href }),
];
const query = async (client, sql, values) =>
  (await client.query(sql, values)).rows[0];
const claim = "select public.claim_knesset_sync() as id";
let runId;
let firstTransaction = false;
let aiFixture = false;
try {
  await Promise.all(clients.map((client) => client.connect()));
  const [first, second] = clients;
  await first.query("begin");
  firstTransaction = true;
  const lease = await query(first, claim);
  assert(lease.id, "Use a clean, disposable database");
  await second.query("set statement_timeout = '3s'");
  const blocked = query(second, claim);
  // Confirm the other connection is waiting on the transaction lock before
  // allowing the first claim to commit.
  let waiting = false;
  for (let attempt = 0; attempt < 30 && !waiting; attempt++) {
    const lock = await query(
      first,
      "select exists(select from pg_locks where pid = $1 and not granted and locktype = 'advisory') as waiting",
      [second.processID],
    );
    waiting = lock.waiting;
    if (!waiting) await setTimeout(20);
  }
  await first.query("commit");
  firstTransaction = false;
  runId = lease.id;
  assert.equal((await blocked).id, null);
  assert(waiting, "The second client did not wait for the concurrent claim");
  assert.equal(
    (
      await query(
        second,
        "select public.fail_knesset_sync($1, 'Concurrency fixture') as failed",
        [runId],
      )
    ).failed,
    true,
  );
  console.log("Concurrent PostgreSQL claim verified with two connections.");

  await first.query(`begin;
    insert into public.committees (id, knesset_num, name) values (90201, 26, 'Fixture');
    insert into public.sessions (id, committee_id, knesset_num, starts_at, knesset_status_id, is_classified, snapshot_public)
    values (90202, 90201, 26, clock_timestamp(), 192, false, true);
    commit;`);
  aiFixture = true;
  const claimAi =
    "select public.claim_explanation(90202, public.explanation_source(90202), 'fixture', 1) as claim";
  const claims = await Promise.all(
    clients.map((client) => query(client, claimAi)),
  );
  assert.deepEqual(claims.map(({ claim }) => claim.status).sort(), [
    "busy",
    "claimed",
  ]);
  console.log("Concurrent PostgreSQL AI claims reserved only one attempt.");
} finally {
  if (firstTransaction) await clients[0].query("rollback");
  if (runId)
    await clients[0].query("delete from public.sync_runs where id = $1", [
      runId,
    ]);
  if (aiFixture) {
    await clients[0].query(
      "delete from public.sessions where id = 90202; delete from public.committees where id = 90201",
    );
  }
  await Promise.all(clients.map((client) => client.end()));
}
